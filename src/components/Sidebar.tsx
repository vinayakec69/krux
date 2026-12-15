import React, { useState, useEffect } from 'react';
import { X, User, Info, Settings, MessageSquare, Sun, Moon, LogOut, Check } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { updateCosmeticProfile } from '@/services/api';
import { profileUpdateSchema } from '@/utils/validation';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose, onNavigate }) => {
  const { user, darkMode, toggleDarkMode, logout } = useStore();
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [locationInput, setLocationInput] = useState(user?.location || '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [activeInfoPanel, setActiveInfoPanel] = useState<'about' | 'feedback' | null>(null);

  useEffect(() => {
    setNameInput(user?.name || '');
    setLocationInput(user?.location || '');
  }, [user?.name, user?.location]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingProfile) return;
    setProfileMsg(null);
    const parsed = profileUpdateSchema.safeParse({ name: nameInput, location: locationInput });
    if (!parsed.success) {
      setProfileMsg(parsed.error.issues[0]?.message || 'Invalid profile input');
      return;
    }
    setSavingProfile(true);
    try {
      await updateCosmeticProfile(user.id, parsed.data);
      setProfileMsg('Profile saved');
      setEditingProfile(false);
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const menuItems = [
    {
      id: 'profile',
      icon: <User className="w-5 h-5 text-[#0B3B24]" />,
      label: '👤 Profile',
      description: user ? `${user.totalScans} scans · Lv.${user.level} · ${user.kruxBalance} KRUX` : '',
      action: () => { onNavigate('dashboard'); onClose(); },
    },
    {
      id: 'impact',
      icon: '🌍',
      label: '📊 My Impact',
      description: user ? `${user.co2Saved.toFixed(1)} kg CO₂ saved` : '',
      action: () => { onNavigate('dashboard'); onClose(); },
    },
    {
      id: 'achievements',
      icon: '🏆',
      label: '🏆 Achievements',
      description: user ? `${user.badges.length} badges earned` : '',
      action: () => { onNavigate('leaderboard'); onClose(); },
    },
    {
      id: 'about',
      icon: <Info className="w-5 h-5 text-[#0B3B24]" />,
      label: 'ℹ️ About KRUX',
      description: 'Plastic discrimination & smart bin rewards',
      action: () => setActiveInfoPanel((p) => (p === 'about' ? null : 'about')),
    },
    {
      id: 'settings',
      icon: <Settings className="w-5 h-5 text-[#0B3B24]" />,
      label: '⚙️ Edit Profile',
      description: user?.location ? `City: ${user.location}` : 'Update display name & city',
      action: () => {
        setProfileMsg(null);
        setEditingProfile((v) => !v);
      },
    },
    {
      id: 'feedback',
      icon: <MessageSquare className="w-5 h-5 text-[#0B3B24]" />,
      label: '💬 Feedback & Support',
      description: 'Report bin or scan issues',
      action: () => setActiveInfoPanel((p) => (p === 'feedback' ? null : 'feedback')),
    },
  ];

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 z-[55] bg-[#0B3B24]/55 transition-opacity duration-300 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Sidebar drawer */}
      <div
        className={`fixed top-0 left-0 z-[60] h-full w-72 bg-[#FAF8F0] border-r border-[#D4E2D4] shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="bg-[#0B3B24] border-b-2 border-[#39FF14]/50 p-5 pt-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl">🍃</span>
              <span className="text-[#FAF8F0] font-bold text-xl">KRUX</span>
            </div>
            <button
              onClick={onClose}
              className="p-2 bg-[#14532D] border border-[#39FF14]/30 rounded-xl"
              aria-label="Close menu"
            >
              <X className="w-5 h-5 text-[#FAF8F0]" />
            </button>
          </div>

          {user && (
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-[#14532D] border border-[#39FF14]/40 rounded-xl flex items-center justify-center text-2xl">
                {user.avatar}
              </div>
              <div className="min-w-0">
                <p className="text-[#FAF8F0] font-bold truncate">{user.name}</p>
                {user.email && (
                  <p className="text-[#FAF8F0]/65 text-xs truncate">{user.email}</p>
                )}
                <p className="text-[#39FF14] text-xs font-medium mt-0.5">
                  {user.kruxBalance} KRUX · Lv.{user.level} · 🔥 {user.streak}d
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto p-3">
          <div className="space-y-1">
            {menuItems.map(item => (
              <button
                key={item.id}
                onClick={item.action}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-[#FFFDF7] border border-transparent hover:border-[#D4E2D4] transition-colors duration-200 text-left"
              >
                <div className="w-9 h-9 bg-[#E6EDE5] rounded-xl flex items-center justify-center text-base flex-shrink-0">
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[#0B3B24] font-medium text-sm">{item.label}</p>
                  {item.description && (
                    <p className="text-[#14532D]/60 text-xs truncate">{item.description}</p>
                  )}
                </div>
              </button>
            ))}
          </div>

          {editingProfile && (
            <form onSubmit={handleSaveProfile} className="mt-3 p-3 bg-[#FFFDF7] rounded-xl border border-[#D4E2D4] space-y-2">
              <p className="text-[#0B3B24] font-semibold text-xs">Update Profile</p>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Display Name"
                className="w-full bg-[#FAF8F0] border border-[#D4E2D4] rounded-lg px-2.5 py-1.5 text-xs text-[#0B3B24] focus:outline-none focus:border-[#0B3B24]"
              />
              <input
                type="text"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="City"
                className="w-full bg-[#FAF8F0] border border-[#D4E2D4] rounded-lg px-2.5 py-1.5 text-xs text-[#0B3B24] focus:outline-none focus:border-[#0B3B24]"
              />
              {profileMsg && (
                <p className="text-xs text-[#0B3B24] font-medium">{profileMsg}</p>
              )}
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full flex items-center justify-center gap-1 py-1.5 bg-[#0B3B24] text-[#39FF14] rounded-lg text-xs font-semibold"
              >
                <Check className="w-3.5 h-3.5" />
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          )}

          {activeInfoPanel === 'about' && (
            <div className="mt-3 p-3 bg-[#FFFDF7] rounded-xl border border-[#D4E2D4] text-xs text-[#14532D]/80">
              KRUX identifies recyclable plastic grades (PET, HDPE, PP, LDPE, PVC, PS) and verifies smart-bin drops via ESP32 sensors to reward real recycling.
            </div>
          )}

          {activeInfoPanel === 'feedback' && (
            <div className="mt-3 p-3 bg-[#FFFDF7] rounded-xl border border-[#D4E2D4] text-xs text-[#14532D]/80">
              Need help with a KRUX Smart Bin or scan reward? Contact support via krishhh240@gmail.com.
            </div>
          )}

          {/* Environmental Impact card */}
          {user && (
            <div className="mt-4 p-4 bg-[#0B3B24] rounded-2xl border border-[#39FF14]/40">
              <p className="text-[#39FF14] font-bold text-sm mb-3">🌿 Environmental Impact</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[#FAF8F0] font-bold text-base">{user.co2Saved.toFixed(1)}</p>
                  <p className="text-[#FAF8F0]/65 text-xs">kg CO₂</p>
                </div>
                <div>
                  <p className="text-[#FAF8F0] font-bold text-base">{user.waterSaved.toFixed(0)}</p>
                  <p className="text-[#FAF8F0]/65 text-xs">L Water</p>
                </div>
                <div>
                  <p className="text-[#FAF8F0] font-bold text-base">{user.plasticRecycled.toFixed(2)}</p>
                  <p className="text-[#FAF8F0]/65 text-xs">kg Plastic</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer: Dark mode toggle + Logout */}
        <div className="p-4 border-t border-[#D4E2D4] bg-[#FFFDF7] space-y-3">
          {/* Dark Mode Toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {darkMode ? (
                <Moon className="w-5 h-5 text-[#0B3B24]" />
              ) : (
                <Sun className="w-5 h-5 text-amber-500" />
              )}
              <span className="text-[#0B3B24] font-medium text-sm">
                {darkMode ? 'Forest Mode' : 'Ivory Theme'}
              </span>
            </div>
            {/* Pill toggle switch */}
            <button
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className={`relative w-12 h-6 rounded-full transition-colors duration-300 flex-shrink-0 ${
                darkMode ? 'bg-[#14532D] border border-[#39FF14]/60' : 'bg-[#D4E2D4]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full shadow transform transition-transform duration-300 ${
                  darkMode ? 'translate-x-6 bg-[#39FF14]' : 'translate-x-0 bg-[#FFFDF7]'
                }`}
              />
            </button>
          </div>

          {/* Logout */}
          <button
            onClick={() => { void logout(); onClose(); }}
            className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-red-50 transition-colors duration-200 text-left"
          >
            <div className="w-9 h-9 bg-red-50 rounded-xl flex items-center justify-center">
              <LogOut className="w-4 h-4 text-red-500" />
            </div>
            <span className="text-red-600 font-medium text-sm">Logout</span>
          </button>
        </div>
      </div>
    </>
  );
};
