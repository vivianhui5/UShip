// firebase.js
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

// Initialize Auth with React Native persistence
let auth;
try {
  // Initialize with AsyncStorage persistence for React Native
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
  console.log('✅ Firebase Auth initialized with persistence');
} catch (error) {
  // If initializeAuth fails (e.g., already initialized), get existing instance
  console.log('⚠️ Using existing auth instance:', error.message);
  auth = getAuth(app);
}

console.log('✅ Firebase initialized successfully');

export { db, auth };
