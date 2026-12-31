import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";

export const firebaseConfig = {
  apiKey: "AIzaSyAqOoNZyBpyLP9IMuCXLEWuEHqCLwieclc",
  authDomain: "singathamizhansilambamacademy1.firebaseapp.com",
  databaseURL: "https://singathamizhansilambamacademy1-default-rtdb.firebaseio.com",
  projectId: "singathamizhansilambamacademy1",
  storageBucket: "singathamizhansilambamacademy1.firebasestorage.app",
  messagingSenderId: "426933396433",
  appId: "1:426933396433:web:4e13811088ecfce55ff6f0",
  measurementId: "G-1DGDEZTHVR"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);
