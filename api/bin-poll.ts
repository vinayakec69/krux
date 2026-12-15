import admin from 'firebase-admin';
import { z } from 'zod';
import {
  type ApiRequest,
  type ApiResponse,
  applyCors,
  getFirebaseAdmin,
  handleApiError,
  sendJson,
  verifyBinApiKey,
} from './_lib/firebaseAdmin.js';

const binIdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'GET, OPTIONS', false)) return;
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!verifyBinApiKey(req)) {
    sendJson(res, 401, { error: 'Hardware unauthorized' });
    return;
  }

  try {
    const rawBinId = Array.isArray(req.query?.bin_id)
      ? req.query?.bin_id[0]
      : req.query?.bin_id;
    const parsed = binIdSchema.safeParse(rawBinId);
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Invalid bin_id' });
      return;
    }

    const binId = parsed.data;
    const { db, rtdb } = getFirebaseAdmin();

    // Update bin heartbeat
    await db.collection('bins').doc(binId).set(
      {
        bin_id: binId,
        status: 'online',
        last_heartbeat: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    // Check for pending handshake
    const binRtdbRef = rtdb.ref(`bins/${binId}`);
    const binSnap = await binRtdbRef.once('value');
    const binVal = binSnap.val() as { status?: string; session_id?: string } | null;

    let handshakeSessionId: string | null = null;
    if (binVal?.status === 'requesting_connection' && binVal.session_id) {
      handshakeSessionId = binVal.session_id;
      await Promise.all([
        binRtdbRef.update({ status: 'connected', connected_at: Date.now() }),
        db
          .collection('scan_sessions')
          .doc(handshakeSessionId)
          .update({ status: 'pending_scan' })
          .catch(() => undefined),
      ]);
    }

    // Check for pending scan command
    const cmdRef = rtdb.ref(`scan_commands/${binId}`);
    const cmdSnap = await cmdRef.once('value');
    const cmdVal = cmdSnap.val() as {
      status?: string;
      session_id?: string;
      material?: string;
    } | null;

    let command: { session_id: string; material: string } | null = null;
    if (cmdVal?.status === 'pending_drop' && cmdVal.session_id && cmdVal.material) {
      await cmdRef.update({ status: 'actuating', actuated_at: Date.now() });
      command = {
        session_id: cmdVal.session_id,
        material: cmdVal.material,
      };
    }

    sendJson(res, 200, {
      ok: true,
      handshake_connected: Boolean(handshakeSessionId),
      handshake_session_id: handshakeSessionId,
      command,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
