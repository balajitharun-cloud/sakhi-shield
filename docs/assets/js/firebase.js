/* ============================================================
   Sakhi Shield - Firebase auth & Firestore (firebase.js)

   Google sign-in and a Firestore store for the signed-in user's
   info: users/{uid} (name, email, photo, lastLogin), plus their
   contacts and SOS history under users/{uid}/....

   This file is an ES module loaded from the login page; everything
   is also bridged onto window.SSFirebase so the site's classic
   scripts can use it. Firebase itself comes from the gstatic CDN,
   so with no connection this file simply never defines the bridge
   and the rest of the site keeps working.
   ============================================================ */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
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

function friendlyError(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This site address is not allowed for sign-in yet. Add it under Firebase console > Authentication > Settings > Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google sign-in is not enabled on the Firebase project yet.';
  }
  if (code === 'auth/popup-blocked') {
    return 'The browser blocked the sign-in window. Allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Could not reach Google sign-in. Check your connection.';
  }
  return (e && e.message) ? e.message : 'Google sign-in failed.';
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
export async function logout() { await signOut(auth); }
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
  return addDoc(collection(db, "users", user.uid, "sos"), { lat, lng, createdAt: serverTimestamp() });
}

/* ---------- bridge for the site's classic scripts ---------- */
const SS = window.SS;
if (SS) {
  SS.fbUser = () => SS.store.get('ss_fb_user', null);
}
window.SSFirebase = {
  loginWithGoogle,
  logout,
  watchUser,
  saveContact,
  loadContacts,
  saveSOS,
  user: () => auth.currentUser
};
