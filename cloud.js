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
    const app = initializeApp(emulator ? { ...FIREBASE, projectId: 'demo-tts' } : FIREBASE), auth = A.getAuth(app), store = F.getFirestore(app);
    if (emulator) { A.connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true }); F.connectFirestoreEmulator(store, 'localhost', 8080) }
    await auth.authStateReady(); if (!auth.currentUser) await A.signInAnonymously(auth);
    const doc = p => { const r = F.doc(store, p); return { get: async () => { const s = await F.getDoc(r); return { id: s.id, exists: s.exists(), data: () => s.data() } }, set: d => F.setDoc(r, d), delete: () => F.deleteDoc(r) } };
    const collection = c => ({ limit: n => ({ get: async () => ({ docs: (await F.getDocs(F.query(F.collection(store, c), F.limit(n)))).docs.map(s => ({ id: s.id, data: () => s.data() })) }) }) });
    const canEdit = async () => { if (auth.currentUser.isAnonymous) return false; try { await doc('key/lock').get(); return true } catch { return false } };
    const admin = document.getElementById('admin-in');
    if (location.hash === '#admin' && !await canEdit()) {
      admin.hidden = false; if (!auth.currentUser.isAnonymous) admin.textContent = 'This account cannot open the dashboard. Use another';
      admin.onclick = async () => { try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); location.reload() } catch (e) { console.warn(e.code || e.message); if (!/popup-closed|cancelled/.test(e.code)) admin.textContent = 'Sign-in did not work. Try again' } };
    }
    return { db: { doc, collection }, user: { id: async () => auth.currentUser.uid, canEdit } };
  })();
  ready.catch(e => console.warn('Answers stay on this device:', e.code || e.message));
  window.claude = { use: n => ready.then(r => r[n], () => null) };
}
}
