import * as functions from 'firebase-functions/v1';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

admin.initializeApp();
const db = admin.firestore();
const rtdb = admin.database();

const ALLOWED_ORIGINS = new Set([
  'https://krux-wbh2.vercel.app',
  'https://krux1-mig.vercel.app',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
  'http://localhost:5173',
]);

const BIN_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COINS_MAP: Record<string, number> = {
  PET: 15,
  HDPE: 12,
  PP: 11,
  LDPE: 10,
  PVC: 8,
  PS: 7,
  OTHER: 5,
};

function handleCors(req: functions.https.Request, res: functions.Response): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'POST');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).send('');
    return true;
  }
  return false;
}

async function verifyCaller(req: functions.https.Request): Promise<admin.auth.DecodedIdToken> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const token = authHeader.slice(7).trim();
  const decoded = await admin.auth().verifyIdToken(token, true);
  const provider = decoded.firebase?.sign_in_provider;
  if (!decoded.email_verified && provider !== 'google.com') {
    throw new Error('EMAIL_NOT_VERIFIED');
  }
  return decoded;
}

function verifyBinSecret(req: functions.https.Request): boolean {
  const expected = process.env.BIN_API_KEY;
  const provided = req.headers['x-api-key'];
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const handshakeInitiate = functions.https.onRequest(async (req, res) => {
  if (handleCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const caller = await verifyCaller(req);
    const { bin_id } = req.body ?? {};
    if (typeof bin_id !== 'string' || !BIN_ID_REGEX.test(bin_id)) {
      res.status(400).json({ error: 'Invalid bin_id' });
      return;
    }

    const binSnap = await db.collection('bins').doc(bin_id).get();
    if (!binSnap.exists || binSnap.data()?.status === 'maintenance') {
      res.status(400).json({ error: 'Bin offline or unavailable' });
      return;
    }

    const session_id = crypto.randomUUID();
    await db.collection('scan_sessions').doc(session_id).set({
      user_id: caller.uid,
      bin_id,
      status: 'pending_scan',
      created_at: admin.firestore.FieldValue.serverTimestamp(),
      expires_at: admin.firestore.Timestamp.fromMillis(Date.now() + 5 * 60_000),
    });

    res.json({ session_id, status: 'ready_for_scan' });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'UNAUTHORIZED') {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (msg === 'EMAIL_NOT_VERIFIED') {
      res.status(403).json({ error: 'Email verification required' });
      return;
    }
    console.error('handshakeInitiate error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export const scanValidate = functions.https.onRequest(async (req, res) => {
  if (handleCors(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const caller = await verifyCaller(req);
    const { session_id, predicted_class, confidence, image_hash, perceptual_hash } = req.body ?? {};

    if (
      typeof session_id !== 'string' ||
      !UUID_REGEX.test(session_id) ||
      typeof predicted_class !== 'string' ||
      !(predicted_class in COINS_MAP) ||
      typeof confidence !== 'number' ||
      confidence < 0.4 ||
      confidence > 1 ||
      typeof image_hash !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(image_hash) ||
      typeof perceptual_hash !== 'string' ||
      !/^[a-f0-9]{16,64}$/i.test(perceptual_hash)
    ) {
      res.status(400).json({ error: 'Invalid scan payload' });
      return;
    }

    const sessionRef = db.collection('scan_sessions').doc(session_id);
    const pastScanRef = db.collection('past_scans').doc(image_hash.toLowerCase());

    const txRes = await db.runTransaction(async (tx) => {
      const [sessionSnap, pastSnap] = await Promise.all([tx.get(sessionRef), tx.get(pastScanRef)]);
      if (!sessionSnap.exists) return { status: 404, error: 'Session not found' };

      const sessionData = sessionSnap.data()!;
      if (sessionData.user_id !== caller.uid) return { status: 403, error: 'Forbidden' };
      if (sessionData.status !== 'pending_scan') return { status: 409, error: 'Invalid session state' };
      if (Date.now() > (sessionData.expires_at?.toMillis?.() ?? 0)) {
        tx.update(sessionRef, { status: 'expired' });
        return { status: 410, error: 'Session expired' };
      }
      if (pastSnap.exists) {
        tx.update(sessionRef, { status: 'rejected_duplicate' });
        return { status: 400, error: 'Duplicate image detected' };
      }

      tx.update(sessionRef, {
        status: 'awaiting_bin_drop',
        predicted_class,
        confidence,
        image_hash: image_hash.toLowerCase(),
        perceptual_hash: perceptual_hash.toLowerCase(),
      });

      return { status: 200, bin_id: sessionData.bin_id as string };
    });

    if (txRes.status !== 200) {
      res.status(txRes.status).json({ error: txRes.error });
      return;
    }

    await Promise.all([
      rtdb.ref(`scan_commands/${txRes.bin_id}`).set({
        session_id,
        material: predicted_class,
        timestamp: Date.now(),
        status: 'pending_drop',
      }),
      rtdb.ref(`drop_events/${session_id}`).set({
        status: 'waiting',
        user_id: caller.uid,
      }),
    ]);

    res.json({ status: 'awaiting_bin_drop', message: 'Please drop the item in the bin' });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'UNAUTHORIZED') {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (msg === 'EMAIL_NOT_VERIFIED') {
      res.status(403).json({ error: 'Email verification required' });
      return;
    }
    console.error('scanValidate error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export const binDropEvent = functions.https.onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    if (!verifyBinSecret(req)) {
      res.status(401).json({ error: 'Hardware Unauthorized' });
      return;
    }

    const { session_id, bin_id, ir_triggered, measured_weight_grams } = req.body ?? {};
    if (
      typeof session_id !== 'string' ||
      !UUID_REGEX.test(session_id) ||
      typeof bin_id !== 'string' ||
      !BIN_ID_REGEX.test(bin_id) ||
      ir_triggered !== true
    ) {
      res.status(400).json({ error: 'Invalid hardware drop payload' });
      return;
    }

    const sessionRef = db.collection('scan_sessions').doc(session_id);
    const txRes = await db.runTransaction(async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists) return { status: 404, error: 'Session not found' };
      const session = sessionSnap.data()!;
      if (session.bin_id !== bin_id) return { status: 403, error: 'Bin mismatch' };
      if (session.status !== 'awaiting_bin_drop') return { status: 409, error: 'Session already processed' };

      const userRef = db.collection('profiles').doc(session.user_id as string);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists) return { status: 404, error: 'User profile not found' };

      const kruxReward = COINS_MAP[session.predicted_class as string] ?? 5;
      const newBalance = Number(userSnap.data()?.krux_balance ?? 0) + kruxReward;

      tx.update(sessionRef, {
        status: 'completed',
        actual_weight: typeof measured_weight_grams === 'number' ? measured_weight_grams : null,
        completed_at: admin.firestore.FieldValue.serverTimestamp(),
      });
      tx.update(userRef, { krux_balance: newBalance });
      if (session.image_hash) {
        tx.set(db.collection('past_scans').doc(session.image_hash as string), {
          user_id: session.user_id,
          session_id,
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
      return { status: 200, kruxReward, userId: session.user_id as string };
    });

    if (txRes.status !== 200) {
      res.status(txRes.status).json({ error: txRes.error });
      return;
    }

    await Promise.all([
      rtdb.ref(`drop_events/${session_id}`).update({
        status: 'confirmed',
        user_id: txRes.userId,
        krux_earned: txRes.kruxReward,
      }),
      rtdb.ref(`scan_commands/${bin_id}`).remove(),
    ]);

    res.json({ success: true, reward: txRes.kruxReward });
  } catch (error) {
    console.error('binDropEvent error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
