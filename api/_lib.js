const crypto = require('crypto');
const admin = require('firebase-admin');

function getAdmin() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '';
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON belum diisi di Vercel.');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    }
    if (parsed.private_key) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    admin.initializeApp({ credential: admin.credential.cert(parsed) });
  }
  return admin;
}

function getKeyBuffer() {
  const secret = process.env.TOKEN_ENC_KEY || '';
  if (secret.length < 32) throw new Error('TOKEN_ENC_KEY minimal 32 karakter.');
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptText(plain) {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64url');
}

function decryptText(payload) {
  const key = getKeyBuffer();
  const buf = Buffer.from(String(payload), 'base64url');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function signState(obj) {
  const key = getKeyBuffer();
  const data = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', key).update(data).digest('base64url');
  return data + '.' + sig;
}

function verifyState(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) throw new Error('State OAuth tidak valid.');
  const [data, sig] = parts;
  const key = getKeyBuffer();
  const expected = crypto.createHmac('sha256', key).update(data).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new Error('Signature state OAuth tidak cocok.');
  }
  const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  if (!parsed.exp || Date.now() > parsed.exp) throw new Error('Sesi izin OAuth kedaluwarsa. Coba lagi.');
  return parsed;
}

async function verifyFirebaseUser(req) {
  const authHeader = String(req.headers.authorization || '');
  const m = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!m) {
    const err = new Error('Token login Firebase tidak ditemukan.');
    err.status = 401;
    throw err;
  }
  const app = getAdmin();
  return app.auth().verifyIdToken(m[1]);
}

function getOrigin(req) {
  const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return proto + '://' + host;
}

module.exports = {
  getAdmin,
  encryptText,
  decryptText,
  signState,
  verifyState,
  verifyFirebaseUser,
  getOrigin
};
