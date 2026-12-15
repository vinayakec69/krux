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
  verifyBinApiKey,
} from './_lib/firebaseAdmin.js';
import {
  COINS_MAP,
  DAILY_CHALLENGES,
  MAX_DAILY_KRUX,
  WEEKLY_CHALLENGE,
  checkEarnedBadges,
  computeLevel,
  getUtcDateKey,
  getYesterdayUtcKey,
} from './_lib/economy.js';

const bodySchema = z.object({
  bin_id: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
  session_id: z.string().uuid(),
  ir_triggered: z.boolean(),
  optical_adc: z.number().min(0).max(4095).optional(),
  metal_detected: z.boolean().optional(),
  measured_weight_grams: z.number().min(0).max(20000).optional(),
});

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'POST, OPTIONS', false)) return;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!verifyBinApiKey(req)) {
    sendJson(res, 401, { error: 'Hardware unauthorized' });
    return;
  }

  try {
    const raw = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? 'Invalid drop payload' });
      return;
    }

    const { bin_id, session_id, ir_triggered, optical_adc, metal_detected, measured_weight_grams } =
      parsed.data;

    if (!ir_triggered) {
      sendJson(res, 400, { error: 'Physical IR drop not detected; reward denied.' });
      return;
    }

    const { db, rtdb } = getFirebaseAdmin();
    const sessionRef = db.collection('scan_sessions').doc(session_id);
    const todayKey = getUtcDateKey();
    const yesterdayKey = getYesterdayUtcKey();

    const txResult = await db.runTransaction(async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists) {
        return { status: 404, error: 'Session not found' };
      }

      const session = sessionSnap.data()!;
      if (session.bin_id !== bin_id) {
        return { status: 403, error: 'Bin mismatch for session' };
      }
      if (session.status !== 'awaiting_bin_drop') {
        return { status: 409, error: `Session already ${session.status}` };
      }

      const userId = session.user_id as string;
      const userRef = db.collection('profiles').doc(userId);
      const rateRef = db.collection('rate_limits').doc(userId);

      const [userSnap, rateSnap] = await Promise.all([tx.get(userRef), tx.get(rateRef)]);
      if (!userSnap.exists) {
        return { status: 404, error: 'User profile not found' };
      }

      const profile = userSnap.data()!;
      const rateData = rateSnap.exists ? rateSnap.data()! : {};
      const dailyKrux = rateData.date_key === todayKey ? Number(rateData.daily_krux ?? 0) : 0;
      const dailyCount = rateData.date_key === todayKey ? Number(rateData.daily_count ?? 0) : 0;

      const baseCoins = COINS_MAP[session.predicted_class as string] ?? 5;
      const scanReward = Math.max(0, Math.min(baseCoins, MAX_DAILY_KRUX - dailyKrux));

      // Streak calculation (UTC date)
      const lastScanDate = (profile.last_scan_date as string | null) ?? null;
      let newStreak = Number(profile.streak ?? 0);
      let streakFreezes = Number(profile.streak_freezes ?? 0);

      if (!lastScanDate) {
        newStreak = 1;
      } else if (lastScanDate === yesterdayKey) {
        newStreak += 1;
      } else if (lastScanDate !== todayKey) {
        if (streakFreezes > 0) {
          streakFreezes -= 1;
        } else {
          newStreak = 1;
        }
      }

      // Challenge progress (UTC date)
      const prevReset = (profile.last_challenge_reset as string | null) ?? null;
      const prevProgress = (profile.challenge_progress as Record<string, number>) ?? {};
      const progress: Record<string, number> =
        prevReset === todayKey
          ? { ...prevProgress }
          : {
              scan_3: 0,
              earn_30: 0,
              no_fraud: 0,
              scan_20_week: prevProgress[WEEKLY_CHALLENGE.id] ?? 0,
            };

      let bonusCoins = 0;
      let bonusXp = 0;
      const increments: Record<string, number> = {
        scan_3: 1,
        earn_30: scanReward,
        no_fraud: 1,
        scan_20_week: 1,
      };

      for (const ch of [...DAILY_CHALLENGES, WEEKLY_CHALLENGE]) {
        const before = progress[ch.id] ?? 0;
        const after = before + (increments[ch.id] ?? 0);
        progress[ch.id] = after;
        if (before < ch.target && after >= ch.target) {
          bonusCoins += ch.reward;
          bonusXp += 20;
        }
      }

      const totalCoinsEarned = scanReward + bonusCoins;
      const newBalance = Number(profile.krux_balance ?? 0) + totalCoinsEarned;
      const newGreenScore = Number(profile.green_score ?? 0) + scanReward * 2;
      const newTotalScans = Number(profile.total_scans ?? 0) + 1;
      const newXp = Number(profile.xp ?? 0) + 25 + bonusXp;
      const newLevel = computeLevel(newXp);
      const existingBadges = Array.isArray(profile.badges) ? (profile.badges as string[]) : [];
      const unlocked = checkEarnedBadges({
        badges: existingBadges,
        totalScans: newTotalScans,
        streak: newStreak,
        kruxBalance: newBalance,
        level: newLevel,
      });
      const mergedBadges = [...existingBadges, ...unlocked];

      tx.update(sessionRef, {
        status: 'completed',
        krux_earned: totalCoinsEarned,
        optical_adc: optical_adc ?? null,
        metal_detected: metal_detected ?? null,
        measured_weight_grams: measured_weight_grams ?? null,
        completed_at: admin.firestore.FieldValue.serverTimestamp(),
      });

      tx.update(userRef, {
        krux_balance: newBalance,
        green_score: newGreenScore,
        total_scans: newTotalScans,
        co2_saved: Number(profile.co2_saved ?? 0) + 0.5,
        water_saved: Number(profile.water_saved ?? 0) + 2,
        plastic_recycled: Number(profile.plastic_recycled ?? 0) + 0.05,
        streak: newStreak,
        streak_freezes: streakFreezes,
        last_scan_date: todayKey,
        xp: newXp,
        level: newLevel,
        badges: mergedBadges,
        challenge_progress: progress,
        last_challenge_reset: todayKey,
      });

      // Public non-PII leaderboard projection
      tx.set(
        db.collection('leaderboard').doc(userId),
        {
          name: profile.name ?? 'Eco Hero',
          avatar: profile.avatar ?? '🌱',
          location: profile.location ?? '',
          green_score: newGreenScore,
          streak: newStreak,
          level: newLevel,
        },
        { merge: true },
      );

      // Ledger audit record
      tx.set(userRef.collection('ledger').doc(session_id), {
        amount: totalCoinsEarned,
        tx_type: 'scan_reward',
        reference_id: session_id,
        material: session.predicted_class,
        balance_after: newBalance,
        created_at: admin.firestore.FieldValue.serverTimestamp(),
      });

      // Record image hash & perceptual hash to prevent reuse
      if (session.image_hash) {
        tx.set(db.collection('past_scans').doc(session.image_hash as string), {
          user_id: userId,
          session_id,
          created_at: admin.firestore.FieldValue.serverTimestamp(),
        });
      }

      const prevPhashes: string[] = Array.isArray(rateData.recent_phashes)
        ? rateData.recent_phashes
        : [];
      const nextPhashes = session.perceptual_hash
        ? [...prevPhashes.slice(-99), session.perceptual_hash as string]
        : prevPhashes;

      tx.set(
        rateRef,
        {
          date_key: todayKey,
          daily_count: dailyCount + 1,
          daily_krux: dailyKrux + scanReward,
          recent_phashes: nextPhashes,
        },
        { merge: true },
      );

      return {
        status: 200,
        userId,
        totalCoinsEarned,
        newBalance,
        material: session.predicted_class as string,
      };
    });

    if (txResult.status !== 200) {
      sendJson(res, txResult.status, { error: txResult.error });
      return;
    }

    await Promise.all([
      rtdb.ref(`drop_events/${session_id}`).set({
        status: 'confirmed',
        user_id: txResult.userId,
        krux_earned: txResult.totalCoinsEarned,
        material: txResult.material,
        timestamp: Date.now(),
      }),
      rtdb.ref(`scan_commands/${bin_id}`).remove(),
    ]);

    sendJson(res, 200, {
      success: true,
      krux_earned: txResult.totalCoinsEarned,
      new_balance: txResult.newBalance,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
