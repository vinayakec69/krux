import React from 'react';
import { Home, Camera, ShoppingBag, Trophy, BarChart2 } from 'lucide-react';
import { cn } from '@/utils/cn';

interface NavigationProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export const Navigation: React.FC<NavigationProps> = ({ activeTab, onTabChange }) => {
  const tabs = [
    { id: 'home', icon: Home, label: 'Home' },
    { id: 'scan', icon: Camera, label: 'Scan' },
    { id: 'shop', icon: ShoppingBag, label: 'Shop' },
    { id: 'leaderboard', icon: Trophy, label: 'Ranks' },
    { id: 'dashboard', icon: BarChart2, label: 'Stats' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-[#FFFDF7] border-t border-[#D4E2D4] px-4 py-2 z-50">
      <div className="flex items-center justify-around max-w-md mx-auto">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const isScan = tab.id === 'scan';
          
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                'flex flex-col items-center gap-1 py-2 px-3 rounded-xl transition-all duration-300',
                isScan ? 'relative -mt-6' : ''
              )}
            >
              {isScan ? (
                <div className={cn(
                  'w-14 h-14 rounded-full flex items-center justify-center transition-all duration-300 border-2',
                  isActive 
                    ? 'bg-[#0B3B24] border-[#39FF14] shadow-md shadow-[#39FF14]/30'
                    : 'bg-[#0B3B24] border-[#39FF14]/50'
                )}>
                  <Icon className="w-7 h-7 text-[#39FF14]" />
                </div>
              ) : (
                <Icon className={cn(
                  'w-6 h-6 transition-colors duration-300',
                  isActive ? 'text-[#0B3B24]' : 'text-[#14532D]/45'
                )} />
              )}
              <span className={cn(
                'text-xs font-medium transition-colors duration-300',
                isScan ? 'text-[#0B3B24]' : isActive ? 'text-[#0B3B24] font-bold' : 'text-[#14532D]/50'
              )}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
