// firebase.js
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  // Firebase config API key (safe to expose - it's a public identifier)
  apiKey: "AIzaSyDZOSWQ-hiIccwcqywwBoBXw7NOEr5CPHo",
  authDomain: "uship-4a210.firebaseapp.com",
  projectId: "uship-4a210",
  storageBucket: "uship-4a210.appspot.com",
  messagingSenderId: "820223089947",
  appId: "1:820223089947:web:5539f68c73d2d3b43007be",
  measurementId: "G-FSBSRP71T5"
};

let app;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

const db = getFirestore(app);
const auth = getAuth(app);

console.log('✅ Firebase initialized successfully');

export { db, auth };
