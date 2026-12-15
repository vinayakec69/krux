import React, { useState, useEffect } from 'react';
import { Trophy, Flame, Medal, TrendingUp, Crown, Zap } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { LeaderboardSkeleton } from './SkeletonLoader';

export const Leaderboard: React.FC = () => {
  const { leaderboard, user, refreshLeaderboard } = useStore();
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'global' | 'local'>('global');

  useEffect(() => {
    refreshLeaderboard().finally(() => setIsLoading(false));
  }, [refreshLeaderboard]);

  const getRankIcon = (rank: number) => {
    switch (rank) {
      case 1: return <Crown className="w-6 h-6 text-yellow-500" />;
      case 2: return <Medal className="w-6 h-6 text-gray-400" />;
      case 3: return <Medal className="w-6 h-6 text-amber-600" />;
      default: return <span className="text-[#14532D]/70 font-bold">#{rank}</span>;
    }
  };

  const getRankBg = (rank: number) => {
    switch (rank) {
      case 1: return 'bg-yellow-50 border-yellow-300';
      case 2: return 'bg-[#FFFDF7] border-[#D4E2D4]';
      case 3: return 'bg-amber-50 border-amber-300';
      default: return 'bg-[#FFFDF7] border-[#D4E2D4]';
    }
  };

  // Merge current user without duplicating if already in public leaderboard
  const merged = user
    ? [
        ...leaderboard.filter((e) => e.id !== user.id),
        {
          id: user.id,
          name: user.name,
          avatar: user.avatar,
          greenScore: user.greenScore,
          location: user.location,
          rank: leaderboard.length + 1,
          streak: user.streak,
        },
      ]
    : [...leaderboard];

  const userCity = user?.location?.trim().toLowerCase() ?? '';
  const filteredEntries =
    filter === 'local' && userCity
      ? merged.filter((e) => e.location.trim().toLowerCase() === userCity || e.id === user?.id)
      : merged;

  const fullLeaderboard = filteredEntries
    .sort((a, b) => b.greenScore - a.greenScore)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));

  const userRank = fullLeaderboard.find(e => e.id === user?.id)?.rank || 0;

  return (
    <div className="min-h-screen bg-[#FAF8F0] pb-24">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-[#FAF8F0] border-b border-[#D4E2D4] px-4 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0B3B24] flex items-center gap-2">
              <Trophy className="w-7 h-7 text-[#0B3B24]" />
              Leaderboard
            </h1>
            <p className="text-[#14532D]/70 text-sm">Compete to be the top Eco Hero</p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('global')}
            className={`flex-1 py-2 rounded-xl font-medium transition-all duration-300 ${
              filter === 'global'
                ? 'bg-[#0B3B24] text-[#39FF14] border border-[#39FF14]/50'
                : 'bg-[#FFFDF7] text-[#14532D]/70 border border-[#D4E2D4]'
            }`}
          >
            🌍 Global
          </button>
          <button
            onClick={() => setFilter('local')}
            className={`flex-1 py-2 rounded-xl font-medium transition-all duration-300 ${
              filter === 'local'
                ? 'bg-[#0B3B24] text-[#39FF14] border border-[#39FF14]/50'
                : 'bg-[#FFFDF7] text-[#14532D]/70 border border-[#D4E2D4]'
            }`}
          >
            📍 Local
          </button>
        </div>
      </div>

      {/* User's Position Card */}
      {user && (
        <div className="mx-4 mt-4 p-4 bg-[#0B3B24] rounded-2xl border border-[#39FF14]/50 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-[#14532D] border border-[#39FF14]/40 rounded-full flex items-center justify-center text-2xl">
              {user.avatar}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[#FAF8F0] font-bold">{user.name}</span>
                <span className="text-xs bg-[#39FF14] text-[#0B3B24] font-bold px-2 py-0.5 rounded-full">You</span>
              </div>
              <div className="flex items-center gap-4 mt-1">
                <div className="flex items-center gap-1">
                  <TrendingUp className="w-4 h-4 text-[#39FF14]" />
                  <span className="text-[#39FF14] font-bold">{user.greenScore}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <span className="text-[#FAF8F0]/80">{user.streak} day streak</span>
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-[#39FF14]">#{userRank}</div>
              <span className="text-[#FAF8F0]/70 text-xs">Your Rank</span>
            </div>
          </div>
        </div>
      )}

      {/* Top 3 Podium */}
      {!isLoading && fullLeaderboard.length > 0 && (
        <div className="px-4 mt-6 mb-4">
          <div className="flex items-end justify-center gap-4">
            {/* 2nd Place */}
            <div className="flex-1 flex flex-col items-center">
              <div className="w-16 h-16 bg-[#FFFDF7] rounded-full flex items-center justify-center text-3xl mb-2 border-2 border-[#D4E2D4]">
                {fullLeaderboard[1]?.avatar || '🥈'}
              </div>
              <div className="bg-[#E6EDE5] rounded-t-xl w-full h-20 flex flex-col items-center justify-end pb-2">
                <span className="text-[#0B3B24] font-bold text-sm truncate max-w-full px-1">{fullLeaderboard[1]?.name || '—'}</span>
                <span className="text-[#14532D]/70 text-xs">{fullLeaderboard[1]?.greenScore ?? 0}</span>
              </div>
            </div>

            {/* 1st Place */}
            <div className="flex-1 flex flex-col items-center">
              <div className="float-animation">
                <Crown className="w-8 h-8 text-yellow-500 mb-1" />
              </div>
              <div className="w-20 h-20 bg-[#0B3B24] rounded-full flex items-center justify-center text-4xl mb-2 border-2 border-[#39FF14]">
                {fullLeaderboard[0]?.avatar || '🏆'}
              </div>
              <div className="bg-[#0B3B24] border-t-2 border-[#39FF14] rounded-t-xl w-full h-28 flex flex-col items-center justify-end pb-2">
                <span className="text-[#FAF8F0] font-bold text-sm truncate max-w-full px-1">{fullLeaderboard[0]?.name || '—'}</span>
                <span className="text-[#39FF14] text-xs font-bold">{fullLeaderboard[0]?.greenScore ?? 0}</span>
              </div>
            </div>

            {/* 3rd Place */}
            <div className="flex-1 flex flex-col items-center">
              <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center text-3xl mb-2 border-2 border-amber-300">
                {fullLeaderboard[2]?.avatar || '🥉'}
              </div>
              <div className="bg-amber-50 rounded-t-xl w-full h-16 flex flex-col items-center justify-end pb-2">
                <span className="text-[#0B3B24] font-bold text-sm truncate max-w-full px-1">{fullLeaderboard[2]?.name || '—'}</span>
                <span className="text-[#14532D]/70 text-xs">{fullLeaderboard[2]?.greenScore ?? 0}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Leaderboard List */}
      <div className="px-4 mt-4">
        <h3 className="text-[#14532D]/70 text-sm mb-3 font-medium">
          {filter === 'local' ? `Rankings (${user?.location || 'Local'})` : 'Full Rankings'}
        </h3>
        
        {isLoading ? (
          <LeaderboardSkeleton />
        ) : fullLeaderboard.length === 0 ? (
          <div className="bg-[#FFFDF7] rounded-xl border border-[#D4E2D4] p-6 text-center text-sm text-[#14532D]/70">
            No Eco Heroes found for this filter yet.
          </div>
        ) : (
          <div className="space-y-3">
            {fullLeaderboard.slice(3).map((entry) => (
              <div 
                key={entry.id}
                className={`flex items-center gap-4 p-4 rounded-xl border shadow-sm transition-all ${getRankBg(entry.rank)} ${
                  entry.id === user?.id ? 'ring-2 ring-[#39FF14]' : ''
                }`}
              >
                <div className="w-8 flex justify-center">
                  {getRankIcon(entry.rank)}
                </div>
                <div className="w-12 h-12 bg-[#0B3B24] rounded-full flex items-center justify-center text-2xl">
                  {entry.avatar}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[#0B3B24] font-medium">{entry.name}</span>
                    {entry.id === user?.id && (
                      <span className="text-xs bg-[#0B3B24] text-[#39FF14] px-2 py-0.5 rounded-full">You</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[#14532D]/60 text-xs">📍 {entry.location}</span>
                    {entry.streak > 0 && (
                      <span className="text-amber-600 text-xs flex items-center gap-1">
                        <Flame className="w-3 h-3" /> {entry.streak}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1 text-[#0B3B24] font-bold">
                    <Zap className="w-4 h-4 text-[#39FF14] fill-[#39FF14]" />
                    {entry.greenScore}
                  </div>
                  <span className="text-[#14532D]/60 text-xs">Green Score</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Streak Info Card */}
      <div className="mx-4 mt-6 p-4 bg-[#FFFDF7] rounded-2xl border border-[#D4E2D4]">
        <div className="flex items-center gap-3 mb-2">
          <Flame className="w-6 h-6 text-amber-500" />
          <h3 className="text-[#0B3B24] font-bold">Daily Streak Rewards</h3>
        </div>
        <p className="text-[#14532D]/70 text-sm">
          Maintain your streak by scanning waste daily! Higher streaks = higher status in the community.
        </p>
        <div className="flex items-center gap-2 mt-3">
          {[1, 3, 7, 14, 30].map(days => (
            <div 
              key={days}
              className={`flex-1 text-center py-2 rounded-lg text-xs font-medium ${
                (user?.streak || 0) >= days 
                  ? 'bg-[#0B3B24] text-[#39FF14] border border-[#39FF14]/50' 
                  : 'bg-[#FAF8F0] text-[#14532D]/50 border border-[#D4E2D4]'
              }`}
            >
              {days}d
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
