import React, { useEffect, Component } from 'react';
import { Loader2, MailCheck, LogOut, RefreshCw, AlertTriangle } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { isFirebaseConfigured, missingFirebaseKeys } from '@/firebase';
import { Auth } from '@/components/Auth';
import { Home } from '@/components/Home';
import { Scanner } from '@/components/Scanner';
import { Marketplace } from '@/components/Marketplace';
import { Leaderboard } from '@/components/Leaderboard';
import { Dashboard } from '@/components/Dashboard';
import { Navigation } from '@/components/Navigation';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF8F0] p-4">
          <div className="text-center max-w-md bg-[#FFFDF7] p-6 rounded-3xl border border-[#D4E2D4] shadow-sm">
            <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-red-500" />
            <h2 className="text-xl font-bold text-[#0B3B24] mb-2">Something went wrong</h2>
            <p className="text-[#466B56] mb-6">{this.state.error?.message || 'An unexpected error occurred'}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-[#0B3B24] text-[#FAF8F0] font-bold rounded-full hover:bg-[#14532D] transition-colors"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const {
    isAuthenticated,
    authChecked,
    emailVerified,
    activeTab,
    setActiveTab,
    initializeApp,
    darkMode,
    resendVerification,
    refreshEmailVerification,
    logout,
  } = useStore();
  const [verifyMsg, setVerifyMsg] = React.useState<string | null>(null);

  useEffect(() => {
    if (isFirebaseConfigured) {
      initializeApp();
    }
  }, [initializeApp]);

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F0] p-6">
        <div className="max-w-md w-full bg-[#FFFDF7] border border-[#D4E2D4] rounded-3xl p-6 text-center shadow-sm">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-[#0B3B24] mb-2">Configuration Required</h1>
          <p className="text-sm text-[#466B56] mb-4">
            Firebase environment variables are not set for this deployment.
          </p>
          <p className="text-xs text-[#6E8C7A] font-mono bg-[#FAF8F0] p-3 rounded-xl border border-[#D4E2D4]">
            Missing: {missingFirebaseKeys.join(', ')}
          </p>
        </div>
      </div>
    );
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF8F0] gap-3">
        <Loader2 className="w-10 h-10 text-[#0B3B24] animate-spin" />
        <p className="text-sm font-medium text-[#466B56]">Connecting securely to KRUX...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Auth />;
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return <Home onNavigate={setActiveTab} />;
      case 'scan':
        return <Scanner />;
      case 'shop':
        return <Marketplace />;
      case 'leaderboard':
        return <Leaderboard />;
      case 'dashboard':
        return <Dashboard />;
      default:
        return <Home onNavigate={setActiveTab} />;
    }
  };

  return (
    <ErrorBoundary>
      <div className={`min-h-screen bg-[#FAF8F0] transition-colors duration-300 ${darkMode ? 'dark' : ''}`}>
        {!emailVerified && (
          <div className="bg-[#0B3B24] text-[#FAF8F0] px-4 py-3 border-b-2 border-[#39FF14]">
            <div className="max-w-md mx-auto flex flex-col gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold">
                <MailCheck className="w-4 h-4 text-[#39FF14] flex-shrink-0" />
                <span>Verify your email to unlock scanning, spins, and shop redemptions.</span>
              </div>
              {verifyMsg && <p className="text-[#39FF14]">{verifyMsg}</p>}
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    const ok = await refreshEmailVerification();
                    setVerifyMsg(ok ? 'Email verified!' : 'Still unverified — check your inbox.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#39FF14] text-[#0B3B24] font-bold flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> I&apos;ve Verified
                </button>
                <button
                  onClick={async () => {
                    const res = await resendVerification();
                    setVerifyMsg(res.success ? 'Verification email sent!' : (res.error ?? 'Failed'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-[#FAF8F0] font-medium"
                >
                  Resend Email
                </button>
                <button
                  onClick={() => void logout()}
                  className="ml-auto px-2 py-1.5 rounded-lg text-[#FAF8F0]/80 hover:text-white flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" /> Sign out
                </button>
              </div>
            </div>
          </div>
        )}
        {renderContent()}
        <Navigation activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </ErrorBoundary>
  );
}
