const { getAdmin, encryptText, verifyState, getOrigin } = require('./_lib');

function htmlResponse(res, payload, targetOrigin) {
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeOrigin = JSON.stringify(targetOrigin || '*').replace(/</g, '\\u003c');
  const ok = !!payload.ok;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(ok ? 200 : 400).send(`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>MaMind · Koneksi Google Drive</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f3f7f4;color:#1b3026;text-align:center;padding:24px}.box{background:#fff;border:1px solid #d5e2d8;border-radius:20px;padding:24px 28px;max-width:380px;box-shadow:0 12px 32px rgba(0,0,0,.08)}h2{margin:0 0 8px}p{margin:0;color:#4a6659;font-size:.92rem}</style>
</head><body><div class="box">
<h2>${ok ? 'Google Drive Terhubung Permanen' : 'Koneksi Drive Dibatalkan'}</h2>
<p>${ok ? 'Jendela ini akan menutup otomatis…' : (payload.error || 'Silakan tutup jendela ini dan coba lagi.')}</p>
</div><script>
try {
  if (window.opener && !window.opener.closed) {
    window.opener.postMessage(${safePayload}, ${safeOrigin});
    setTimeout(() => window.close(), ${ok ? 450 : 2200});
  } else if (${ok}) {
    location.replace('/app.html?mode=google');
  }
} catch (e) {}
</script></body></html>`);
}

module.exports = async function handler(req, res) {
  const { code, state, error } = req.query || {};
  let origin = getOrigin(req);

  if (error) {
    return htmlResponse(res, { type: 'mamind-drive-auth', ok: false, error: 'Izin Drive dibatalkan (' + error + ').' }, origin);
  }
  if (!code || !state) {
    return htmlResponse(res, { type: 'mamind-drive-auth', ok: false, error: 'Parameter OAuth tidak lengkap.' }, origin);
  }

  try {
    const parsedState = verifyState(state);
    origin = parsedState.origin || origin;
    const redirectUri = origin + '/api/drive-callback';

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const data = await tokenRes.json();
    if (!tokenRes.ok || !data.access_token) {
      throw new Error(data.error_description || data.error || 'Gagal menukar kode izin Google Drive.');
    }

    const db = getAdmin().firestore();
    const docRef = db.collection('private_tokens').doc(parsedState.uid);
    const updateDoc = {
      email: parsedState.email || '',
      updatedAt: Date.now()
    };
    if (data.refresh_token) {
      updateDoc.refreshTokenEnc = encryptText(data.refresh_token);
    }
    await docRef.set(updateDoc, { merge: true });

    return htmlResponse(res, {
      type: 'mamind-drive-auth',
      ok: true,
      accessToken: data.access_token,
      expiresIn: Number(data.expires_in || 3500)
    }, origin);
  } catch (err) {
    return htmlResponse(res, {
      type: 'mamind-drive-auth',
      ok: false,
      error: err.message || 'Gagal menyelesaikan koneksi Drive.'
    }, origin);
  }
};
