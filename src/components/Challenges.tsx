import React from 'react';
import { Zap, CheckCircle } from 'lucide-react';
import { useStore, DAILY_CHALLENGES, WEEKLY_CHALLENGE } from '@/store/useStore';

export const Challenges: React.FC = () => {
  const { user } = useStore();
  const progress = user?.challengeProgress || {};

  const allChallenges = [
    ...DAILY_CHALLENGES,
    { ...WEEKLY_CHALLENGE, isWeekly: true },
  ];

  return (
    <div className="bg-[#FFFDF7] rounded-2xl border border-[#D4E2D4] shadow-sm p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[#0B3B24] font-bold flex items-center gap-2">
          🎯 Daily Challenges
        </h3>
        <span className="text-[#14532D]/60 text-xs">Resets 00:00 UTC</span>
      </div>

      <div className="space-y-3">
        {allChallenges.map(challenge => {
          const current = Math.min(progress[challenge.id] || 0, challenge.target);
          const pct = Math.round((current / challenge.target) * 100);
          const done = current >= challenge.target;
          const isWeekly = 'isWeekly' in challenge && challenge.isWeekly;

          return (
            <div key={challenge.id} className={`rounded-xl p-3 border ${isWeekly ? 'bg-[#0B3B24] border-[#39FF14]/50 text-[#FAF8F0]' : 'bg-[#FAF8F0] border-[#D4E2D4]'}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  {done ? (
                    <CheckCircle className="w-4 h-4 text-[#39FF14] flex-shrink-0" />
                  ) : (
                    <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 ${isWeekly ? 'border-[#39FF14]/60' : 'border-[#0B3B24]/30'}`} />
                  )}
                  <span className={`text-sm font-medium ${
                    done
                      ? isWeekly ? 'text-[#39FF14] line-through' : 'text-[#14532D] line-through'
                      : isWeekly ? 'text-[#FAF8F0]' : 'text-[#0B3B24]'
                  }`}>
                    {challenge.label}
                  </span>
                  {isWeekly && (
                    <span className="text-xs bg-[#39FF14] text-[#0B3B24] font-bold px-2 py-0.5 rounded-full">Weekly</span>
                  )}
                </div>
                <div className={`flex items-center gap-1 text-xs font-bold ${isWeekly ? 'text-[#39FF14]' : 'text-[#0B3B24]'}`}>
                  <Zap className="w-3 h-3 text-[#39FF14]" />+{challenge.reward}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className={`flex-1 h-2.5 rounded-full overflow-hidden ${isWeekly ? 'bg-[#14532D]' : 'bg-[#E6EDE5]'}`}>
                  <div
                    className="h-full rounded-full progress-fill neon-line"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className={`text-xs w-16 text-right ${isWeekly ? 'text-[#FAF8F0]/80' : 'text-[#14532D]/70'}`}>
                  {current}/{challenge.target}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
