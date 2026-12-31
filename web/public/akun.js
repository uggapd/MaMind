// MaMind v1.0 — Firebase Auth, Firestore Sync, Drive 1x Permanent OAuth & FCM Push Trigger
export async function configured() {
  const result = await fetch('./firebase-config.json', { cache: 'no-cache' });
  if (!result.ok) throw Error('Konfigurasi belum tersedia');
  const raw = await result.json();
  if (!raw.projectId && !raw.apiKey) return null;
  const { apiKey, appId, projectId, authDomain } = raw;
  if (!/^[a-z][a-z0-9-]+$/.test(projectId) || !appId || !apiKey || authDomain !== projectId + '.firebaseapp.com') {
    throw Error('Periksa konfigurasi web Firebase.');
  }
  return { apiKey, appId, projectId, authDomain };
}

export async function connect(config) {
  const base = 'https://www.gstatic.com/firebasejs/12.0.0/';
  const [core, auth] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js')
  ]);
  const service = core.initializeApp(config);
  const session = auth.getAuth(service);
  await session.authStateReady();
  const login = async () => {
    const g = new auth.GoogleAuthProvider();
    g.setCustomParameters({ prompt: 'select_account' });
    await auth.signInWithPopup(session, g);
  };
  const signOut = () => auth.signOut(session);
  return { service, session, login, signOut, auth, base };
}

export async function openAccount() {
  const cfg = await configured();
  if (!cfg) throw Error('Proyek Firebase belum diatur.');
  const { service, session, signOut, auth, base } = await connect(cfg);
  if (!session.currentUser) throw Error('Silakan masuk kembali.');
  const uid = session.currentUser.uid;
  const owner = [...new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cfg.projectId + '|' + uid))
  )].map(b => b.toString(16).padStart(2, '0')).join('');

  const store = await import(base + 'firebase-firestore.js');
  const db = store.getFirestore(service);
  const ref = store.doc(db, 'accounts', uid, 'maminders', 'agenda');
  auth.onAuthStateChanged(session, user => { if (user?.uid !== uid) location.replace('./'); });
  const ensure = () => { if (session.currentUser?.uid !== uid) throw Error('Akun berubah'); };

  // In-memory Drive token cache (~50 min) so API isn't hit on every tab switch
  let cachedToken = '';
  let cachedExp = 0;
  let backendAvailable = null; // null = unknown, true = Vercel API online, false = static localhost

  async function requestBackendToken() {
    if (backendAvailable === false) return { fallback: true };
    try {
      const idToken = await session.currentUser.getIdToken();
      const r = await fetch('./api/drive-token', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + idToken }
      });
      if (r.status === 404 || r.status === 405) {
        backendAvailable = false;
        return { fallback: true };
      }
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(data.error || 'Gagal meminta token Drive dari server.');
      backendAvailable = true;
      return data;
    } catch (e) {
      if (backendAvailable === null && /Failed to fetch|404/i.test(String(e?.message || ''))) {
        backendAvailable = false;
        return { fallback: true };
      }
      throw e;
    }
  }

  async function runOneTimeConsentPopup() {
    const idToken = await session.currentUser.getIdToken();
    const r = await fetch('./api/drive-auth-url', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + idToken }
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.url) throw Error(data.error || 'Gagal memulai izin Google Drive.');

    return new Promise((resolve, reject) => {
      const w = 520, h = 640;
      const left = Math.max(0, Math.round((screen.width - w) / 2));
      const top = Math.max(0, Math.round((screen.height - h) / 2));
      const popup = window.open(data.url, 'mamind_drive_oauth', `width=${w},height=${h},left=${left},top=${top}`);
      if (!popup) return reject(Error('Pop-up diblokir browser. Izinkan pop-up untuk menghubungkan Drive.'));

      let settled = false;
      const cleanup = () => {
        window.removeEventListener('message', onMsg);
        clearInterval(poll);
      };
      const onMsg = ev => {
        if (ev.origin !== location.origin) return;
        const msg = ev.data;
        if (!msg || msg.type !== 'mamind-drive-auth') return;
        settled = true;
        cleanup();
        if (msg.ok && msg.accessToken) {
          cachedToken = msg.accessToken;
          cachedExp = Date.now() + Math.max(300, (msg.expiresIn || 3500) - 120) * 1000;
          resolve(msg.accessToken);
        } else {
          reject(Error(msg.error || 'Izin Google Drive dibatalkan.'));
        }
      };
      window.addEventListener('message', onMsg);
      const poll = setInterval(() => {
        if (!settled && popup.closed) {
          settled = true;
          cleanup();
          reject(Error('Jendela izin Drive ditutup sebelum selesai.'));
        }
      }, 500);
    });
  }

  async function legacyPopupDriveToken() {
    const provider = new auth.GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    provider.setCustomParameters({ login_hint: session.currentUser.email || '', prompt: 'consent' });
    const result = await auth.reauthenticateWithPopup(session.currentUser, provider);
    ensure();
    const token = auth.GoogleAuthProvider.credentialFromResult(result)?.accessToken;
    if (!token || result.user.uid !== uid) throw Error('Pilih akun Google yang sama.');
    cachedToken = token;
    cachedExp = Date.now() + 50 * 60 * 1000;
    return token;
  }

  async function triggerSilentPush() {
    if (backendAvailable === false) return;
    try {
      const idToken = await session.currentUser.getIdToken();
      await fetch('./api/push-sync', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + idToken }
      });
    } catch {}
  }

  return {
    owner,
    signOut,
    // Silent check (zero pop-ups) — automatically connects Drive if already authorized once!
    async driveTokenSilent() {
      ensure();
      if (cachedToken && Date.now() < cachedExp) return cachedToken;
      const res = await requestBackendToken();
      if (res.connected && res.accessToken) {
        cachedToken = res.accessToken;
        cachedExp = Date.now() + Math.max(300, (res.expiresIn || 3500) - 120) * 1000;
        return cachedToken;
      }
      return '';
    },
    // Interactive connect — uses silent backend refresh first; only opens 1-time consent popup once!
    async driveToken(forceRefresh = false) {
      ensure();
      if (!forceRefresh && cachedToken && Date.now() < cachedExp) return cachedToken;
      const res = await requestBackendToken();
      if (res.connected && res.accessToken) {
        cachedToken = res.accessToken;
        cachedExp = Date.now() + Math.max(300, (res.expiresIn || 3500) - 120) * 1000;
        return cachedToken;
      }
      if (res.needConsent) {
        return runOneTimeConsentPopup();
      }
      return legacyPopupDriveToken();
    },
    name: session.currentUser.email || 'Akun Google',
    async read() {
      ensure();
      const doc = await store.getDocFromServer(ref);
      ensure();
      if (!doc.exists()) return { hash: '', data: null };
      const { state, revision } = doc.data();
      return { hash: revision, data: JSON.parse(state) };
    },
    async write(previous, state) {
      ensure();
      if (new TextEncoder().encode(state).length > 850000) throw Object.assign(Error('Ukuran data'), { status: 413 });
      const res = await store.runTransaction(db, async tx => {
        const prior = await tx.get(ref);
        ensure();
        if ((prior.exists() ? prior.data().revision : 'new') !== previous) {
          throw Object.assign(Error('Revisi berubah'), { status: 409 });
        }
        const revision = crypto.randomUUID();
        tx.set(ref, { state, revision });
        return { hash: revision };
      });
      triggerSilentPush();
      return res;
    }
  };
}
