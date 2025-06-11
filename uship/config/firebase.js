// firebase.js
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyDZOSWQ-hiIccwcqywwBoBXw7NOEr5CPHo",
  authDomain: "uship-4a210.firebaseapp.com",
  projectId: "uship-4a210",
  storageBucket: "uship-4a210.appspot.com",
  messagingSenderId: "820223089947",
  appId: "1:820223089947:web:5539f68c73d2d3b43007be",
  measurementId: "G-FSBSRP71T5"
};

console.log('Starting Firebase initialization...');

// Initialize Firebase app
let app;
try {
  if (getApps().length === 0) {
    console.log('Initializing new Firebase app...');
    app = initializeApp(firebaseConfig);
    console.log('Firebase app initialized successfully');
  } else {
    console.log('Using existing Firebase app...');
    app = getApp();
  }
} catch (error) {
  console.error('Firebase app initialization error:', error);
  throw error;
}

// Initialize services
let db, storage;

try {
  console.log('Initializing Firestore...');
  db = getFirestore(app);
  console.log('Firestore initialized:', !!db);
} catch (error) {
  console.error('Firestore initialization error:', error);
}

try {
  console.log('Initializing Firebase Storage...');
  storage = getStorage(app);
  console.log('Firebase Storage initialized:', !!storage);
} catch (error) {
  console.error('Firebase Storage initialization error:', error);
}

console.log('Firebase initialization complete');

export { db, storage, app };
