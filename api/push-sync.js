const { getAdmin, verifyFirebaseUser } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  res.setHeader('Cache-Control', 'no-store');
  try {
    const decoded = await verifyFirebaseUser(req);
    const app = getAdmin();
    const db = app.firestore();
    const devRef = db.collection('accounts').doc(decoded.uid).collection('maminders').doc('devices');
    const snap = await devRef.get();
    if (!snap.exists) {
      return res.status(200).json({ sent: 0, reason: 'no_devices' });
    }

    const rawTokens = snap.data().tokens || {};
    const tokenList = Array.isArray(rawTokens)
      ? rawTokens.filter(Boolean)
      : Object.values(rawTokens).map(v => (typeof v === 'string' ? v : v?.token)).filter(Boolean);

    if (!tokenList.length) {
      return res.status(200).json({ sent: 0, reason: 'empty_tokens' });
    }

    const resp = await app.messaging().sendEachForMulticast({
      tokens: tokenList,
      data: {
        type: 'mamind_sync',
        source: 'web',
        ts: String(Date.now())
      },
      android: {
        priority: 'high',
        ttl: 300000
      }
    });

    return res.status(200).json({
      sent: resp.successCount,
      failed: resp.failureCount
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Gagal mengirim push FCM.' });
  }
};
