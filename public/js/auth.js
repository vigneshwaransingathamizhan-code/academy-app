import { auth } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";

export async function login(email, password) {
  return (await signInWithEmailAndPassword(auth, email, password)).user;
}

export async function logout() {
  await signOut(auth);
}

export function onUserChange(cb) {
  return onAuthStateChanged(auth, cb);
}

export function currentUid() {
  return auth.currentUser ? auth.currentUser.uid : null;
}
