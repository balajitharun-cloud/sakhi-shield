/* ============================================================
   Sakhi Shield - Firebase auth & Firestore (firebase.js)

   The app's account system: Google or email sign-in, and a
   Firestore store for the signed-in user's data - users/{uid}
   (profile), users/{uid}/contacts, users/{uid}/complaints and
   users/{uid}/sos.

   This file is an ES module loaded by the pages that use accounts
   (login, tools, contacts, complaint, sos); everything is also
   bridged onto window.SSFirebase and window.SS for the site's
   classic scripts. Firebase itself comes from the gstatic CDN, so
   with no connection this file never defines the bridge and the
   rest of the site keeps working exactly as the offline-first
   design intends.
   ============================================================ */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, doc, setDoc, collection, addDoc, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCFCjyjAzEbi3b1ToxNxGeXeOVXo2J4k5k",
  authDomain: "thar-c0e20.firebaseapp.com",
  projectId: "thar-c0e20",
  storageBucket: "thar-c0e20.firebasestorage.app",
  messagingSenderId: "1007966232471",
  appId: "1:1007966232471:web:f39463657d8fbbda2e2ed2"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
const provider = new GoogleAuthProvider();

const SS = window.SS;

function friendlyError(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/popup-blocked') {
    return 'The browser blocked the sign-in window. Allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This site address is not allowed for sign-in yet. Add it under Firebase console > Authentication > Settings > Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in method is not enabled on the Firebase project yet.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Wrong email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'That email already has an account. Log in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Use at least 6 characters for the password.';
  }
  if (code === 'auth/invalid-email') {
    return 'That does not look like a valid email.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Could not reach the sign-in service. Check your connection.';
  }
  return (e && e.message) ? e.message : 'Sign-in failed.';
}

function rememberUser(u) {
  if (SS) {
    SS.store.set('ss_fb_user', u ? {
      id: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || ''
    } : null);
  }
}

export async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, provider);
    const user = result.user;
    await setDoc(doc(db, "users", user.uid), {
      name: user.displayName,
      email: user.email,
      photo: user.photoURL,
      lastLogin: serverTimestamp()
    }, { merge: true });
    return user;
  } catch (e) {
    throw new Error(friendlyError(e));
  }
}

export async function registerWithEmail(name, email, pw) {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pw);
    const displayName = (name || '').trim() || (email.split('@')[0] || '');
    if (displayName) await updateProfile(cred.user, { displayName: displayName });
    await setDoc(doc(db, "users", cred.user.uid), {
      name: displayName,
      email: cred.user.email,
      photo: cred.user.photoURL || null,
      lastLogin: serverTimestamp()
    }, { merge: true });
    return cred.user;
  } catch (e) {
    throw new Error(friendlyError(e));
  }
}

export async function loginWithEmail(email, pw) {
  try {
    const cred = await signInWithEmailAndPassword(auth, email, pw);
    await setDoc(doc(db, "users", cred.user.uid), {
      lastLogin: serverTimestamp()
    }, { merge: true });
    return cred.user;
  } catch (e) {
    throw new Error(friendlyError(e));
  }
}

export async function logout() {
  await signOut(auth);
  rememberUser(null);
}

export function watchUser(cb) { return onAuthStateChanged(auth, cb); }

export async function saveContact(contact) {
  const user = auth.currentUser;
  if (!user) throw new Error("Login first");
  return addDoc(collection(db, "users", user.uid, "contacts"), { ...contact, createdAt: serverTimestamp() });
}
export async function loadContacts() {
  const user = auth.currentUser;
  if (!user) return [];
  const snap = await getDocs(collection(db, "users", user.uid, "contacts"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function saveSOS(lat, lng) {
  const user = auth.currentUser;
  if (!user) throw new Error("Login first");
  const ref = await addDoc(collection(db, "users", user.uid, "sos"), { lat, lng, createdAt: serverTimestamp() });
  return ref.id;
}
export async function saveComplaint(complaint) {
  const user = auth.currentUser;
  if (!user) throw new Error("Login first");
  const ref = await addDoc(collection(db, "users", user.uid, "complaints"), { ...complaint, createdAt: serverTimestamp() });
  return ref.id;
}
export async function loadComplaints() {
  const user = auth.currentUser;
  if (!user) return [];
  const snap = await getDocs(collection(db, "users", user.uid, "complaints"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function cloudAlert(alert) {
  const user = auth.currentUser;
  if (!user) return null;
  const ref = await addDoc(collection(db, "users", user.uid, "sos"), { ...alert, createdAt: serverTimestamp() });
  return ref.id;
}

/* ---------- bridge for the site's classic scripts ---------- */
if (SS) {
  SS.fbUser = () => SS.store.get('ss_fb_user', null);

  // The signed-in state, kept current on every page that loads this
  // module - this is the login check the protected features rely on.
  onAuthStateChanged(auth, (u) => rememberUser(u));
}

window.SSFirebase = {
  loginWithGoogle,
  registerWithEmail,
  loginWithEmail,
  logout,
  watchUser,
  saveContact,
  loadContacts,
  saveComplaint,
  loadComplaints,
  saveSOS,
  cloudAlert,
  user: () => auth.currentUser
};
