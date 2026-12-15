import React, { useState } from 'react';
import { Share2, Copy, Check, Users, Gift } from 'lucide-react';
import { useStore } from '@/store/useStore';

export const Referral: React.FC = () => {
  const { user, claimReferralCode } = useStore();
  const [copied, setCopied] = useState(false);
  const [inputCode, setInputCode] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [claimMsg, setClaimMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const code = user?.referralCode || '------';
  const origin = typeof window !== 'undefined' && window.location.origin.startsWith('http')
    ? window.location.origin
    : 'https://krux-wbh2.vercel.app';
  const referralLink = `${origin}/?ref=${code}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: 'Join KRUX & Earn!',
        text: `Use my referral code ${code} on KRUX to earn KRUX coins for recycling plastic! 🌱`,
        url: referralLink,
      }).catch(() => handleCopy());
    } else {
      handleCopy();
    }
  };

  const handleApplyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputCode.trim().toUpperCase();
    if (!trimmed || claiming) return;
    setClaiming(true);
    setClaimMsg(null);
    try {
      const res = await claimReferralCode(trimmed);
      if (res.success) {
        setClaimMsg({ ok: true, text: 'Referral applied! +50 KRUX bonus credited.' });
        setInputCode('');
      } else {
        setClaimMsg({ ok: false, text: res.error || 'Invalid referral code' });
      }
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="bg-[#FFFDF7] rounded-2xl border border-[#D4E2D4] shadow-sm p-4">
      <div className="flex items-center gap-2 mb-3">
        <Users className="w-5 h-5 text-[#0B3B24]" />
        <h3 className="text-[#0B3B24] font-bold">Invite &amp; Earn</h3>
        <span className="text-xs bg-[#0B3B24] text-[#39FF14] font-semibold px-2.5 py-0.5 rounded-full">
          +50 KRUX/referral
        </span>
      </div>

      {/* Referral Code */}
      <div className="bg-[#0B3B24] rounded-xl p-3 mb-3 flex items-center justify-between border border-[#39FF14]/40">
        <div>
          <p className="text-[#FAF8F0]/70 text-xs mb-0.5">Your Code</p>
          <p className="text-[#39FF14] font-bold text-2xl tracking-widest font-mono">{code}</p>
        </div>
        <button
          onClick={handleCopy}
          className="p-3 bg-[#14532D] rounded-xl border border-[#39FF14]/40 hover:bg-[#1B6B3B] transition-all duration-300"
          aria-label="Copy referral link"
        >
          {copied ? <Check className="w-5 h-5 text-[#39FF14]" /> : <Copy className="w-5 h-5 text-[#FAF8F0]" />}
        </button>
      </div>

      {/* Stats */}
      <div className="flex items-center justify-between mb-3 px-2">
        <div className="text-center">
          <p className="text-2xl font-bold text-[#0B3B24]">{user?.referralCount || 0}</p>
          <p className="text-[#14532D]/60 text-xs">Friends invited</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-[#0B3B24]">{(user?.referralCount || 0) * 50}</p>
          <p className="text-[#14532D]/60 text-xs">KRUX earned</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-[#14532D]">∞</p>
          <p className="text-[#14532D]/60 text-xs">No limit</p>
        </div>
      </div>

      <button
        onClick={handleShare}
        className="w-full flex items-center justify-center gap-2 py-3 bg-[#0B3B24] hover:bg-[#14532D] border border-[#39FF14]/40 rounded-xl text-[#FAF8F0] font-medium transition-all duration-300 mb-3"
      >
        <Share2 className="w-4 h-4 text-[#39FF14]" />
        Share Invite Link
      </button>

      {!user?.referredBy && (
        <form onSubmit={handleApplyCode} className="flex gap-2">
          <input
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value.toUpperCase())}
            placeholder="Have a friend's code?"
            maxLength={16}
            className="flex-1 bg-[#FAF8F0] border border-[#D4E2D4] rounded-xl px-3 py-2 text-sm text-[#0B3B24] placeholder-[#14532D]/40 focus:outline-none focus:border-[#0B3B24] font-mono uppercase"
          />
          <button
            type="submit"
            disabled={claiming || inputCode.trim().length < 4}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#E6EDE5] hover:bg-[#D4E2D4] disabled:opacity-50 text-[#0B3B24] font-semibold text-sm rounded-xl transition-colors"
          >
            <Gift className="w-4 h-4" />
            {claiming ? '...' : 'Apply'}
          </button>
        </form>
      )}

      {user?.referredBy && (
        <p className="text-xs text-[#14532D]/70 text-center">
          ✅ Referral bonus claimed
        </p>
      )}

      {claimMsg && (
        <p className={`text-xs mt-2 ${claimMsg.ok ? 'text-[#0B3B24] font-medium' : 'text-red-600'}`}>
          {claimMsg.text}
        </p>
      )}
    </div>
  );
};
