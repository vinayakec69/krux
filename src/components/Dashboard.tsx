import React, { useState, useEffect } from 'react';
import {
  Leaf, Droplets, Recycle, Wind, TrendingUp,
  Award, Zap, BarChart3, Users, Building2, FileCheck, Package,
} from 'lucide-react';
import { useStore, User, Order, Product } from '@/store/useStore';
import { DashboardSkeleton, CoinBalanceSkeleton } from './SkeletonLoader';

export const Dashboard: React.FC = () => {
  const { user, orders, products } = useStore();
  const [isLoading, setIsLoading] = useState(true);
  const [activeView, setActiveView] = useState<'user' | 'brand'>('user');

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF8F0] pb-24">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-[#FAF8F0] border-b border-[#D4E2D4] px-4 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0B3B24]">📊 Impact Dashboard</h1>
            <p className="text-[#14532D]/70 text-sm">Track your environmental impact</p>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex gap-2">
          <button
            onClick={() => setActiveView('user')}
            className={`flex-1 py-2 rounded-xl font-medium transition-all duration-300 flex items-center justify-center gap-2 ${
              activeView === 'user'
                ? 'bg-[#0B3B24] text-[#39FF14] border border-[#39FF14]/50'
                : 'bg-[#FFFDF7] text-[#14532D]/70 border border-[#D4E2D4]'
            }`}
          >
            <Users className="w-4 h-4" />
            My Impact
          </button>
          <button
            onClick={() => setActiveView('brand')}
            className={`flex-1 py-2 rounded-xl font-medium transition-all duration-300 flex items-center justify-center gap-2 ${
              activeView === 'brand'
                ? 'bg-[#0B3B24] text-[#39FF14] border border-[#39FF14]/50'
                : 'bg-[#FFFDF7] text-[#14532D]/70 border border-[#D4E2D4]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            Brand Portal
          </button>
        </div>
      </div>

      {activeView === 'user' ? (
        <UserDashboard user={user} orders={orders} products={products} isLoading={isLoading} />
      ) : (
        <BrandDashboard />
      )}
    </div>
  );
};

interface UserDashboardProps {
  user: User | null;
  orders: Order[];
  products: Product[];
  isLoading: boolean;
}

const UserDashboard: React.FC<UserDashboardProps> = ({ user, orders, products, isLoading }) => {
  const impactMetrics = [
    {
      icon: <Wind className="w-6 h-6" />,
      label: 'CO₂ Saved',
      value: `${(user?.co2Saved || 0).toFixed(1)} kg`,
    },
    {
      icon: <Droplets className="w-6 h-6" />,
      label: 'Water Saved',
      value: `${(user?.waterSaved || 0).toFixed(0)} L`,
    },
    {
      icon: <Recycle className="w-6 h-6" />,
      label: 'Plastic Recycled',
      value: `${(user?.plasticRecycled || 0).toFixed(2)} kg`,
    },
    {
      icon: <Leaf className="w-6 h-6" />,
      label: 'Trees Equivalent',
      value: `${((user?.co2Saved || 0) / 21).toFixed(1)}`,
    },
  ];

  return (
    <div className="p-4">
      {/* KRUX Balance Card */}
      {isLoading ? (
        <CoinBalanceSkeleton />
      ) : (
        <div className="bg-[#0B3B24] border border-[#39FF14]/40 rounded-2xl p-6 mb-6 shadow-md">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-[#14532D] border border-[#39FF14]/40 rounded-2xl flex items-center justify-center">
              <Zap className="w-8 h-8 text-[#39FF14]" />
            </div>
            <div>
              <p className="text-[#FAF8F0]/75 text-sm">KRUX Balance</p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold text-[#FAF8F0]">{user?.kruxBalance || 0}</span>
                <span className="text-[#39FF14] font-medium">KRUX</span>
              </div>
            </div>
          </div>
          <div className="mt-4 h-1 w-full rounded-full neon-line" />
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-[#FFFDF7] rounded-xl p-3 border border-[#D4E2D4] shadow-sm text-center">
          <p className="text-2xl font-bold text-[#0B3B24]">{user?.totalScans || 0}</p>
          <p className="text-[#14532D]/60 text-xs">Total Scans</p>
        </div>
        <div className="bg-[#FFFDF7] rounded-xl p-3 border border-[#D4E2D4] shadow-sm text-center">
          <p className="text-2xl font-bold text-[#0B3B24]">{user?.greenScore || 0}</p>
          <p className="text-[#14532D]/60 text-xs">Green Score</p>
        </div>
        <div className="bg-[#FFFDF7] rounded-xl p-3 border border-[#D4E2D4] shadow-sm text-center">
          <p className="text-2xl font-bold text-amber-600">{user?.streak || 0}</p>
          <p className="text-[#14532D]/60 text-xs">Day Streak</p>
        </div>
      </div>

      {/* Impact Metrics */}
      <h3 className="text-[#0B3B24] font-bold mb-3 flex items-center gap-2">
        <TrendingUp className="w-5 h-5 text-[#0B3B24]" />
        Environmental Impact
      </h3>
      
      {isLoading ? (
        <DashboardSkeleton />
      ) : (
        <div className="grid grid-cols-2 gap-4 mb-6">
          {impactMetrics.map((metric, index) => (
            <div 
              key={index}
              className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#D4E2D4] shadow-sm"
            >
              <div className="text-[#0B3B24] mb-2">{metric.icon}</div>
              <p className="text-2xl font-bold text-[#0B3B24]">{metric.value}</p>
              <p className="text-[#14532D]/70 text-sm">{metric.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Achievements */}
      <h3 className="text-[#0B3B24] font-bold mb-3 flex items-center gap-2">
        <Award className="w-5 h-5 text-[#0B3B24]" />
        Achievements
      </h3>
      <div className="space-y-3 mb-6">
        <AchievementCard 
          title="First Scan" 
          description="Complete your first plastic scan"
          progress={(user?.totalScans ?? 0) > 0 ? 100 : 0}
          unlocked={(user?.totalScans ?? 0) > 0}
        />
        <AchievementCard 
          title="Streak Master" 
          description="Maintain a 7-day scanning streak"
          progress={Math.min(((user?.streak ?? 0) / 7) * 100, 100)}
          unlocked={(user?.streak ?? 0) >= 7}
        />
        <AchievementCard 
          title="Eco Warrior" 
          description="Reach 1000 Green Score"
          progress={Math.min(((user?.greenScore ?? 0) / 1000) * 100, 100)}
          unlocked={(user?.greenScore ?? 0) >= 1000}
        />
        <AchievementCard 
          title="Carbon Neutral Hero" 
          description="Save 10kg of CO₂"
          progress={Math.min(((user?.co2Saved ?? 0) / 10) * 100, 100)}
          unlocked={(user?.co2Saved ?? 0) >= 10}
        />
      </div>

      {/* Order History */}
      <h3 className="text-[#0B3B24] font-bold mb-3 flex items-center gap-2">
        <Package className="w-5 h-5 text-[#0B3B24]" />
        Redemption Orders
      </h3>
      {orders.length === 0 ? (
        <div className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#D4E2D4] text-sm text-[#14532D]/70">
          No marketplace orders yet. Earn KRUX by recycling and redeem eco-products!
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div key={order.id} className="bg-[#FFFDF7] rounded-xl p-4 border border-[#D4E2D4] shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[#0B3B24] font-semibold text-sm">
                  {order.products
                    .map((i) => `${products.find((p) => p.id === i.productId)?.name || `#${i.productId}`} ×${i.quantity}`)
                    .join(', ')}
                </p>
                <p className="text-[#14532D]/60 text-xs mt-0.5">
                  {new Date(order.createdAt).toLocaleDateString()} • {order.deliveryInfo.city}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[#0B3B24] font-bold text-sm">{order.total} KRUX</p>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#0B3B24] text-[#39FF14]">
                  {order.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface AchievementCardProps {
  title: string;
  description: string;
  progress: number;
  unlocked: boolean;
}

const AchievementCard: React.FC<AchievementCardProps> = ({ title, description, progress, unlocked }) => (
  <div className={`bg-[#FFFDF7] rounded-xl p-4 border shadow-sm ${unlocked ? 'border-[#39FF14]' : 'border-[#D4E2D4]'}`}>
    <div className="flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
        unlocked ? 'bg-[#0B3B24] border border-[#39FF14]' : 'bg-[#E6EDE5]'
      }`}>
        {unlocked ? '🏆' : '🔒'}
      </div>
      <div className="flex-1">
        <h4 className="text-[#0B3B24] font-medium">{title}</h4>
        <p className="text-[#14532D]/60 text-xs">{description}</p>
      </div>
      <span className={`text-sm font-bold ${unlocked ? 'text-[#0B3B24]' : 'text-[#14532D]/50'}`}>
        {Math.round(progress)}%
      </span>
    </div>
    <div className="mt-3 h-2 bg-[#E6EDE5] rounded-full overflow-hidden">
      <div 
        className={`h-full rounded-full transition-all duration-500 ${
          unlocked ? 'neon-line' : 'bg-[#14532D]/40'
        }`}
        style={{ width: `${progress}%` }}
      />
    </div>
  </div>
);

const BrandDashboard: React.FC = () => {
  const eprMetrics = [
    { label: 'Total Plastic Collected', value: '2,450 kg', change: '+12%' },
    { label: 'EPR Credits Generated', value: '1,890', change: '+8%' },
    { label: 'Verified Transactions', value: '15,230', change: '+15%' },
    { label: 'Active Users', value: '3,450', change: '+22%' },
  ];

  const plasticBreakdown = [
    { type: 'PET', percentage: 45, color: 'neon-line' },
    { type: 'HDPE', percentage: 25, color: 'bg-[#0B3B24]' },
    { type: 'PP', percentage: 18, color: 'bg-[#14532D]' },
    { type: 'Other', percentage: 12, color: 'bg-[#86A88E]' },
  ];

  return (
    <div className="p-4">
      <div className="mb-4 px-3 py-2 bg-[#FFFDF7] border border-[#D4E2D4] rounded-xl text-xs text-[#14532D]">
        Preview: Sample aggregated brand EPR metrics shown below. Live organization feeds require verified Brand Partner credentials.
      </div>

      {/* EPR Compliance Header */}
      <div className="bg-[#0B3B24] border border-[#39FF14]/40 rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <FileCheck className="w-8 h-8 text-[#39FF14]" />
          <div>
            <h2 className="text-xl font-bold text-[#FAF8F0]">EPR Compliance Portal</h2>
            <p className="text-[#FAF8F0]/75 text-sm">Extended Producer Responsibility Dashboard</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex-1 bg-[#14532D] rounded-xl p-3">
            <p className="text-[#FAF8F0]/70 text-xs">Target</p>
            <p className="text-[#FAF8F0] font-bold">5,000 kg</p>
          </div>
          <div className="flex-1 bg-[#14532D] rounded-xl p-3">
            <p className="text-[#FAF8F0]/70 text-xs">Sample Progress</p>
            <p className="text-[#39FF14] font-bold">2,450 kg (49%)</p>
          </div>
        </div>
        <div className="mt-4 h-3 bg-[#14532D] rounded-full overflow-hidden">
          <div className="h-full neon-line rounded-full" style={{ width: '49%' }} />
        </div>
      </div>

      {/* Key Metrics */}
      <h3 className="text-[#0B3B24] font-bold mb-3 flex items-center gap-2">
        <BarChart3 className="w-5 h-5 text-[#0B3B24]" />
        Key Metrics
      </h3>
      <div className="grid grid-cols-2 gap-3 mb-6">
        {eprMetrics.map((metric, index) => (
          <div key={index} className="bg-[#FFFDF7] rounded-xl p-4 border border-[#D4E2D4] shadow-sm">
            <p className="text-[#14532D]/60 text-xs mb-1">{metric.label}</p>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-bold text-[#0B3B24]">{metric.value}</span>
              <span className="text-[#14532D] font-semibold text-xs">{metric.change}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Plastic Type Breakdown */}
      <h3 className="text-[#0B3B24] font-bold mb-3 flex items-center gap-2">
        <Recycle className="w-5 h-5 text-[#0B3B24]" />
        Plastic Type Breakdown
      </h3>
      <div className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#D4E2D4] shadow-sm mb-6">
        <div className="space-y-3">
          {plasticBreakdown.map((item) => (
            <div key={item.type}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-[#0B3B24] font-medium">{item.type}</span>
                <span className="text-[#14532D]/70">{item.percentage}%</span>
              </div>
              <div className="h-2 bg-[#E6EDE5] rounded-full overflow-hidden">
                <div 
                  className={`h-full ${item.color} rounded-full`}
                  style={{ width: `${item.percentage}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
