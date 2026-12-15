import { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, Zap, AlertTriangle, CheckCircle, Loader2, QrCode, Trash2, ArrowRight } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { plasticClassifier } from '@/lib/advancedML';
import { fraudDetector } from '@/lib/advancedFraudDetection';
import { generateScanMetadata } from '@/utils/fraudDetection';
import { binIdSchema } from '@/utils/validation';
import { initiateHandshake, validateScan, listenForDropConfirmation } from '@/services/api';

type PlasticType = 'PET' | 'HDPE' | 'PVC' | 'LDPE' | 'PP' | 'PS' | 'OTHER';

const PLASTIC_INFO: Record<PlasticType, { name: string; examples: string; color: string; coins: number }> = {
  PET: { name: 'PET (Polyethylene Terephthalate)', examples: 'Water bottles, soft drink bottles', color: '#0B3B24', coins: 15 },
  HDPE: { name: 'HDPE (High-Density Polyethylene)', examples: 'Milk jugs, detergent bottles', color: '#14532D', coins: 12 },
  PVC: { name: 'PVC (Polyvinyl Chloride)', examples: 'Pipes, cable insulation', color: '#b45309', coins: 8 },
  LDPE: { name: 'LDPE (Low-Density Polyethylene)', examples: 'Plastic bags, squeeze bottles', color: '#15803d', coins: 10 },
  PP: { name: 'PP (Polypropylene)', examples: 'Yogurt containers, bottle caps', color: '#166534', coins: 11 },
  PS: { name: 'PS (Polystyrene)', examples: 'Foam cups, packing peanuts', color: '#0f766e', coins: 7 },
  OTHER: { name: 'Other/Mixed Plastics', examples: 'Multi-layer packaging', color: '#4b5563', coins: 5 },
};

const ENABLE_DEV_MOCK_SCAN =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_BIN_SIMULATION === 'true';

type ScanState =
  | 'idle'
  | 'requesting'
  | 'scanning_qr'
  | 'handshake'
  | 'streaming_plastic'
  | 'captured'
  | 'processing'
  | 'waiting_for_drop'
  | 'result'
  | 'fraud';

interface ScanResult {
  type: PlasticType;
  confidence: number;
  coins: number;
}

export const Scanner = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qrScanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dropUnsubRef = useRef<(() => void) | null>(null);
  const isHandlingQrRef = useRef(false);

  const [scanState, setScanState] = useState<ScanState>('idle');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [fraudReason, setFraudReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [currentBinId, setCurrentBinId] = useState<string | null>(null);
  const [dropTimeout, setDropTimeout] = useState<number>(30);
  const [qrDetected, setQrDetected] = useState<string | null>(null);

  const { user, emailVerified, triggerRewardCelebration } = useStore();

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stopQrScanning = useCallback(() => {
    if (qrScanIntervalRef.current) {
      clearInterval(qrScanIntervalRef.current);
      qrScanIntervalRef.current = null;
    }
  }, []);

  const stopDropListener = useCallback(() => {
    if (dropUnsubRef.current) {
      dropUnsubRef.current();
      dropUnsubRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      stopQrScanning();
      stopDropListener();
    };
  }, [stopCamera, stopQrScanning, stopDropListener]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (scanState === 'waiting_for_drop' && dropTimeout > 0) {
      timer = setInterval(() => setDropTimeout((prev) => prev - 1), 1000);
    } else if (scanState === 'waiting_for_drop' && dropTimeout === 0) {
      stopDropListener();
      setError('Time expired waiting for physical bin drop. Please try again.');
      setScanState('idle');
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [scanState, dropTimeout, stopDropListener]);

  const startPlasticCamera = useCallback(async () => {
    setScanState('requesting');
    setError(null);

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await new Promise<void>((resolve, reject) => {
          const video = videoRef.current;
          if (!video) {
            reject(new Error('Video element not found'));
            return;
          }
          video.onloadedmetadata = () => {
            video.play().then(() => resolve()).catch(reject);
          };
          video.onerror = () => reject(new Error('Video error'));
          setTimeout(() => reject(new Error('Camera timeout')), 10_000);
        });
        setScanState('streaming_plastic');
      }
    } catch {
      setError('Failed to access camera. Please allow camera permissions.');
      setScanState('idle');
    }
  }, [stopCamera]);

  const handleQrDetected = useCallback(
    async (qrValue: string) => {
      if (isHandlingQrRef.current) return;
      if (typeof qrValue !== 'string' || qrValue.length > 256) return;

      const match = qrValue.match(/KRUX_BIN_[A-Za-z0-9_-]{1,32}/);
      if (!match) return;

      const parsedBin = binIdSchema.safeParse(match[0]);
      if (!parsedBin.success) return;

      isHandlingQrRef.current = true;
      stopQrScanning();
      const binId = parsedBin.data;

      setQrDetected(binId);
      setScanState('handshake');
      setCurrentBinId(binId);

      try {
        const response = await initiateHandshake(binId);
        setCurrentSessionId(response.session_id);
        await startPlasticCamera();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to connect to bin.');
        setScanState('idle');
      } finally {
        isHandlingQrRef.current = false;
      }
    },
    [stopQrScanning, startPlasticCamera],
  );

  const startAutoQrDetection = useCallback(() => {
    stopQrScanning();
    isHandlingQrRef.current = false;

    const hasNativeDetector = 'BarcodeDetector' in window;
    let detector: any = null;
    if (hasNativeDetector) {
      try {
        detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }

    qrScanIntervalRef.current = setInterval(async () => {
      if (isHandlingQrRef.current) return;
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      const video = videoRef.current;

      if (detector) {
        try {
          const barcodes = await detector.detect(video);
          if (barcodes.length > 0 && typeof barcodes[0].rawValue === 'string') {
            if (barcodes[0].rawValue.includes('KRUX_BIN_')) {
              void handleQrDetected(barcodes[0].rawValue);
              return;
            }
          }
        } catch {
          // ignore frame errors
        }
      } else {
        try {
          const { default: jsQR } = await import('jsqr');
          const canvas = qrCanvasRef.current;
          if (!canvas) return;

          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          ctx.drawImage(video, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code && code.data.includes('KRUX_BIN_')) {
            void handleQrDetected(code.data);
          }
        } catch {
          // ignore frame errors
        }
      }
    }, 300);
  }, [stopQrScanning, handleQrDetected]);

  const startQrScan = useCallback(async () => {
    if (!user) {
      setError('Please login first to scan bins.');
      return;
    }
    if (!emailVerified) {
      setError('Please verify your email address before scanning.');
      return;
    }

    setScanState('requesting');
    setError(null);
    setQrDetected(null);

    try {
      stopCamera();
      stopQrScanning();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await new Promise<void>((resolve, reject) => {
          const video = videoRef.current;
          if (!video) {
            reject(new Error('Video element not found'));
            return;
          }
          video.onloadedmetadata = () => {
            video.play().then(() => resolve()).catch(reject);
          };
          video.onerror = () => reject(new Error('Video error'));
          setTimeout(() => reject(new Error('Camera timeout')), 10_000);
        });
        setScanState('scanning_qr');
        startAutoQrDetection();
      }
    } catch {
      setError('Failed to access camera. Please allow camera permissions.');
      setScanState('idle');
    }
  }, [user, emailVerified, stopCamera, stopQrScanning, startAutoQrDetection]);

  const processImage = async (imageDataObj: ImageData, dataUrl: string) => {
    if (!currentSessionId || !canvasRef.current) {
      setError('No active bin session. Start over.');
      setScanState('idle');
      return;
    }

    setScanState('processing');
    setProgress(15);

    try {
      // Client-side duplicate check pre-flight
      const localFraud = await fraudDetector.checkForFraud(dataUrl);
      if (localFraud.isFraud) {
        setFraudReason(localFraud.reason);
        setScanState('fraud');
        return;
      }
      setProgress(40);

      // Run ONNX YOLOv8 classification
      const classification = await plasticClassifier.classify(imageDataObj);
      setProgress(75);

      if (classification.type === 'UNKNOWN' || classification.confidence < 0.4) {
        setError('Could not recognize recyclable plastic clearly. Try better lighting and retry.');
        setScanState('idle');
        return;
      }

      const plasticType = classification.type as PlasticType;
      const confidence = classification.confidence;

      // Generate real SHA-256 + perceptual hashes + telemetry
      const meta = await generateScanMetadata(canvasRef.current, dataUrl);
      setProgress(90);

      await validateScan({
        session_id: currentSessionId,
        predicted_class: plasticType,
        confidence,
        image_hash: meta.imageHash,
        perceptual_hash: meta.canvasFingerprint,
        color_histogram: meta.colorHistogram,
        device_fingerprint: meta.deviceId,
        gps: meta.gpsCoordinates ?? undefined,
      });

      setProgress(100);
      setDropTimeout(30);
      setScanState('waiting_for_drop');

      stopDropListener();
      dropUnsubRef.current = listenForDropConfirmation(
        currentSessionId,
        (event) => {
          const coins = Number(event.krux_earned ?? PLASTIC_INFO[plasticType].coins);
          setScanResult({ type: plasticType, confidence, coins });
          triggerRewardCelebration();
          setScanState('result');
        },
        (reason) => {
          setError(reason);
          setScanState('idle');
        },
        30_000,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to validate scan.';
      if (msg.toLowerCase().includes('duplicate')) {
        setFraudReason(msg);
        setScanState('fraud');
      } else {
        setError(msg);
        setScanState('idle');
      }
    }
  };

  const capturePlastic = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    const imageDataObj = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

    setCapturedImage(dataUrl);
    setScanState('captured');
    stopCamera();
    void processImage(imageDataObj, dataUrl);
  }, [currentSessionId, stopCamera]);

  const resetScanner = () => {
    stopCamera();
    stopQrScanning();
    stopDropListener();
    isHandlingQrRef.current = false;
    setCapturedImage(null);
    setScanResult(null);
    setFraudReason(null);
    setError(null);
    setProgress(0);
    setCurrentSessionId(null);
    setCurrentBinId(null);
    setQrDetected(null);
    setScanState('idle');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F0] text-[#0B3B24] pb-24">
      <div className="sticky top-0 z-10 bg-[#FFFDF7] border-b border-[#D4E2D4] p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-[#0B3B24]">KRUX Scanner</h1>
          {currentBinId && (
            <div className="flex items-center gap-2 text-xs bg-[#0B3B24] text-[#FAF8F0] px-3 py-1 rounded-full border border-[#39FF14]/60">
              <span className="w-2 h-2 rounded-full bg-[#39FF14] animate-pulse shadow-[0_0_6px_#39FF14]" />
              Connected: {currentBinId}
            </div>
          )}
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
      <canvas ref={qrCanvasRef} className="hidden" />

      <div className="p-4 max-w-md mx-auto">
        <div className="relative aspect-[3/4] bg-[#EFECE0] rounded-2xl overflow-hidden mb-4 border border-[#D4E2D4]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover ${
              scanState === 'scanning_qr' || scanState === 'streaming_plastic' ? 'block' : 'hidden'
            }`}
          />

          {capturedImage &&
            scanState !== 'scanning_qr' &&
            scanState !== 'streaming_plastic' &&
            scanState !== 'idle' &&
            scanState !== 'requesting' && (
              <img src={capturedImage} alt="Captured plastic" className="absolute inset-0 w-full h-full object-cover" />
            )}

          {scanState === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <button
                type="button"
                onClick={startQrScan}
                className="w-24 h-24 rounded-full bg-[#0B3B24] border-2 border-[#39FF14] flex items-center justify-center cursor-pointer hover:bg-[#14532D] transition-all hover:scale-105 glow-green"
              >
                <QrCode className="w-10 h-10 text-[#39FF14]" />
              </button>
              <p className="mt-6 text-[#0B3B24] text-lg font-bold">Step 1: Scan KRUX Bin</p>
              <p className="mt-2 text-[#466B56] text-sm">Point at the QR code on any smart bin to connect</p>
            </div>
          )}

          {(scanState === 'requesting' || scanState === 'handshake') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF8F0]/95">
              <Loader2 className="w-12 h-12 text-[#0B3B24] animate-spin" />
              <p className="mt-4 text-[#0B3B24] font-semibold">
                {scanState === 'requesting' ? 'Accessing Camera...' : 'Connecting securely to Bin...'}
              </p>
              {scanState === 'handshake' && qrDetected && (
                <p className="mt-2 text-[#14532D] text-sm font-bold">QR Detected: {qrDetected}</p>
              )}
            </div>
          )}

          {scanState === 'scanning_qr' && (
            <>
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-16">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-3 border-l-3 border-[#39FF14] rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-3 border-r-3 border-[#39FF14] rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-3 border-l-3 border-[#39FF14] rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-3 border-r-3 border-[#39FF14] rounded-br-lg" />
                </div>
                <div
                  className="absolute left-16 right-16 h-0.5 bg-[#39FF14] shadow-[0_0_10px_#39FF14]"
                  style={{ top: '50%', animation: 'qrScan 2s ease-in-out infinite' }}
                />
              </div>
              <div className="absolute top-6 left-0 right-0 text-center">
                <p className="text-[#FAF8F0] text-sm bg-[#0B3B24]/85 border border-[#39FF14]/50 inline-block px-4 py-2 rounded-full backdrop-blur-sm">
                  📷 Auto-scanning for QR Code...
                </p>
              </div>
              {ENABLE_DEV_MOCK_SCAN && (
                <div className="absolute bottom-6 left-0 right-0 flex justify-center">
                  <button
                    onClick={() => void handleQrDetected('KRUX_BIN_001')}
                    className="flex items-center gap-2 px-6 py-3 bg-[#0B3B24]/80 text-[#39FF14] text-sm font-bold rounded-full border border-[#39FF14]"
                  >
                    <QrCode className="w-4 h-4" />
                    DEV MOCK SCAN
                  </button>
                </div>
              )}
            </>
          )}

          {scanState === 'streaming_plastic' && (
            <>
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-8 border-2 border-[#39FF14]/80 rounded-lg shadow-[0_0_15px_rgba(57,255,20,0.3)]" />
              </div>
              <div className="absolute bottom-6 left-0 right-0 flex justify-center">
                <button
                  onClick={capturePlastic}
                  className="flex items-center gap-2 px-8 py-4 bg-[#0B3B24] border-b-2 border-[#39FF14] text-[#FAF8F0] font-bold rounded-full shadow-lg"
                >
                  <Camera className="w-5 h-5 text-[#39FF14]" />
                  ANALYZE PLASTIC
                </button>
              </div>
              <div className="absolute top-6 left-0 right-0 text-center">
                <p className="text-[#FAF8F0] text-sm bg-[#0B3B24]/90 border border-[#39FF14]/50 inline-block px-4 py-2 rounded-full">
                  ✅ Bin Connected! Scan your plastic item
                </p>
              </div>
            </>
          )}

          {scanState === 'processing' && (
            <div className="absolute inset-0 bg-[#FAF8F0]/95 flex flex-col items-center justify-center p-6">
              <div className="w-full max-w-xs text-center">
                <Loader2 className="w-8 h-8 text-[#0B3B24] animate-spin mx-auto mb-4" />
                <p className="text-[#0B3B24] font-bold mb-2">Analyzing &amp; Validating...</p>
                <div className="h-3 bg-[#EFECE0] rounded-full overflow-hidden">
                  <div className="h-full neon-line transition-all duration-300" style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>
          )}

          {scanState === 'waiting_for_drop' && (
            <div className="absolute inset-0 bg-[#0B3B24]/92 flex flex-col items-center justify-center p-6 text-center backdrop-blur-sm">
              <div className="w-20 h-20 rounded-full bg-[#39FF14]/15 border border-[#39FF14] flex items-center justify-center mb-6 animate-pulse">
                <Trash2 className="w-10 h-10 text-[#39FF14]" />
              </div>
              <h2 className="text-2xl font-bold text-[#FAF8F0] mb-2">Scan Approved!</h2>
              <p className="text-[#D4E2D4] mb-6 text-lg">Please drop the item into the bin now.</p>
              <div className="bg-white/10 rounded-2xl p-4 border border-[#39FF14]/40 w-full max-w-xs">
                <p className="text-[#D4E2D4] text-sm mb-2">Awaiting hardware sensor confirmation...</p>
                <p className="text-[#39FF14] font-mono font-bold text-2xl">{dropTimeout}s</p>
              </div>
            </div>
          )}

          {scanState === 'fraud' && fraudReason && (
            <div className="absolute inset-0 bg-[#FAF8F0]/95 flex flex-col items-center justify-center p-6 text-center">
              <AlertTriangle className="w-16 h-16 text-red-500 mb-4" />
              <h2 className="text-2xl font-bold text-red-600 mb-2">Scan Rejected</h2>
              <p className="text-[#466B56] mb-6">{fraudReason}</p>
              <button onClick={resetScanner} className="px-6 py-3 bg-[#0B3B24] text-[#FAF8F0] rounded-full font-bold">
                Start Over
              </button>
            </div>
          )}

          {error && scanState === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#FAF8F0]/95">
              <AlertTriangle className="w-12 h-12 text-red-500 mb-4" />
              <p className="text-red-600 font-medium mb-6">{error}</p>
              <button onClick={resetScanner} className="px-6 py-3 bg-[#0B3B24] text-[#FAF8F0] font-bold rounded-full">
                Reset Scanner
              </button>
            </div>
          )}
        </div>

        {scanState === 'result' && scanResult && (
          <div className="space-y-4">
            <div className="bg-[#FFFDF7] border-2 border-[#39FF14] rounded-2xl p-6 shadow-sm">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-full bg-[#0B3B24] flex items-center justify-center">
                  <CheckCircle className="w-6 h-6 text-[#39FF14]" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-[#0B3B24]">Drop Confirmed!</h3>
                  <p className="text-[#466B56] font-medium text-sm">Verified by bin hardware &amp; server ledger</p>
                </div>
              </div>

              <div className="flex items-center justify-between p-5 bg-[#FAF8F0] border border-[#D4E2D4] rounded-2xl mb-4">
                <div className="flex items-center gap-4">
                  <div className="bg-[#0B3B24] p-3 rounded-xl">
                    <Zap className="w-8 h-8 text-[#39FF14]" />
                  </div>
                  <div>
                    <p className="text-[#0B3B24] font-black text-3xl">+{scanResult.coins}</p>
                    <p className="text-[#466B56] font-bold text-sm">KRUX EARNED</p>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-[#FAF8F0] border border-[#D4E2D4] rounded-2xl mb-4">
                <p className="text-xs text-[#6E8C7A] font-bold uppercase mb-2">ML Classification</p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-lg font-black text-[#0B3B24]">
                      {PLASTIC_INFO[scanResult.type]?.name || scanResult.type}
                    </p>
                    <p className="text-xs text-[#466B56] mt-1">{PLASTIC_INFO[scanResult.type]?.examples}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black text-[#0B3B24]">{Math.round(scanResult.confidence * 100)}%</p>
                    <p className="text-xs text-[#6E8C7A]">Confidence</p>
                  </div>
                </div>
              </div>

              <button
                onClick={resetScanner}
                className="w-full py-4 bg-[#0B3B24] hover:bg-[#14532D] text-[#FAF8F0] font-bold rounded-xl transition-all flex items-center justify-center gap-2 border-b-2 border-[#39FF14]"
              >
                Scan Next Item
                <ArrowRight className="w-5 h-5 text-[#39FF14]" />
              </button>
            </div>
          </div>
        )}

        {scanState === 'idle' && (
          <div className="bg-[#FFFDF7] border border-[#D4E2D4] rounded-2xl p-5 shadow-sm">
            <h3 className="text-lg font-bold text-[#0B3B24] mb-4">The KRUX Pipeline</h3>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-[#0B3B24] text-[#39FF14] flex items-center justify-center text-xs font-bold flex-shrink-0">1</div>
                <p className="text-sm text-[#466B56]"><strong className="text-[#0B3B24]">Handshake:</strong> Point your camera at the bin QR code to establish a verified session.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-[#0B3B24] text-[#39FF14] flex items-center justify-center text-xs font-bold flex-shrink-0">2</div>
                <p className="text-sm text-[#466B56]"><strong className="text-[#0B3B24]">Scan Plastic:</strong> On-device YOLOv8 + server anti-fraud validate your item.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-[#0B3B24] text-[#39FF14] flex items-center justify-center text-xs font-bold flex-shrink-0">3</div>
                <p className="text-sm text-[#466B56]"><strong className="text-[#0B3B24]">Physical Drop:</strong> Drop the item. The bin&apos;s IR sensor confirms it and credits your account!</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes qrScan {
          0%, 100% { transform: translateY(-60px); opacity: 0.4; }
          50% { transform: translateY(60px); opacity: 1; }
        }
        .border-t-3 { border-top-width: 3px; }
        .border-b-3 { border-bottom-width: 3px; }
        .border-l-3 { border-left-width: 3px; }
        .border-r-3 { border-right-width: 3px; }
      `}</style>
    </div>
  );
};
