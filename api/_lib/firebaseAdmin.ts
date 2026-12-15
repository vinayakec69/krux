import crypto from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import admin from 'firebase-admin';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export type ApiResponse = ServerResponse;

const DEFAULT_ALLOWED_ORIGINS = [
  'https://krux-wbh2.vercel.app',
  'https://krux1-mig.vercel.app',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function getAllowedOrigins(): string[] {
  const extra = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const vercelUrl = process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : [];
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra, ...vercelUrl]));
}

export function applyCors(
  req: ApiRequest,
  res: ApiResponse,
  methods = 'POST, OPTIONS',
  allowBrowserCors = true,
): boolean {
  if (allowBrowserCors) {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const allowed = getAllowedOrigins();
    if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', methods);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export function sendJson(res: ApiResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

const MAX_BODY_BYTES = 32 * 1024;

export async function readJsonBody(req: ApiRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      return JSON.parse(req.body);
    }
    return req.body;
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', () => reject(new Error('READ_ERROR')));
  });
}

function parseServiceAccount(): admin.ServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_MISSING');
  }
  const jsonStr = raw.startsWith('{')
    ? raw
    : Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(jsonStr) as admin.ServiceAccount;
}

export function getFirebaseAdmin(): {
  auth: admin.auth.Auth;
  db: admin.firestore.Firestore;
  rtdb: admin.database.Database;
} {
  if (!admin.apps.length) {
    const serviceAccount = parseServiceAccount();
    const projectId =
      (serviceAccount as unknown as { project_id?: string }).project_id ||
      process.env.VITE_FIREBASE_PROJECT_ID;
    const databaseURL =
      process.env.FIREBASE_DATABASE_URL ||
      process.env.VITE_FIREBASE_DATABASE_URL ||
      (projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : undefined);

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL,
    });
  }

  return {
    auth: admin.auth(),
    db: admin.firestore(),
    rtdb: admin.database(),
  };
}

export interface VerifiedUser {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export async function verifyBearerUser(
  req: ApiRequest,
  requireVerifiedEmail = true,
): Promise<VerifiedUser> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const token = header.slice(7).trim();
  if (!token) {
    throw new Error('UNAUTHORIZED');
  }

  const { auth } = getFirebaseAdmin();
  const decoded = await auth.verifyIdToken(token, true);
  const provider = decoded.firebase?.sign_in_provider;
  const emailVerified = Boolean(decoded.email_verified) || provider === 'google.com';

  if (requireVerifiedEmail && !emailVerified) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  return {
    uid: decoded.uid,
    email: decoded.email ?? '',
    name: typeof decoded.name === 'string' ? decoded.name : 'Eco Hero',
    emailVerified,
  };
}

export function verifyBinApiKey(req: ApiRequest): boolean {
  const expected = process.env.BIN_API_KEY;
  const provided = req.headers['x-bin-api-key'];
  if (!expected || typeof provided !== 'string') return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function handleApiError(res: ApiResponse, err: unknown): void {
  const msg = err instanceof Error ? err.message : 'UNKNOWN';
  if (msg === 'UNAUTHORIZED') {
    sendJson(res, 401, { error: 'Authentication required' });
    return;
  }
  if (msg === 'EMAIL_NOT_VERIFIED') {
    sendJson(res, 403, { error: 'Please verify your email address before scanning or redeeming rewards.' });
    return;
  }
  if (msg === 'FIREBASE_SERVICE_ACCOUNT_MISSING') {
    sendJson(res, 503, { error: 'Server authentication service is not configured yet.' });
    return;
  }
  if (msg === 'PAYLOAD_TOO_LARGE') {
    sendJson(res, 413, { error: 'Request payload too large' });
    return;
  }
  if (msg === 'INVALID_JSON') {
    sendJson(res, 400, { error: 'Invalid JSON request body' });
    return;
  }
  console.error('[KRUX API Error]', err);
  sendJson(res, 500, { error: 'Internal server error' });
}
