import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Unsubscribe } from 'firebase/firestore';
import {
  signupUser,
  loginUser,
  loginWithGoogle as apiLoginWithGoogle,
  checkGoogleRedirectResult,
  resendVerificationEmail,
  reloadCurrentUser,
  logoutUser,
  onAuthChange,
  getProfile,
  listenProfile,
  performServerAction,
  getLeaderboard,
  getUserOrders,
} from '@/services/api';
import { signupSchema, loginSchema, deliveryInfoSchema } from '@/utils/validation';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  kruxBalance: number;
  greenScore: number;
  streak: number;
  lastScanDate: string | null;
  totalScans: number;
  co2Saved: number;
  waterSaved: number;
  plasticRecycled: number;
  location: string;
  rank: number;
  badges: string[];
  challengeProgress: Record<string, number>;
  lastChallengeReset: string | null;
  streakFreezes: number;
  lastSpinDate: string | null;
  xp: number;
  level: number;
  referralCode: string;
  referralCount: number;
  referredBy: string | null;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  stock: number;
  affiliateCommission: number;
  features: string[];
  rating: number;
  reviews: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  avatar: string;
  greenScore: number;
  location: string;
  rank: number;
  streak: number;
}

export interface DeliveryInfo {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export interface Order {
  id: string;
  products: { productId: string; quantity: number }[];
  total: number;
  deliveryInfo: DeliveryInfo;
  status: string;
  createdAt: number;
}

export const XP_PER_LEVEL = [
  0, 100, 250, 500, 900, 1400, 2100, 3000, 4200, 5700,
  7500, 10000, 13000, 17000, 22000, 28000, 35000, 43000, 52000, 62000,
];

export const LEVEL_NAMES = [
  'Novice', 'Eco Scout', 'Green Apprentice', 'Plastic Hunter', 'Recycler',
  'Eco Warrior', 'Nature Guardian', 'Planet Defender', 'Green Champion', 'Eco Legend',
  'Master Recycler', 'Sustainability Sage', 'Earth Protector', 'Planet Savior',
  'Eco Titan', 'Green God', 'Nature Spirit', 'Universe Guardian', 'Cosmic Eco', 'Infinity Hero',
];

export const ALL_BADGES: Record<string, { label: string; emoji: string; desc: string }> = {
  first_scan:   { label: 'First Scan',    emoji: '🔬', desc: 'Complete your first scan' },
  scans_10:     { label: '10 Scans',      emoji: '📦', desc: 'Complete 10 scans' },
  scans_50:     { label: '50 Scans',      emoji: '🎯', desc: 'Complete 50 scans' },
  scans_100:    { label: '100 Scans',     emoji: '💯', desc: 'Complete 100 scans' },
  streak_7:     { label: '7-Day Streak',  emoji: '🔥', desc: 'Maintain a 7-day streak' },
  streak_30:    { label: '30-Day Streak', emoji: '🌟', desc: 'Maintain a 30-day streak' },
  krux_100:     { label: '100 KRUX',      emoji: '💰', desc: 'Earn 100 KRUX total' },
  krux_500:     { label: '500 KRUX',      emoji: '🏆', desc: 'Earn 500 KRUX total' },
  eco_warrior:  { label: 'Eco Warrior',   emoji: '🦸', desc: 'Reach level 5' },
  planet_savior:{ label: 'Planet Savior', emoji: '🌍', desc: 'Reach level 10' },
};

export const DAILY_CHALLENGES = [
  { id: 'scan_3',   label: 'Scan 3 items today', target: 3,  reward: 20, type: 'daily' },
  { id: 'earn_30',  label: 'Earn 30 KRUX today', target: 30, reward: 15, type: 'daily' },
  { id: 'no_fraud', label: 'Clean scan streak',  target: 2,  reward: 10, type: 'daily' },
];
export const WEEKLY_CHALLENGE = {
  id: 'scan_20_week',
  label: 'Scan 20 items this week',
  target: 20,
  reward: 100,
  type: 'weekly',
};

const INITIAL_PRODUCTS: Product[] = [
  {
    id: '1',
    name: 'Eco Warrior Anime Tee',
    description: 'Limited edition anime-style eco warrior t-shirt made from 100% recycled materials. Features exclusive KRUX artwork.',
    price: 250,
    image: '👕',
    category: 'clothing',
    stock: 50,
    affiliateCommission: 25,
    features: ['100% Recycled Cotton', 'Eco-friendly dyes', 'Exclusive KRUX design', 'Available in S, M, L, XL', 'Pre-shrunk fabric', 'Machine washable'],
    rating: 4.8,
    reviews: 127,
  },
  {
    id: '2',
    name: 'Ocean Blue Steel Bottle',
    description: 'Premium stainless steel bottle with ocean-inspired design. Double-wall insulation keeps drinks cold for 24hrs or hot for 12hrs.',
    price: 150,
    image: '🍶',
    category: 'accessories',
    stock: 100,
    affiliateCommission: 20,
    features: ['500ml capacity', 'Double-wall vacuum insulation', 'BPA-free', 'Leak-proof cap', 'Easy-grip design', 'Dishwasher safe'],
    rating: 4.9,
    reviews: 243,
  },
  {
    id: '3',
    name: 'Street Style Baggy Pants',
    description: 'Comfortable baggy pants made from upcycled denim. Perfect blend of street style and sustainability.',
    price: 400,
    image: '👖',
    category: 'clothing',
    stock: 30,
    affiliateCommission: 30,
    features: ['Upcycled denim material', 'Relaxed fit', 'Multiple pockets', 'Adjustable waist', 'Available in 28-36 waist', 'Reinforced stitching'],
    rating: 4.6,
    reviews: 89,
  },
  {
    id: '4',
    name: 'Solar Power Bank 10000mAh',
    description: 'Eco-friendly solar-powered charger for all your devices. Charge on-the-go using sunlight or USB.',
    price: 350,
    image: '🔋',
    category: 'electronics',
    stock: 25,
    affiliateCommission: 15,
    features: ['10000mAh capacity', 'Solar + USB charging', 'Dual USB output', 'LED flashlight built-in', 'Water-resistant', 'Fast charging support'],
    rating: 4.5,
    reviews: 156,
  },
  {
    id: '5',
    name: 'Bamboo Wireless Earbuds',
    description: 'Premium wireless earbuds with sustainable bamboo charging case. Crystal clear audio with eco-conscious design.',
    price: 500,
    image: '🎧',
    category: 'electronics',
    stock: 20,
    affiliateCommission: 20,
    features: ['Bluetooth 5.2', 'Active noise cancellation', '24hr total battery life', 'Bamboo charging case', 'Touch controls', 'IPX5 water resistant'],
    rating: 4.7,
    reviews: 198,
  },
  {
    id: '6',
    name: 'Ocean Plastic Tote Bag',
    description: 'Stylish tote bag made from recycled ocean plastic. Each bag removes 1kg of plastic from the ocean.',
    price: 100,
    image: '👜',
    category: 'accessories',
    stock: 200,
    affiliateCommission: 25,
    features: ['Made from ocean plastic', 'Large 15L capacity', 'Reinforced handles', 'Interior pocket', 'Machine washable', 'Removes 1kg ocean plastic'],
    rating: 4.9,
    reviews: 312,
  },
  {
    id: '7',
    name: 'Anime Eco Hoodie',
    description: 'Cozy hoodie featuring exclusive eco-warrior anime art. Made with organic cotton and recycled polyester.',
    price: 450,
    image: '🧥',
    category: 'clothing',
    stock: 40,
    affiliateCommission: 25,
    features: ['60% organic cotton, 40% recycled polyester', 'Kangaroo pocket', 'Adjustable drawstring hood', 'Ribbed cuffs and hem', 'Exclusive artwork', 'Unisex design'],
    rating: 4.8,
    reviews: 167,
  },
  {
    id: '8',
    name: 'Smart LED Desk Lamp',
    description: 'Energy-efficient LED lamp with wireless charging base. Adjustable brightness and color temperature.',
    price: 300,
    image: '💡',
    category: 'electronics',
    stock: 35,
    affiliateCommission: 18,
    features: ['5 brightness levels', '3 color temperatures', '10W wireless charging', 'Touch controls', 'USB-C port', 'Auto-off timer'],
    rating: 4.6,
    reviews: 134,
  },
  {
    id: '9',
    name: 'Recycled Phone Case',
    description: 'Durable phone case made from recycled materials. Slim design with excellent protection.',
    price: 80,
    image: '📱',
    category: 'accessories',
    stock: 150,
    affiliateCommission: 30,
    features: ['100% recycled materials', 'Shock-absorbing design', 'Raised edges for screen protection', 'Wireless charging compatible', 'Multiple iPhone/Android models', 'Lifetime warranty'],
    rating: 4.4,
    reviews: 256,
  },
  {
    id: '10',
    name: 'Eco Sneakers',
    description: 'Comfortable sneakers made from recycled plastic bottles and natural rubber. Style meets sustainability.',
    price: 600,
    image: '👟',
    category: 'clothing',
    stock: 25,
    affiliateCommission: 22,
    features: ['Upper from 12 recycled bottles', 'Natural rubber sole', 'Organic cotton laces', 'Memory foam insole', 'Sizes 6-13', 'Carbon-neutral shipping'],
    rating: 4.7,
    reviews: 89,
  },
];

const FALLBACK_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'demo-1', name: 'EcoChampion', avatar: '🏆', greenScore: 15420, location: 'Mumbai', rank: 1, streak: 45 },
  { id: 'demo-2', name: 'GreenWarrior', avatar: '🌿', greenScore: 12350, location: 'Delhi', rank: 2, streak: 32 },
  { id: 'demo-3', name: 'PlasticHunter', avatar: '🎯', greenScore: 10890, location: 'Bangalore', rank: 3, streak: 28 },
];

function mapProfileToUser(uid: string, email: string, profile: Record<string, any>): User {
  return {
    id: uid,
    name: String(profile.name ?? 'Eco Hero'),
    email: email || String(profile.email ?? ''),
    avatar: String(profile.avatar ?? '🌱'),
    kruxBalance: Number(profile.krux_balance ?? 0),
    greenScore: Number(profile.green_score ?? 0),
    streak: Number(profile.streak ?? 0),
    lastScanDate: (profile.last_scan_date as string | null) ?? null,
    totalScans: Number(profile.total_scans ?? 0),
    co2Saved: Number(profile.co2_saved ?? 0),
    waterSaved: Number(profile.water_saved ?? 0),
    plasticRecycled: Number(profile.plastic_recycled ?? 0),
    location: String(profile.location ?? 'India'),
    rank: 0,
    badges: Array.isArray(profile.badges) ? (profile.badges as string[]) : [],
    challengeProgress: (profile.challenge_progress as Record<string, number>) ?? {},
    lastChallengeReset: (profile.last_challenge_reset as string | null) ?? null,
    streakFreezes: Number(profile.streak_freezes ?? 0),
    lastSpinDate: (profile.last_spin_date as string | null) ?? null,
    xp: Number(profile.xp ?? 0),
    level: Number(profile.level ?? 1),
    referralCode: String(profile.referral_code ?? uid.slice(0, 8).toUpperCase()),
    referralCount: Number(profile.referral_count ?? 0),
    referredBy: (profile.referred_by as string | null) ?? null,
  };
}

let authUnsubscribe: Unsubscribe | null = null;
let profileUnsubscribe: Unsubscribe | null = null;

function clearSensitiveLocalCaches() {
  try {
    localStorage.removeItem('krux_scan_metadata');
    localStorage.removeItem('krux_scan_history_v2');
  } catch {
    // ignore storage errors
  }
}

interface AppState {
  user: User | null;
  isAuthenticated: boolean;
  authChecked: boolean;
  emailVerified: boolean;
  isLoading: boolean;

  products: Product[];
  cart: { productId: string; quantity: number }[];
  orders: Order[];
  leaderboard: LeaderboardEntry[];

  activeTab: string;
  showRewardAnimation: boolean;
  newBadge: string | null;
  levelUpTo: number | null;
  darkMode: boolean;

  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signup: (name: string, email: string, password: string, location: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  resendVerification: () => Promise<{ success: boolean; error?: string }>;
  refreshEmailVerification: () => Promise<boolean>;

  triggerRewardCelebration: () => void;

  addToCart: (productId: string) => void;
  removeFromCart: (productId: string) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  checkout: (deliveryInfo: DeliveryInfo) => Promise<{ success: boolean; error?: string }>;

  setActiveTab: (tab: string) => void;
  dismissNewBadge: () => void;
  dismissLevelUp: () => void;
  toggleDarkMode: () => void;

  buyStreakFreeze: () => Promise<{ success: boolean; error?: string }>;
  spinWheelServer: () => Promise<{ prize: number; prizeIndex: number }>;
  claimReferralCode: (code: string) => Promise<{ success: boolean; error?: string }>;
  refreshLeaderboard: () => Promise<void>;

  initializeApp: () => void;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      authChecked: false,
      emailVerified: false,
      isLoading: false,
      products: INITIAL_PRODUCTS,
      cart: [],
      orders: [],
      leaderboard: FALLBACK_LEADERBOARD,
      activeTab: 'home',
      showRewardAnimation: false,
      newBadge: null,
      levelUpTo: null,
      darkMode: false,

      login: async (email, password) => {
        set({ isLoading: true });
        const parsed = loginSchema.safeParse({ email, password });
        if (!parsed.success) {
          set({ isLoading: false });
          return { success: false, error: parsed.error.issues[0].message };
        }
        try {
          const fbUser = await loginUser(parsed.data.email, parsed.data.password);
          const profile = await getProfile(fbUser.uid);
          if (!profile) {
            set({ isLoading: false });
            return { success: false, error: 'Profile not found' };
          }
          set({
            user: mapProfileToUser(fbUser.uid, fbUser.email ?? parsed.data.email, profile),
            isAuthenticated: true,
            emailVerified: fbUser.emailVerified,
            isLoading: false,
          });
          return { success: true };
        } catch (err: unknown) {
          set({ isLoading: false });
          const message = err instanceof Error ? err.message : 'Invalid email or password';
          return { success: false, error: message };
        }
      },

      signup: async (name, email, password, location) => {
        set({ isLoading: true });
        const parsed = signupSchema.safeParse({ name, email, password, location });
        if (!parsed.success) {
          set({ isLoading: false });
          return { success: false, error: parsed.error.issues[0].message };
        }
        try {
          const fbUser = await signupUser(
            parsed.data.name,
            parsed.data.email,
            parsed.data.password,
            parsed.data.location,
          );
          const profile = await getProfile(fbUser.uid);
          if (profile) {
            set({
              user: mapProfileToUser(fbUser.uid, fbUser.email ?? parsed.data.email, profile),
              isAuthenticated: true,
              emailVerified: fbUser.emailVerified,
              isLoading: false,
            });
            return { success: true };
          }
          set({ isLoading: false });
          return { success: false, error: 'Sign up failed' };
        } catch (err: unknown) {
          set({ isLoading: false });
          const message = err instanceof Error ? err.message : 'Sign up failed';
          return { success: false, error: message };
        }
      },

      loginWithGoogle: async () => {
        set({ isLoading: true });
        try {
          const fbUser = await apiLoginWithGoogle();
          if (!fbUser) {
            // Redirecting
            set({ isLoading: false });
            return { success: true };
          }
          const profile = await getProfile(fbUser.uid);
          if (profile) {
            set({
              user: mapProfileToUser(fbUser.uid, fbUser.email ?? '', profile),
              isAuthenticated: true,
              emailVerified: true,
              isLoading: false,
            });
          } else {
            set({ isLoading: false });
          }
          return { success: true };
        } catch (err: unknown) {
          set({ isLoading: false });
          const message = err instanceof Error ? err.message : 'Google sign-in failed';
          return { success: false, error: message };
        }
      },

      logout: async () => {
        if (profileUnsubscribe) {
          profileUnsubscribe();
          profileUnsubscribe = null;
        }
        clearSensitiveLocalCaches();
        try {
          await logoutUser();
        } catch (err) {
          console.error('Logout error:', err);
        }
        set({
          user: null,
          isAuthenticated: false,
          emailVerified: false,
          cart: [],
          orders: [],
          activeTab: 'home',
        });
      },

      resendVerification: async () => {
        try {
          await resendVerificationEmail();
          return { success: true };
        } catch (err: unknown) {
          return {
            success: false,
            error: err instanceof Error ? err.message : 'Could not send verification email',
          };
        }
      },

      refreshEmailVerification: async () => {
        try {
          const refreshed = await reloadCurrentUser();
          const verified = Boolean(refreshed?.emailVerified);
          set({ emailVerified: verified });
          if (verified) {
            await performServerAction({ type: 'daily_login' }).catch(() => undefined);
          }
          return verified;
        } catch {
          return false;
        }
      },

      triggerRewardCelebration: () => {
        set({ showRewardAnimation: true });
        setTimeout(() => set({ showRewardAnimation: false }), 700);
      },

      addToCart: (productId) => {
        set((state) => {
          const product = state.products.find((p) => p.id === productId);
          if (!product) return state;
          const existing = state.cart.find((item) => item.productId === productId);
          if (existing) {
            const nextQty = Math.min(product.stock, existing.quantity + 1);
            return {
              cart: state.cart.map((item) =>
                item.productId === productId ? { ...item, quantity: nextQty } : item,
              ),
            };
          }
          return { cart: [...state.cart, { productId, quantity: 1 }] };
        });
      },

      removeFromCart: (productId) => {
        set((state) => ({
          cart: state.cart.filter((item) => item.productId !== productId),
        }));
      },

      updateCartQuantity: (productId, quantity) => {
        const cleanQty = Number.isFinite(quantity) ? Math.floor(quantity) : 0;
        if (cleanQty <= 0) {
          get().removeFromCart(productId);
          return;
        }
        const product = get().products.find((p) => p.id === productId);
        const capped = Math.min(cleanQty, product?.stock ?? 50, 50);
        set((state) => ({
          cart: state.cart.map((item) =>
            item.productId === productId ? { ...item, quantity: capped } : item,
          ),
        }));
      },

      checkout: async (deliveryInfo) => {
        const { cart, user } = get();
        if (!user || cart.length === 0) {
          return { success: false, error: 'Cart is empty' };
        }
        const parsedDelivery = deliveryInfoSchema.safeParse(deliveryInfo);
        if (!parsedDelivery.success) {
          return { success: false, error: parsedDelivery.error.issues[0].message };
        }

        try {
          const result = await performServerAction<{ order: Order; newBalance: number }>({
            type: 'checkout',
            items: cart.map((c) => ({
              productId: c.productId,
              quantity: Math.max(1, Math.floor(c.quantity)),
            })),
            deliveryInfo: parsedDelivery.data,
          });
          set((state) => ({
            orders: [result.order, ...state.orders],
            cart: [],
            user: state.user ? { ...state.user, kruxBalance: result.newBalance } : null,
          }));
          get().triggerRewardCelebration();
          return { success: true };
        } catch (err: unknown) {
          return {
            success: false,
            error: err instanceof Error ? err.message : 'Checkout failed',
          };
        }
      },

      setActiveTab: (tab) => set({ activeTab: tab }),
      dismissNewBadge: () => set({ newBadge: null }),
      dismissLevelUp: () => set({ levelUpTo: null }),
      toggleDarkMode: () => set((state) => ({ darkMode: !state.darkMode })),

      buyStreakFreeze: async () => {
        try {
          const res = await performServerAction<{ newBalance: number; streakFreezes: number }>({
            type: 'buy_streak_freeze',
          });
          set((state) => ({
            user: state.user
              ? { ...state.user, kruxBalance: res.newBalance, streakFreezes: res.streakFreezes }
              : null,
          }));
          return { success: true };
        } catch (err: unknown) {
          return {
            success: false,
            error: err instanceof Error ? err.message : 'Could not buy streak freeze',
          };
        }
      },

      spinWheelServer: async () => {
        const res = await performServerAction<{
          prize: number;
          prizeIndex: number;
          newBalance: number;
          newXp: number;
          newLevel: number;
        }>({ type: 'spin_wheel' });

        const todayKey = new Date().toISOString().slice(0, 10);
        set((state) => ({
          user: state.user
            ? {
                ...state.user,
                kruxBalance: res.newBalance,
                xp: res.newXp,
                level: res.newLevel,
                lastSpinDate: todayKey,
              }
            : null,
        }));
        return { prize: res.prize, prizeIndex: res.prizeIndex };
      },

      claimReferralCode: async (code) => {
        try {
          const res = await performServerAction<{ newBalance: number }>({
            type: 'claim_referral',
            referral_code: code.trim().toUpperCase(),
          });
          set((state) => ({
            user: state.user
              ? { ...state.user, kruxBalance: res.newBalance, referredBy: 'claimed' }
              : null,
          }));
          get().triggerRewardCelebration();
          return { success: true };
        } catch (err: unknown) {
          return {
            success: false,
            error: err instanceof Error ? err.message : 'Invalid referral code',
          };
        }
      },

      refreshLeaderboard: async () => {
        try {
          const rows = await getLeaderboard(20);
          if (rows.length > 0) {
            const entries: LeaderboardEntry[] = rows.map((r: Record<string, any>, i: number) => ({
              id: String(r.id),
              name: String(r.name ?? 'Eco Hero'),
              avatar: String(r.avatar ?? '🌱'),
              greenScore: Number(r.green_score ?? 0),
              location: String(r.location ?? 'India'),
              rank: i + 1,
              streak: Number(r.streak ?? 0),
            }));
            set({ leaderboard: entries });
          }
        } catch {
          // Keep fallback leaderboard if offline/unpopulated
        }
      },

      initializeApp: () => {
        if (authUnsubscribe) return;

        void checkGoogleRedirectResult().catch(() => undefined);

        authUnsubscribe = onAuthChange(async (firebaseUser) => {
          if (profileUnsubscribe) {
            profileUnsubscribe();
            profileUnsubscribe = null;
          }

          if (!firebaseUser) {
            clearSensitiveLocalCaches();
            set({
              isAuthenticated: false,
              emailVerified: false,
              user: null,
              orders: [],
              authChecked: true,
            });
            return;
          }

          try {
            const isGoogle = firebaseUser.providerData.some(
              (p) => p.providerId === 'google.com',
            );
            const verified = firebaseUser.emailVerified || isGoogle;
            const profile = await getProfile(firebaseUser.uid);

            if (profile) {
              set({
                isAuthenticated: true,
                emailVerified: verified,
                user: mapProfileToUser(firebaseUser.uid, firebaseUser.email ?? '', profile),
                authChecked: true,
              });
            } else {
              set({
                isAuthenticated: true,
                emailVerified: verified,
                authChecked: true,
              });
            }

            profileUnsubscribe = listenProfile(firebaseUser.uid, (updatedProfile) => {
              set((state) => {
                const prevUser = state.user;
                const mapped = mapProfileToUser(
                  firebaseUser.uid,
                  firebaseUser.email ?? '',
                  updatedProfile,
                );
                const levelUpTo =
                  prevUser && mapped.level > prevUser.level ? mapped.level : state.levelUpTo;
                const newBadge =
                  prevUser && mapped.badges.length > prevUser.badges.length
                    ? mapped.badges[mapped.badges.length - 1]
                    : state.newBadge;

                return { user: mapped, levelUpTo, newBadge };
              });
            });

            if (verified) {
              void performServerAction({ type: 'daily_login' }).catch(() => undefined);
            }
            void get().refreshLeaderboard();
            void getUserOrders(firebaseUser.uid)
              .then((orders) => set({ orders }))
              .catch(() => undefined);
          } catch (err) {
            console.error('[Store] Initialization error:', err);
            set({ authChecked: true });
          }
        });
      },
    }),
    {
      name: 'krux-preferences',
      partialize: (state) => ({
        darkMode: state.darkMode,
      }),
    },
  ),
);
