// Keeps answers in Firebase when the page runs outside claude.ai. It offers the same small interface
// as claude.ai's own database, so the page itself does not know the difference.
// These values name the project and are public by design. The database rules decide who can read what.
const FIREBASE = { projectId: 'amharic-voice-test-a73b', authDomain: 'amharic-voice-test-a73b.firebaseapp.com', apiKey: 'AIzaSyCyW6bwdzG6WvE3iWGotZRZ3vC99lxxN_w', appId: '1:720574129624:web:26899e2c21a6cd4934bead' };
{
const emulator = location.hostname === 'localhost' && location.search === '?emulator';
if (!window.claude?.use && (emulator || location.hostname.endsWith('.github.io'))) {
  const sdk = x => import(`https://www.gstatic.com/firebasejs/13.5.1/firebase-${x}.js`);
  const ready = (async () => {
    const [{ initializeApp }, A, F] = await Promise.all([sdk('app'), sdk('auth'), sdk('firestore-lite')]);
    const config = emulator ? { ...FIREBASE, projectId: 'demo-tts' } : FIREBASE;
    // Listeners get an anonymous login that stays in their browser. The admin login is separate and ends with the page.
    const open = (name, persistence) => {
      const app = initializeApp(config, name), auth = A.initializeAuth(app, { persistence }), store = F.getFirestore(app);
      if (emulator) { A.connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true }); F.connectFirestoreEmulator(store, 'localhost', 8080) }
      const doc = p => { const r = F.doc(store, p); return { get: async () => { const s = await F.getDoc(r); return { id: s.id, exists: s.exists(), data: () => s.data() } }, set: d => F.setDoc(r, d), delete: () => F.deleteDoc(r) } };
      const collection = c => ({ limit: n => ({ get: async () => ({ docs: (await F.getDocs(F.query(F.collection(store, c), F.limit(n)))).docs.map(s => ({ id: s.id, data: () => s.data() })) }) }) });
      return { auth, db: { doc, collection } };
    };
    const me = open('listener', [A.indexedDBLocalPersistence, A.browserLocalPersistence]);
    await me.auth.authStateReady(); if (!me.auth.currentUser) await A.signInAnonymously(me.auth);
    let boss;
    // Firebase logins are email addresses, so the username becomes one that can never receive mail.
    // Whoever sets up first owns the dashboard. The rules refuse any later claim.
    async function login(username, password, first) {
      boss ||= open('admin', A.inMemoryPersistence);
      const id = [boss.auth, `${username.trim().toLowerCase()}@listening-test.invalid`, password];
      if (first) { await A.createUserWithEmailAndPassword(...id).catch(e => { if (e.code !== 'auth/email-already-in-use') throw e; return A.signInWithEmailAndPassword(...id) }); await boss.db.doc('admin/owner').set({ uid: boss.auth.currentUser.uid }) }
      else await A.signInWithEmailAndPassword(...id);
      return boss.db;
    }
    return { db: me.db, user: { id: async () => me.auth.currentUser.uid, canEdit: async () => location.hash === '#admin' }, admin: { login, isSet: async () => (await me.db.doc('admin/owner').get()).exists } };
  })();
  ready.catch(e => console.warn('Answers stay on this device:', e.code || e.message));
  addEventListener('hashchange', () => location.reload());
  window.claude = { own: true, use: n => ready.then(r => r[n], () => null) };
}
}
