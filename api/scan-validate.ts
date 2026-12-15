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
  COINS_MAP,
  MAX_DAILY_KRUX,
  MAX_DAILY_SCANS,
  MAX_HOURLY_SCANS,
  PHASH_HAMMING_THRESHOLD,
  getUtcDateKey,
  getUtcHourKey,
  hammingDistance,
} from './_lib/economy.js';

const bodySchema = z.object({
  session_id: z.string().uuid(),
  predicted_class: z.enum(['PET', 'HDPE', 'PVC', 'LDPE', 'PP', 'PS', 'OTHER']),
  confidence: z.number().min(0.4).max(1),
  image_hash: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid image hash'),
  perceptual_hash: z.string().regex(/^[a-f0-9]{16,64}$/i, 'Invalid perceptual hash'),
  color_histogram: z.string().max(2048).optional(),
  device_fingerprint: z.string().max(256).optional(),
  gps: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
});

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const user = await verifyBearerUser(req, true);
    const raw = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? 'Invalid scan payload' });
      return;
    }

    const body = parsed.data;
    const { db, rtdb } = getFirebaseAdmin();
    const sessionRef = db.collection('scan_sessions').doc(body.session_id);
    const rateRef = db.collection('rate_limits').doc(user.uid);
    const pastScanRef = db.collection('past_scans').doc(body.image_hash.toLowerCase());

    const todayKey = getUtcDateKey();
    const hourKey = getUtcHourKey();
    const serverCoins = COINS_MAP[body.predicted_class] ?? 5;

    const result = await db.runTransaction(async (tx) => {
      const [sessionSnap, rateSnap, pastSnap] = await Promise.all([
        tx.get(sessionRef),
        tx.get(rateRef),
        tx.get(pastScanRef),
      ]);

      if (!sessionSnap.exists) {
        return { status: 404, error: 'Session not found' };
      }

      const session = sessionSnap.data()!;
      if (session.user_id !== user.uid) {
        return { status: 403, error: 'Session does not belong to current user' };
      }
      if (session.status !== 'pending_scan') {
        return { status: 409, error: `Invalid session state: ${session.status}` };
      }

      const expiresAt = session.expires_at?.toMillis?.() ?? 0;
      if (Date.now() > expiresAt) {
        tx.update(sessionRef, { status: 'expired' });
        return { status: 410, error: 'Scan session expired. Please scan the bin QR again.' };
      }

      const rateData = rateSnap.exists ? rateSnap.data()! : {};
      const hourlyCount = rateData.hour_key === hourKey ? Number(rateData.hourly_count ?? 0) : 0;
      const dailyCount = rateData.date_key === todayKey ? Number(rateData.daily_count ?? 0) : 0;
      const dailyKrux = rateData.date_key === todayKey ? Number(rateData.daily_krux ?? 0) : 0;

      if (hourlyCount >= MAX_HOURLY_SCANS) {
        return { status: 429, error: 'Hourly scan limit reached (5/hr). Please wait before scanning again.' };
      }
      if (dailyCount >= MAX_DAILY_SCANS || dailyKrux >= MAX_DAILY_KRUX) {
        return { status: 429, error: 'Daily scan or KRUX earning limit reached.' };
      }

      // Exact image hash duplicate check (global across all accounts)
      if (pastSnap.exists) {
        tx.update(sessionRef, { status: 'rejected_duplicate' });
        return { status: 400, error: 'Duplicate image detected by anti-fraud engine.' };
      }

      // Perceptual hash near-duplicate check against user's recent scans
      const recentPhashes: string[] = Array.isArray(rateData.recent_phashes)
        ? rateData.recent_phashes
        : [];
      const nearMatch = recentPhashes.some(
        (h) => hammingDistance(body.perceptual_hash, h) < PHASH_HAMMING_THRESHOLD,
      );
      if (nearMatch) {
        tx.update(sessionRef, { status: 'rejected_duplicate' });
        return { status: 400, error: 'Duplicate or near-identical image already scanned.' };
      }

      tx.update(sessionRef, {
        status: 'awaiting_bin_drop',
        predicted_class: body.predicted_class,
        confidence: body.confidence,
        image_hash: body.image_hash.toLowerCase(),
        perceptual_hash: body.perceptual_hash.toLowerCase(),
        color_histogram: body.color_histogram ?? null,
        device_fingerprint: body.device_fingerprint ?? null,
        gps: body.gps ?? null,
        expected_coins: serverCoins,
        validated_at: admin.firestore.FieldValue.serverTimestamp(),
      });

      tx.set(
        rateRef,
        {
          hour_key: hourKey,
          hourly_count: hourlyCount + 1,
          date_key: todayKey,
          daily_count: dailyCount,
          daily_krux: dailyKrux,
        },
        { merge: true },
      );

      return { status: 200, bin_id: session.bin_id as string };
    });

    if (result.status !== 200) {
      sendJson(res, result.status, { error: result.error });
      return;
    }

    const binId = result.bin_id!;
    await Promise.all([
      rtdb.ref(`scan_commands/${binId}`).set({
        material: body.predicted_class,
        session_id: body.session_id,
        timestamp: Date.now(),
        status: 'pending_drop',
      }),
      rtdb.ref(`drop_events/${body.session_id}`).set({
        status: 'waiting',
        user_id: user.uid,
      }),
    ]);

    sendJson(res, 200, {
      valid: true,
      session_id: body.session_id,
      expected_krux: serverCoins,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
