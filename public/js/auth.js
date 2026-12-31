import { auth } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";

const persistenceReady = setPersistence(auth, browserLocalPersistence);

export async function login(email, password) {
  await persistenceReady;
  return (await signInWithEmailAndPassword(auth, email, password)).user;
}

export async function logout() {
  await signOut(auth);
}

export async function onUserChange(cb) {
  await persistenceReady;
  return onAuthStateChanged(auth, cb);
}

export function currentUid() {
  return auth.currentUser ? auth.currentUser.uid : null;
}
