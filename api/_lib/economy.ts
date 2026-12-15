export const COINS_MAP: Record<string, number> = {
  PET: 15,
  HDPE: 12,
  PP: 11,
  LDPE: 10,
  PVC: 8,
  PS: 7,
  OTHER: 5,
};

export const XP_PER_LEVEL = [
  0, 100, 250, 500, 900, 1400, 2100, 3000, 4200, 5700,
  7500, 10000, 13000, 17000, 22000, 28000, 35000, 43000, 52000, 62000,
];

export const SPIN_PRIZES = [5, 10, 15, 20, 25, 30, 50, 100];

export const MAX_HOURLY_SCANS = 5;
export const MAX_DAILY_SCANS = 20;
export const MAX_DAILY_KRUX = 200;
export const STREAK_FREEZE_COST = 50;
export const MAX_STREAK_FREEZES = 3;
export const REFERRAL_REWARD = 50;
export const DAILY_LOGIN_XP = 5;
export const PHASH_HAMMING_THRESHOLD = 5;

export const DAILY_CHALLENGES = [
  { id: 'scan_3', target: 3, reward: 20 },
  { id: 'earn_30', target: 30, reward: 15 },
  { id: 'no_fraud', target: 2, reward: 10 },
];
export const WEEKLY_CHALLENGE = { id: 'scan_20_week', target: 20, reward: 100 };

export const SERVER_PRODUCTS: Record<string, { id: string; name: string; price: number; stock: number }> = {
  '1': { id: '1', name: 'Eco Warrior Anime Tee', price: 250, stock: 50 },
  '2': { id: '2', name: 'Ocean Blue Steel Bottle', price: 150, stock: 100 },
  '3': { id: '3', name: 'Street Style Baggy Pants', price: 400, stock: 30 },
  '4': { id: '4', name: 'Solar Power Bank 10000mAh', price: 350, stock: 25 },
  '5': { id: '5', name: 'Bamboo Wireless Earbuds', price: 500, stock: 20 },
  '6': { id: '6', name: 'Ocean Plastic Tote Bag', price: 100, stock: 200 },
  '7': { id: '7', name: 'Anime Eco Hoodie', price: 450, stock: 40 },
  '8': { id: '8', name: 'Smart LED Desk Lamp', price: 300, stock: 35 },
  '9': { id: '9', name: 'Recycled Phone Case', price: 80, stock: 150 },
  '10': { id: '10', name: 'Eco Sneakers', price: 600, stock: 25 },
};

export function computeLevel(xp: number): number {
  let lv = 1;
  for (let i = 1; i < XP_PER_LEVEL.length; i++) {
    if (xp >= XP_PER_LEVEL[i]) lv = i + 1;
    else break;
  }
  return Math.min(lv, 20);
}

export function checkEarnedBadges(stats: {
  badges: string[];
  totalScans: number;
  streak: number;
  kruxBalance: number;
  level: number;
}): string[] {
  const b = stats.badges;
  const earned: string[] = [];
  if (!b.includes('first_scan') && stats.totalScans >= 1) earned.push('first_scan');
  if (!b.includes('scans_10') && stats.totalScans >= 10) earned.push('scans_10');
  if (!b.includes('scans_50') && stats.totalScans >= 50) earned.push('scans_50');
  if (!b.includes('scans_100') && stats.totalScans >= 100) earned.push('scans_100');
  if (!b.includes('streak_7') && stats.streak >= 7) earned.push('streak_7');
  if (!b.includes('streak_30') && stats.streak >= 30) earned.push('streak_30');
  if (!b.includes('krux_100') && stats.kruxBalance >= 100) earned.push('krux_100');
  if (!b.includes('krux_500') && stats.kruxBalance >= 500) earned.push('krux_500');
  if (!b.includes('eco_warrior') && stats.level >= 5) earned.push('eco_warrior');
  if (!b.includes('planet_savior') && stats.level >= 10) earned.push('planet_savior');
  return earned;
}

export function hammingDistance(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 999;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    const n1 = parseInt(a[i], 16);
    const n2 = parseInt(b[i], 16);
    if (Number.isNaN(n1) || Number.isNaN(n2)) return 999;
    const xor = n1 ^ n2;
    dist += [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4][xor];
  }
  return dist;
}

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function getUtcHourKey(date = new Date()): string {
  return date.toISOString().slice(0, 13); // YYYY-MM-DDTHH
}

export function getYesterdayUtcKey(date = new Date()): string {
  const prev = new Date(date.getTime() - 86_400_000);
  return getUtcDateKey(prev);
}
