/* Sign-in gate. The page holds no reference content. After a Google
   sign-in, the content is read from Firestore, where security rules
   allow only the addresses listed in access/allowed. */
import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, getDocs, query, orderBy, terminate, clearIndexedDbPersistence
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

const gate = document.getElementById('authGate');
const msg = document.getElementById('authMsg');
const btn = document.getElementById('authBtn');
const outBtn = document.getElementById('authSignOut');
let loaded = false;

function say(text) { if (msg) msg.textContent = text; }

async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  say('Opening Google sign-in…');
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (err && err.code === 'auth/popup-closed-by-user') { say(''); return; }
    say('Sign-in did not work. Please try again.');
  }
}

async function doSignOut() {
  try { await signOut(auth); } catch (e) {}
  // Remove the saved copy of the content from this device.
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch (e) {}
  location.replace(location.pathname);
}

function addSignOutToIndex(user) {
  const scroll = document.querySelector('.index-scroll');
  if (!scroll || document.getElementById('indexSignOut')) return;
  const wrap = document.createElement('div');
  wrap.className = 'index-account';
  const who = document.createElement('p');
  who.className = 'index-hint';
  who.textContent = 'Signed in as ' + (user.email || 'you');
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'indexSignOut';
  b.className = 'index-signout';
  b.textContent = 'Sign out';
  b.addEventListener('click', doSignOut);
  wrap.append(who, b);
  scroll.appendChild(wrap);
}

async function loadContent(user) {
  if (loaded) return;
  say('Loading…');
  if (btn) btn.hidden = true;
  let snap;
  try {
    snap = await getDocs(query(collection(db, 'content'), orderBy('order')));
  } catch (err) {
    if (err && err.code === 'permission-denied') {
      say(user.email + ' does not have access. Sign out and use an allowed Google account.');
    } else {
      say('Could not load the content. Check your connection and reload.');
    }
    if (outBtn) outBtn.hidden = false;
    return;
  }
  if (snap.empty) {
    say(navigator.onLine ? 'No content found yet.' : 'You are offline, and this device has no saved copy yet.');
    if (outBtn) outBtn.hidden = false;
    return;
  }
  const main = document.getElementById('main-content');
  const html = snap.docs.map(d => d.data().html || '').join('\n');
  loaded = true;
  if (gate) gate.remove();
  main.insertAdjacentHTML('beforeend', html);
  document.body.classList.remove('locked');
  if (typeof window.__startApp === 'function') window.__startApp();
  addSignOutToIndex(user);
}

if (btn) btn.addEventListener('click', signIn);
if (outBtn) outBtn.addEventListener('click', doSignOut);

getRedirectResult(auth).catch(() => say('Sign-in did not work. Please try again.'));
onAuthStateChanged(auth, (user) => {
  if (user) { loadContent(user); return; }
  if (loaded) { location.replace(location.pathname); return; }
  say('');
  if (btn) btn.hidden = false;
  if (outBtn) outBtn.hidden = true;
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
