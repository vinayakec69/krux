import { auth, db, rtdb, googleProvider, isFirebaseConfigured } from '../firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { ref, onValue, off } from 'firebase/database';
import { binIdSchema, profileUpdateSchema } from '@/utils/validation';
import { sanitizeInput } from '@/utils/security';

function assertFirebase() {
  if (!isFirebaseConfigured || !auth || !db || !rtdb) {
    throw new Error('Firebase is not configured. Check environment variables.');
  }
  return { auth, db, rtdb };
}

function generateClientReferralCode(uid: string): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes)
    .map((b) => b.toString(36).toUpperCase())
    .join('')
    .slice(0, 4);
  return `${uid.slice(0, 4).toUpperCase()}${rand}`.slice(0, 8);
}

async function createInitialProfile(
  fbUser: User,
  name: string,
  location: string,
) {
  const { db } = assertFirebase();
  const safeName = sanitizeInput(name || 'Eco Hero', 60) || 'Eco Hero';
  const safeLocation = sanitizeInput(location || 'India', 100) || 'India';

  await setDoc(doc(db, 'profiles', fbUser.uid), {
    name: safeName,
    email: fbUser.email ?? '',
    location: safeLocation,
    avatar: '🌱',
    krux_balance: 50,
    green_score: 0,
    streak: 0,
    last_scan_date: null,
    total_scans: 0,
    co2_saved: 0,
    water_saved: 0,
    plastic_recycled: 0,
    xp: 0,
    level: 1,
    badges: [],
    streak_freezes: 0,
    challenge_progress: {},
    last_challenge_reset: null,
    last_spin_date: null,
    referral_code: generateClientReferralCode(fbUser.uid),
    referral_count: 0,
    daily_scan_count: 0,
    last_login_xp_date: null,
    referred_by: null,
    created_at: serverTimestamp(),
  });
}

export async function ensureProfileForUser(
  fbUser: User,
  fallbackName?: string,
  fallbackLocation?: string,
) {
  const existing = await getProfile(fbUser.uid);
  if (existing) return existing;
  await createInitialProfile(
    fbUser,
    fallbackName ?? fbUser.displayName ?? 'Eco Hero',
    fallbackLocation ?? 'India',
  );
  return getProfile(fbUser.uid);
}

// ─────────────────────────────────────────────
// AUTH
// ─────────────────────────────────────────────

export async function signupUser(
  name: string,
  email: string,
  password: string,
  location: string,
) {
  const { auth } = assertFirebase();
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await createInitialProfile(cred.user, name, location);
  try {
    await sendEmailVerification(cred.user);
  } catch (err) {
    console.warn('[Auth] Failed to send verification email:', err);
  }
  return cred.user;
}

export async function loginUser(email: string, password: string) {
  const { auth } = assertFirebase();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function loginWithGoogle() {
  const { auth } = assertFirebase();
  if (!googleProvider) {
    throw new Error('Google Auth provider is not initialized.');
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureProfileForUser(cred.user);
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function checkGoogleRedirectResult() {
  if (!auth) return null;
  const cred = await getRedirectResult(auth);
  if (cred?.user) {
    await ensureProfileForUser(cred.user);
    return cred.user;
  }
  return null;
}

export async function resendVerificationEmail() {
  const { auth } = assertFirebase();
  if (!auth.currentUser) throw new Error('Not signed in');
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser() {
  const { auth } = assertFirebase();
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function logoutUser() {
  if (!auth) return;
  await signOut(auth);
}

export function onAuthChange(callback: (user: User | null) => void): Unsubscribe {
  if (!auth) {
    callback(null);
    return () => undefined;
  }
  return onAuthStateChanged(auth, callback);
}

// ─────────────────────────────────────────────
// PROFILE
// ─────────────────────────────────────────────

export async function getProfile(uid: string): Promise<Record<string, any> | null> {
  const { db } = assertFirebase();
  const snap = await getDoc(doc(db, 'profiles', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export function listenProfile(
  uid: string,
  callback: (data: Record<string, any>) => void,
): Unsubscribe {
  const { db } = assertFirebase();
  return onSnapshot(doc(db, 'profiles', uid), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
}

export async function updateCosmeticProfile(
  uid: string,
  updates: { name?: string; location?: string; avatar?: string },
) {
  const { db } = assertFirebase();
  const parsed = profileUpdateSchema.safeParse(updates);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Invalid profile update');
  }
  await updateDoc(doc(db, 'profiles', uid), parsed.data);
}

// ─────────────────────────────────────────────
// AUTHENTICATED API HELPER (Vercel Serverless)
// ─────────────────────────────────────────────

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function authedPost<T = Record<string, any>>(path: string, body: unknown): Promise<T> {
  const { auth } = assertFirebase();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in first.');
  }
  const idToken = await currentUser.getIdToken();

  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

// ─────────────────────────────────────────────
// HANDSHAKE — Step 1 (Server-mediated + RTDB listen)
// ─────────────────────────────────────────────

export async function initiateHandshake(bin_id: string): Promise<{ session_id: string }> {
  const { rtdb } = assertFirebase();
  const parsedBin = binIdSchema.safeParse(bin_id);
  if (!parsedBin.success) {
    throw new Error('Invalid Bin QR Code.');
  }
  const safeBinId = parsedBin.data;

  const { session_id } = await authedPost<{ session_id: string }>('/api/handshake-initiate', {
    bin_id: safeBinId,
  });

  const binRef = ref(rtdb, `bins/${safeBinId}`);
  return new Promise<{ session_id: string }>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      clearTimeout(timeout);
      off(binRef);
    };

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Bin didn't respond within 15s. Is it powered on and online?"));
    }, 15_000);

    onValue(
      binRef,
      (snapshot) => {
        if (settled) return;
        const data = snapshot.val();
        if (data && data.status === 'connected' && data.session_id === session_id) {
          settled = true;
          cleanup();
          resolve({ session_id });
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(err?.message || 'Realtime connection failed'));
      },
    );
  });
}

// ─────────────────────────────────────────────
// SCAN VALIDATE — Step 2 & 3 (Server-verified)
// ─────────────────────────────────────────────

export interface ScanValidatePayload {
  session_id: string;
  predicted_class: string;
  confidence: number;
  image_hash: string;
  perceptual_hash: string;
  color_histogram?: string;
  device_fingerprint?: string;
  gps?: { lat: number; lng: number };
}

export async function validateScan(payload: ScanValidatePayload) {
  return authedPost<{ valid: boolean; session_id: string; expected_krux: number }>(
    '/api/scan-validate',
    payload,
  );
}

// ─────────────────────────────────────────────
// REALTIME LISTENER — Step 6 (Session-scoped RTDB)
// ─────────────────────────────────────────────

export function listenForDropConfirmation(
  session_id: string,
  onConfirmed: (data: { status: string; krux_earned?: number; material?: string }) => void,
  onTimeoutOrError?: (reason: string) => void,
  timeoutMs = 30_000,
): () => void {
  const { rtdb } = assertFirebase();
  const rtdbRef = ref(rtdb, `drop_events/${session_id}`);
  let done = false;

  const cleanup = () => {
    clearTimeout(timeoutId);
    off(rtdbRef);
  };

  const timeoutId = setTimeout(() => {
    if (done) return;
    done = true;
    cleanup();
    onTimeoutOrError?.('Time expired waiting for physical bin drop.');
  }, timeoutMs);

  onValue(
    rtdbRef,
    (snap) => {
      if (done) return;
      const val = snap.val();
      if (val && val.status === 'confirmed') {
        done = true;
        cleanup();
        onConfirmed(val);
      } else if (val && val.status === 'failed') {
        done = true;
        cleanup();
        onTimeoutOrError?.(val.reason || 'Hardware rejected drop.');
      }
    },
    (err) => {
      if (done) return;
      done = true;
      cleanup();
      onTimeoutOrError?.(err?.message || 'Drop confirmation listener failed.');
    },
  );

  return () => {
    done = true;
    cleanup();
  };
}

// ─────────────────────────────────────────────
// SERVER-AUTHORITATIVE ECONOMY ACTIONS
// ─────────────────────────────────────────────

export async function performServerAction<T = Record<string, any>>(
  payload: Record<string, unknown>,
): Promise<T> {
  return authedPost<T>('/api/action', payload);
}

// ─────────────────────────────────────────────
// LEADERBOARD & ORDERS (Read-only)
// ─────────────────────────────────────────────

export async function getLeaderboard(limitCount = 20) {
  const { db } = assertFirebase();
  const q = query(
    collection(db, 'leaderboard'),
    orderBy('green_score', 'desc'),
    limit(limitCount),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getUserOrders(uid: string) {
  const { db } = assertFirebase();
  const q = query(
    collection(db, 'orders'),
    where('user_id', '==', uid),
    limit(20),
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as any)
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}
