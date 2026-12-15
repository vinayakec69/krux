import { sha256Hex } from '@/utils/security';

export interface ScanMetadata {
  imageHash: string;
  timestamp: number;
  gpsCoordinates: { lat: number; lng: number } | null;
  deviceId: string;
  canvasFingerprint: string;
  colorHistogram: string;
  imageSize: number;
  combinedHash: string;
}

export const generateDeviceId = async (): Promise<string> => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillStyle = '#f60';
    ctx.fillRect(125, 1, 62, 20);
    ctx.fillStyle = '#069';
    ctx.fillText('KRUX-Device', 2, 15);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillText('KRUX-Device', 4, 17);
  }

  const fingerprint = canvas.toDataURL();
  const userAgent = navigator.userAgent;
  const screenRes = `${screen.width}x${screen.height}`;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const language = navigator.language;

  const combined = fingerprint + userAgent + screenRes + timezone + language;
  const hash = await sha256Hex(combined);
  return hash.substring(0, 32);
};

export const extractColorHistogram = (imageData: ImageData): string => {
  const data = imageData.data;
  const histogram: number[] = new Array(64).fill(0);

  for (let i = 0; i < data.length; i += 4) {
    const r = Math.floor(data[i] / 64);
    const g = Math.floor(data[i + 1] / 64);
    const b = Math.floor(data[i + 2] / 64);
    const index = r * 16 + g * 4 + b;
    histogram[index]++;
  }

  const total = data.length / 4 || 1;
  return histogram.map((v) => Math.round((v / total) * 1000)).join(',');
};

export const calculatePerceptualHash = (
  imageData: ImageData,
  width: number,
  height: number,
): string => {
  const grayscale: number[] = [];
  const blockWidth = Math.max(1, Math.floor(width / 8));
  const blockHeight = Math.max(1, Math.floor(height / 8));

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let sum = 0;
      let count = 0;

      for (let by = 0; by < blockHeight; by++) {
        for (let bx = 0; bx < blockWidth; bx++) {
          const px = Math.min(width - 1, x * blockWidth + bx);
          const py = Math.min(height - 1, y * blockHeight + by);
          const idx = (py * width + px) * 4;

          if (idx + 2 < imageData.data.length) {
            const gray =
              imageData.data[idx] * 0.299 +
              imageData.data[idx + 1] * 0.587 +
              imageData.data[idx + 2] * 0.114;
            sum += gray;
            count++;
          }
        }
      }

      grayscale.push(count > 0 ? sum / count : 0);
    }
  }

  const avg = grayscale.reduce((a, b) => a + b, 0) / grayscale.length;
  const bits = grayscale.map((v) => (v > avg ? '1' : '0')).join('');

  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }

  return hex;
};

export const hammingDistance = (hash1: string, hash2: string): number => {
  if (hash1.length !== hash2.length) return 999;

  let distance = 0;
  for (let i = 0; i < hash1.length; i++) {
    const n1 = parseInt(hash1[i], 16);
    const n2 = parseInt(hash2[i], 16);
    const xor = n1 ^ n2;
    distance += xor.toString(2).split('1').length - 1;
  }

  return distance;
};

export const getGPSCoordinates = (): Promise<{ lat: number; lng: number } | null> => {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: Math.round(position.coords.latitude * 10000) / 10000,
          lng: Math.round(position.coords.longitude * 10000) / 10000,
        });
      },
      () => resolve(null),
      { timeout: 5000, maximumAge: 60000 },
    );
  });
};

export const generateScanMetadata = async (
  canvas: HTMLCanvasElement,
  imageDataUrl: string,
): Promise<ScanMetadata> => {
  const ctx = canvas.getContext('2d');
  const imageData = ctx?.getImageData(0, 0, canvas.width, canvas.height);

  const timestamp = Date.now();
  const deviceId = await generateDeviceId();
  const gpsCoordinates = await getGPSCoordinates();
  const imageHash = await sha256Hex(imageDataUrl);
  const canvasFingerprint = calculatePerceptualHash(
    imageData!,
    canvas.width,
    canvas.height,
  );
  const colorHistogram = extractColorHistogram(imageData!);
  const imageSize = imageDataUrl.length;

  const combinedData = [
    canvasFingerprint,
    colorHistogram.substring(0, 50),
    deviceId,
  ].join('|');
  const combinedHash = await sha256Hex(combinedData);

  return {
    imageHash,
    timestamp,
    gpsCoordinates,
    deviceId,
    canvasFingerprint,
    colorHistogram,
    imageSize,
    combinedHash,
  };
};

export const checkForFraud = (
  newMetadata: ScanMetadata,
  existingScans: ScanMetadata[],
): { isFraud: boolean; reason: string } => {
  for (const existing of existingScans) {
    if (existing.imageHash === newMetadata.imageHash) {
      return { isFraud: true, reason: 'Exact duplicate image detected' };
    }

    const perceptualDistance = hammingDistance(
      existing.canvasFingerprint,
      newMetadata.canvasFingerprint,
    );

    if (perceptualDistance < 5) {
      return {
        isFraud: true,
        reason: 'Similar image already scanned (perceptual match)',
      };
    }

    if (existing.combinedHash === newMetadata.combinedHash) {
      return {
        isFraud: true,
        reason: 'Duplicate content detected from this device',
      };
    }

    if (
      existing.gpsCoordinates &&
      newMetadata.gpsCoordinates &&
      Math.abs(existing.gpsCoordinates.lat - newMetadata.gpsCoordinates.lat) < 0.0001 &&
      Math.abs(existing.gpsCoordinates.lng - newMetadata.gpsCoordinates.lng) < 0.0001 &&
      Math.abs(existing.timestamp - newMetadata.timestamp) < 30000 &&
      perceptualDistance < 10
    ) {
      return {
        isFraud: true,
        reason: 'Rapid duplicate scan from same location',
      };
    }

    if (
      existing.deviceId === newMetadata.deviceId &&
      existing.colorHistogram === newMetadata.colorHistogram
    ) {
      return {
        isFraud: true,
        reason: 'Identical color profile detected on same device',
      };
    }
  }

  return { isFraud: false, reason: '' };
};
