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

const bodySchema = z.object({
  bin_id: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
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
      sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? 'Invalid bin_id' });
      return;
    }

    const { bin_id } = parsed.data;
    const { db, rtdb } = getFirebaseAdmin();

    // Ensure bin exists and isn't disabled in maintenance mode
    const binRef = db.collection('bins').doc(bin_id);
    const binSnap = await binRef.get();
    if (binSnap.exists && binSnap.data()?.status === 'maintenance') {
      sendJson(res, 422, { error: 'This bin is currently under maintenance.' });
      return;
    }
    if (!binSnap.exists) {
      await binRef.set({
        bin_id,
        status: 'online',
        location_name: 'KRUX EcoSort Station',
        created_at: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    const sessionId = crypto.randomUUID();
    const expiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + 5 * 60_000);

    await db.collection('scan_sessions').doc(sessionId).set({
      user_id: user.uid,
      bin_id,
      status: 'pending_handshake',
      created_at: admin.firestore.FieldValue.serverTimestamp(),
      expires_at: expiresAt,
    });

    await rtdb.ref(`bins/${bin_id}`).set({
      status: 'requesting_connection',
      session_id: sessionId,
      timestamp: Date.now(),
    });

    sendJson(res, 200, {
      session_id: sessionId,
      bin_id,
      status: 'requesting_connection',
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
