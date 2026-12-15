import React, { useState } from 'react';
import { Leaf, Mail, Lock, User, MapPin, ArrowRight, Loader2, Sparkles, Eye, EyeOff } from 'lucide-react';
import { useStore } from '@/store/useStore';

const PASSWORD_REQUIREMENTS = [
  { label: '8+ characters', test: (p: string) => p.length >= 8 },
  { label: 'Uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'Number', test: (p: string) => /[0-9]/.test(p) },
  { label: 'Special character', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

function getStrengthColor(strength: number): string {
  if (strength <= 1) return 'bg-red-400';
  if (strength <= 2) return 'bg-amber-400';
  if (strength <= 3) return 'bg-lime-500';
  return 'bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.6)]';
}

export const Auth: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login, signup, loginWithGoogle } = useStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      if (isLogin) {
        const result = await login(email, password);
        if (!result.success) {
          setError(result.error ?? 'Invalid email or password');
        }
      } else {
        if (!name || !email || !password || !location) {
          setError('Please fill in all fields');
          setIsSubmitting(false);
          return;
        }
        const result = await signup(name, email, password, location);
        if (!result.success) {
          setError(result.error ?? 'Sign up failed. Please try again.');
        }
      }
    } catch {
      setError('An error occurred. Please try again.');
    }

    setIsSubmitting(false);
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setIsGoogleLoading(true);
    const result = await loginWithGoogle();
    if (!result.success) {
      setError(result.error ?? 'Google sign-in failed. Please try again.');
    }
    setIsGoogleLoading(false);
  };

  const passwordStrength = !isLogin && password
    ? PASSWORD_REQUIREMENTS.filter((r) => r.test(password)).length
    : 0;

  return (
    <div className="min-h-screen bg-[#FAF8F0] flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-10">
        {/* Logo */}
        <div className="mb-6 text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-[#0B3B24] to-[#14532D] border-2 border-[#39FF14] rounded-3xl flex items-center justify-center mx-auto mb-4 glow-green float-animation">
            <Leaf className="w-10 h-10 text-[#39FF14]" />
          </div>
          <h1 className="text-4xl font-bold text-[#0B3B24] mb-1 tracking-tight">KRUX</h1>
          <p className="text-[#466B56] font-medium">Scan. Earn. Save the Planet.</p>
        </div>

        {/* MTP Banner */}
        <div className="bg-[#0B3B24] rounded-2xl p-4 mb-6 border border-[#39FF14]/60 max-w-md w-full shadow-sm">
          <div className="flex items-center gap-3">
            <Sparkles className="w-6 h-6 text-[#39FF14] flex-shrink-0" />
            <p className="text-[#FAF8F0] text-sm">
              <span className="font-bold text-[#39FF14]">Be a Hero.</span> Every verified drop closes the circular loop and earns KRUX coins.
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="w-full max-w-md">
          <div className="bg-[#FFFDF7] rounded-3xl p-6 border border-[#D4E2D4] shadow-sm">
            {/* Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isGoogleLoading || isSubmitting}
              className="w-full mb-5 py-3.5 px-4 rounded-xl bg-[#FAF8F0] hover:bg-[#EFECE0] border border-[#0B3B24]/25 text-[#0B3B24] font-semibold flex items-center justify-center gap-3 transition-all disabled:opacity-50"
            >
              {isGoogleLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#0B3B24]" />
              ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
              )}
              <span>Continue with Google</span>
            </button>

            {/* Divider */}
            <div className="relative flex items-center justify-center mb-5">
              <div className="w-full h-px bg-[#D4E2D4]" />
              <span className="px-3 bg-[#FFFDF7] text-xs font-medium text-[#6E8C7A] uppercase">or with email</span>
              <div className="w-full h-px bg-[#D4E2D4]" />
            </div>

            {/* Tab Toggle */}
            <div className="flex mb-6 bg-[#EFECE0] rounded-xl p-1">
              <button
                type="button"
                onClick={() => setIsLogin(true)}
                className={`flex-1 py-2.5 rounded-lg font-medium transition-all ${
                  isLogin ? 'bg-[#0B3B24] text-[#FAF8F0] shadow-sm' : 'text-[#466B56]'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setIsLogin(false)}
                className={`flex-1 py-2.5 rounded-lg font-medium transition-all ${
                  !isLogin ? 'bg-[#0B3B24] text-[#FAF8F0] shadow-sm' : 'text-[#466B56]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6E8C7A]" />
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-[#FAF8F0] border border-[#D4E2D4] rounded-xl py-3.5 pl-12 pr-4 text-[#0B3B24] placeholder-[#6E8C7A] focus:border-[#0B3B24] focus:outline-none transition-colors"
                  />
                </div>
              )}

              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6E8C7A]" />
                <input
                  type="email"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#FAF8F0] border border-[#D4E2D4] rounded-xl py-3.5 pl-12 pr-4 text-[#0B3B24] placeholder-[#6E8C7A] focus:border-[#0B3B24] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6E8C7A]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#FAF8F0] border border-[#D4E2D4] rounded-xl py-3.5 pl-12 pr-12 text-[#0B3B24] placeholder-[#6E8C7A] focus:border-[#0B3B24] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6E8C7A] hover:text-[#0B3B24] transition-colors"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {!isLogin && (
                  <div className="mt-2 space-y-1">
                    {password.length > 0 && (
                      <div className="flex gap-1 mb-2">
                        {[1, 2, 3, 4].map((i) => (
                          <div
                            key={i}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              i <= passwordStrength ? getStrengthColor(passwordStrength) : 'bg-[#EFECE0]'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-1">
                      {PASSWORD_REQUIREMENTS.map((req) => (
                        <div key={req.label} className="flex items-center gap-1">
                          <span className={`text-xs ${req.test(password) ? 'text-[#0B3B24] font-semibold' : 'text-[#6E8C7A]'}`}>
                            {req.test(password) ? '✓' : '○'} {req.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {!isLogin && (
                <div className="relative">
                  <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6E8C7A]" />
                  <input
                    type="text"
                    placeholder="City/Location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full bg-[#FAF8F0] border border-[#D4E2D4] rounded-xl py-3.5 pl-12 pr-4 text-[#0B3B24] placeholder-[#6E8C7A] focus:border-[#0B3B24] focus:outline-none transition-colors"
                  />
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                  <p className="text-red-600 text-sm text-center">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isGoogleLoading}
                className="w-full pop-out-btn bg-[#0B3B24] hover:bg-[#14532D] text-[#FAF8F0] font-bold py-4 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 transition-all duration-300 border-b-2 border-[#39FF14]"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#39FF14]" />
                ) : (
                  <>
                    {isLogin ? 'Start Your Journey' : 'Join the Movement'}
                    <ArrowRight className="w-5 h-5 text-[#39FF14]" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Features Preview */}
      <div className="px-6 pb-8">
        <div className="max-w-md mx-auto grid grid-cols-3 gap-3">
          <div className="bg-[#FFFDF7] rounded-xl p-3 text-center border border-[#D4E2D4] shadow-sm">
            <div className="text-2xl mb-1">📸</div>
            <p className="text-[#0B3B24] text-xs font-semibold">Scan &amp; Earn</p>
          </div>
          <div className="bg-[#FFFDF7] rounded-xl p-3 text-center border border-[#D4E2D4] shadow-sm">
            <div className="text-2xl mb-1">🛍️</div>
            <p className="text-[#0B3B24] text-xs font-semibold">Shop Eco</p>
          </div>
          <div className="bg-[#FFFDF7] rounded-xl p-3 text-center border border-[#D4E2D4] shadow-sm">
            <div className="text-2xl mb-1">🏆</div>
            <p className="text-[#0B3B24] text-xs font-semibold">Compete</p>
          </div>
        </div>
      </div>
    </div>
  );
};
