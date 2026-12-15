import React, { useEffect, useState } from 'react';
import { useStore, ALL_BADGES } from '@/store/useStore';

export const Badges: React.FC = () => {
  const { user, dismissNewBadge, newBadge } = useStore();
  const [celebrating, setCelebrating] = useState<string | null>(null);

  useEffect(() => {
    if (newBadge) {
      setCelebrating(newBadge);
      const t = setTimeout(() => {
        setCelebrating(null);
        dismissNewBadge();
      }, 3000);
      return () => clearTimeout(t);
    }
  }, [newBadge, dismissNewBadge]);

  const earned = user?.badges || [];

  return (
    <>
      {/* Badge unlock popup */}
      {celebrating && ALL_BADGES[celebrating] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className="badge-unlock bg-[#FFFDF7] border-2 border-[#39FF14] rounded-3xl p-6 text-center mx-4 shadow-xl">
            <div className="text-5xl mb-3 sparkle">{ALL_BADGES[celebrating].emoji}</div>
            <p className="text-[#0B3B24] font-bold text-lg">Badge Unlocked!</p>
            <p className="text-[#0B3B24] font-bold">{ALL_BADGES[celebrating].label}</p>
            <p className="text-[#14532D]/70 text-sm mt-1">{ALL_BADGES[celebrating].desc}</p>
          </div>
        </div>
      )}

      {/* Horizontal scroll badge section */}
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        {Object.entries(ALL_BADGES).map(([id, badge]) => {
          const isUnlocked = earned.includes(id);
          return (
            <div
              key={id}
              className={`flex-shrink-0 w-20 flex flex-col items-center gap-1 p-3 rounded-2xl border transition-all ${
                isUnlocked
                  ? 'bg-[#0B3B24] border-[#39FF14] shadow-sm'
                  : 'bg-[#FFFDF7] border-[#D4E2D4] opacity-65'
              }`}
            >
              <span className={`text-2xl ${isUnlocked ? 'sparkle' : 'grayscale'}`}>
                {badge.emoji}
              </span>
              <span className={`text-xs font-medium text-center leading-tight ${isUnlocked ? 'text-[#FAF8F0]' : 'text-[#14532D]/60'}`}>
                {badge.label}
              </span>
              {!isUnlocked && <span className="text-[#14532D]/50 text-xs">🔒</span>}
            </div>
          );
        })}
      </div>
    </>
  );
};
