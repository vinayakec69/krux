import crypto from 'crypto';
import admin from 'firebase-admin';
import { z } from 'zod';
import {
  type ApiRequest,
  type ApiResponse,
  applyCors,
  getFirebaseAdmin,
  handleApiError,
  readJsonBody,
  sendJson,
  verifyBearerUser,
} from './_lib/firebaseAdmin.js';
import {
  DAILY_LOGIN_XP,
  MAX_STREAK_FREEZES,
  REFERRAL_REWARD,
  SERVER_PRODUCTS,
  SPIN_PRIZES,
  STREAK_FREEZE_COST,
  checkEarnedBadges,
  computeLevel,
  getUtcDateKey,
} from './_lib/economy.js';

const deliveryInfoSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[0-9+\- ]{7,15}$/, 'Invalid phone number'),
  address: z.string().trim().min(5).max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().max(100).default(''),
  pincode: z.string().trim().regex(/^[0-9]{4,10}$/, 'Invalid pincode'),
});

const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily_login') }),
  z.object({ type: z.literal('spin_wheel') }),
  z.object({ type: z.literal('buy_streak_freeze') }),
  z.object({
    type: z.literal('claim_referral'),
    referral_code: z.string().trim().min(4).max(16).regex(/^[A-Za-z0-9]+$/),
  }),
  z.object({
    type: z.literal('checkout'),
    items: z
      .array(
        z.object({
          productId: z.string().min(1).max(32),
          quantity: z.number().int().min(1).max(50),
        }),
      )
      .min(1)
      .max(25),
    deliveryInfo: deliveryInfoSchema,
  }),
]);

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const user = await verifyBearerUser(req, true);
    const raw = await readJsonBody(req);
    const parsed = actionSchema.safeParse(raw);
    if (!parsed.success) {
      sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? 'Invalid action payload' });
      return;
    }

    const { db } = getFirebaseAdmin();
    const userRef = db.collection('profiles').doc(user.uid);
    const todayKey = getUtcDateKey();
    const action = parsed.data;

    if (action.type === 'daily_login') {
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists) return { granted: false };
        const p = snap.data()!;
        if (p.last_login_xp_date === todayKey) return { granted: false };

        const newXp = Number(p.xp ?? 0) + DAILY_LOGIN_XP;
        const newLevel = computeLevel(newXp);
        const existingBadges = Array.isArray(p.badges) ? (p.badges as string[]) : [];
        const unlocked = checkEarnedBadges({
          badges: existingBadges,
          totalScans: Number(p.total_scans ?? 0),
          streak: Number(p.streak ?? 0),
          kruxBalance: Number(p.krux_balance ?? 0),
          level: newLevel,
        });

        tx.update(userRef, {
          xp: newXp,
          level: newLevel,
          last_login_xp_date: todayKey,
          badges: [...existingBadges, ...unlocked],
        });
        return { granted: true, xp: newXp, level: newLevel };
      });
      sendJson(res, 200, result);
      return;
    }

    if (action.type === 'spin_wheel') {
      const prizeIndex = crypto.randomInt(0, SPIN_PRIZES.length);
      const prize = SPIN_PRIZES[prizeIndex];

      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists) return { status: 404, error: 'Profile not found' };
        const p = snap.data()!;
        if (p.last_spin_date === todayKey) {
          return { status: 429, error: 'Already spun today. Come back tomorrow!' };
        }

        const newBalance = Number(p.krux_balance ?? 0) + prize;
        const newXp = Number(p.xp ?? 0) + 10;
        const newLevel = computeLevel(newXp);
        const existingBadges = Array.isArray(p.badges) ? (p.badges as string[]) : [];
        const unlocked = checkEarnedBadges({
          badges: existingBadges,
          totalScans: Number(p.total_scans ?? 0),
          streak: Number(p.streak ?? 0),
          kruxBalance: newBalance,
          level: newLevel,
        });

        tx.update(userRef, {
          krux_balance: newBalance,
          xp: newXp,
          level: newLevel,
          last_spin_date: todayKey,
          badges: [...existingBadges, ...unlocked],
        });

        tx.set(userRef.collection('ledger').doc(), {
          amount: prize,
          tx_type: 'spin_reward',
          reference_id: todayKey,
          balance_after: newBalance,
          created_at: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { status: 200, prize, prizeIndex, newBalance, newXp, newLevel };
      });

      sendJson(res, result.status, result.status === 200 ? result : { error: result.error });
      return;
    }

    if (action.type === 'buy_streak_freeze') {
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists) return { status: 404, error: 'Profile not found' };
        const p = snap.data()!;
        const freezes = Number(p.streak_freezes ?? 0);
        const balance = Number(p.krux_balance ?? 0);
        if (freezes >= MAX_STREAK_FREEZES) {
          return { status: 400, error: 'Maximum streak freezes (3) already owned.' };
        }
        if (balance < STREAK_FREEZE_COST) {
          return { status: 400, error: 'Insufficient KRUX balance.' };
        }

        const newBalance = balance - STREAK_FREEZE_COST;
        tx.update(userRef, {
          krux_balance: newBalance,
          streak_freezes: freezes + 1,
        });
        tx.set(userRef.collection('ledger').doc(), {
          amount: -STREAK_FREEZE_COST,
          tx_type: 'streak_freeze',
          balance_after: newBalance,
          created_at: admin.firestore.FieldValue.serverTimestamp(),
        });
        return { status: 200, newBalance, streakFreezes: freezes + 1 };
      });
      sendJson(res, result.status, result.status === 200 ? result : { error: result.error });
      return;
    }

    if (action.type === 'claim_referral') {
      const code = action.referral_code.toUpperCase();
      const refQuery = await db
        .collection('profiles')
        .where('referral_code', '==', code)
        .limit(1)
        .get();

      if (refQuery.empty) {
        sendJson(res, 404, { error: 'Referral code not found.' });
        return;
      }

      const referrerRef = refQuery.docs[0].ref;
      if (referrerRef.id === user.uid) {
        sendJson(res, 400, { error: 'Self-referrals are not permitted.' });
        return;
      }

      const result = await db.runTransaction(async (tx) => {
        const [claimantSnap, referrerSnap] = await Promise.all([
          tx.get(userRef),
          tx.get(referrerRef),
        ]);
        if (!claimantSnap.exists || !referrerSnap.exists) {
          return { status: 404, error: 'Profile not found.' };
        }
        const claimant = claimantSnap.data()!;
        if (claimant.referred_by) {
          return { status: 409, error: 'Referral bonus already claimed for this account.' };
        }

        const referrer = referrerSnap.data()!;
        const refNewBalance = Number(referrer.krux_balance ?? 0) + REFERRAL_REWARD;
        const refNewXp = Number(referrer.xp ?? 0) + 50;
        const refNewLevel = computeLevel(refNewXp);
        const refNewCount = Number(referrer.referral_count ?? 0) + 1;

        const claimantBalance = Number(claimant.krux_balance ?? 0) + REFERRAL_REWARD;

        tx.update(userRef, {
          referred_by: referrerRef.id,
          krux_balance: claimantBalance,
        });
        tx.update(referrerRef, {
          krux_balance: refNewBalance,
          xp: refNewXp,
          level: refNewLevel,
          referral_count: refNewCount,
        });

        tx.set(referrerRef.collection('ledger').doc(), {
          amount: REFERRAL_REWARD,
          tx_type: 'referral_bonus',
          reference_id: user.uid,
          balance_after: refNewBalance,
          created_at: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { status: 200, newBalance: claimantBalance };
      });

      sendJson(res, result.status, result.status === 200 ? result : { error: result.error });
      return;
    }

    if (action.type === 'checkout') {
      const orderId = crypto.randomUUID();
      const result = await db.runTransaction(async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) return { status: 404, error: 'Profile not found' };

        let serverTotal = 0;
        const normalizedItems: { productId: string; name: string; quantity: number; unitPrice: number }[] = [];

        for (const item of action.items) {
          const catalogItem = SERVER_PRODUCTS[item.productId];
          if (!catalogItem) {
            return { status: 400, error: `Unknown product: ${item.productId}` };
          }
          const prodDoc = await tx.get(db.collection('products').doc(item.productId));
          const prodData = prodDoc.exists ? prodDoc.data()! : catalogItem;
          const unitPrice = Number(prodData.price ?? catalogItem.price);
          const stock = Number(prodData.stock ?? catalogItem.stock);

          if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
            return { status: 400, error: 'Invalid product pricing configuration' };
          }
          if (stock < item.quantity) {
            return { status: 409, error: `Insufficient stock for ${catalogItem.name}` };
          }

          serverTotal += unitPrice * item.quantity;
          normalizedItems.push({
            productId: item.productId,
            name: catalogItem.name,
            quantity: item.quantity,
            unitPrice,
          });

          if (prodDoc.exists) {
            tx.update(prodDoc.ref, { stock: stock - item.quantity });
          }
        }

        if (serverTotal <= 0) {
          return { status: 400, error: 'Invalid order total' };
        }

        const profile = userSnap.data()!;
        const currentBalance = Number(profile.krux_balance ?? 0);
        if (currentBalance < serverTotal) {
          return { status: 400, error: 'Insufficient KRUX balance' };
        }

        const newBalance = currentBalance - serverTotal;
        tx.update(userRef, { krux_balance: newBalance });

        const orderDoc = {
          id: orderId,
          user_id: user.uid,
          products: normalizedItems,
          total: serverTotal,
          deliveryInfo: action.deliveryInfo,
          status: 'confirmed',
          createdAt: Date.now(),
          created_at: admin.firestore.FieldValue.serverTimestamp(),
        };

        tx.set(db.collection('orders').doc(orderId), orderDoc);
        tx.set(userRef.collection('ledger').doc(orderId), {
          amount: -serverTotal,
          tx_type: 'purchase',
          reference_id: orderId,
          balance_after: newBalance,
          created_at: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { status: 200, order: orderDoc, newBalance };
      });

      sendJson(res, result.status, result.status === 200 ? result : { error: result.error });
    }
  } catch (err) {
    handleApiError(res, err);
  }
}
