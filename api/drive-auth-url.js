const { verifyFirebaseUser, signState, getOrigin } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const decoded = await verifyFirebaseUser(req);
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(500).json({ error: 'GOOGLE_CLIENT_ID belum diisi di Vercel.' });
    }
    const origin = getOrigin(req);
    const redirectUri = origin + '/api/drive-callback';
    const state = signState({
      uid: decoded.uid,
      email: decoded.email || '',
      origin,
      exp: Date.now() + 10 * 60 * 1000
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/drive.file',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state
    });
    if (decoded.email) params.set('login_hint', decoded.email);

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString()
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Gagal membuat tautan izin Drive.' });
  }
};
