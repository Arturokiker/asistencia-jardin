// Configuración e inicialización singleton de Firebase Firestore
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  setDoc,
  getDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCFBrFwnOPVRzfJW-kSkOUfRyv55mw1LVU",
  authDomain: "asistencia-reuniones-final.firebaseapp.com",
  projectId: "asistencia-reuniones-final",
  storageBucket: "asistencia-reuniones-final.firebasestorage.app",
  messagingSenderId: "430000122597",
  appId: "1:430000122597:web:1ba68fae5124a5220a420c"
};

export const CONGREGATION_ID = "jardin-los-palmitos";

let dbInstance = null;

export function getOrInitDb() {
  if (dbInstance) return dbInstance;
  const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  try {
    dbInstance = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    });
  } catch (err) {
    dbInstance = getFirestore(app);
  }
  return dbInstance;
}

export { doc, setDoc, getDoc, onSnapshot };
