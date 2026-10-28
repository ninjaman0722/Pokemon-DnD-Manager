import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

let app;
let db: any;
let auth: any;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
  // Dev only: a browser with localStorage 'pda:firestore-emulator' = 'host:port' reads and writes the local Firestore
  // emulator, which runs the repo's firestore.rules (sign-in stays live). Lets QA exercise rules that aren't deployed.
  const emulator = import.meta.env.DEV && typeof localStorage !== 'undefined' ? localStorage.getItem('pda:firestore-emulator') : null;
  if (emulator) {
    const [host, port] = emulator.split(':');
    connectFirestoreEmulator(db, host, Number(port));
  }
} catch (error) {
  console.warn("Firebase initialization failed (likely dummy keys). Mocking db and auth.", error);
  // Provide a minimal mock of db and auth if needed to prevent immediate crashes
  db = {};
  auth = {
    currentUser: null,
    onAuthStateChanged: (callback: any) => {
      callback(null);
      return () => {};
    }
  };
}

export { db, auth };
