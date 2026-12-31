const { getAdmin, decryptText, verifyFirebaseUser } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  res.setHeader('Cache-Control', 'no-store');
  try {
    const decoded = await verifyFirebaseUser(req);
    const db = getAdmin().firestore();
    const docRef = db.collection('private_tokens').doc(decoded.uid);
    const snap = await docRef.get();

    if (!snap.exists || !snap.data().refreshTokenEnc) {
      return res.status(200).json({ connected: false, needConsent: true });
    }

    const refreshToken = decryptText(snap.data().refreshTokenEnc);
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      })
    });
    const data = await tokenRes.json();

    if (!tokenRes.ok || !data.access_token) {
      if (data.error === 'invalid_grant') {
        await docRef.delete().catch(() => {});
        return res.status(200).json({ connected: false, needConsent: true, revoked: true });
      }
      return res.status(502).json({ error: data.error_description || data.error || 'Gagal menyegarkan token Drive.' });
    }

    return res.status(200).json({
      connected: true,
      accessToken: data.access_token,
      expiresIn: Number(data.expires_in || 3500)
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Gagal mengambil token Drive.' });
  }
};
