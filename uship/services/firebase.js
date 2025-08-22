// For data operations
import { 
  collection, 
  addDoc, 
  getDocs, 
  getDoc,
  doc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  onSnapshot,
  setDoc
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// For AuthContext and auth service
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  getAuth
} from 'firebase/auth';

// Import the auth instance
import { auth, db } from '../config/firebase';

// Package operations
export const createPackage = async (packageData) => {
  try {
    const docRef = await addDoc(collection(db, 'packages'), {
      ...packageData,
      createdAt: new Date(),
      status: 'pending'
    });
    return docRef.id;
  } catch (error) {
    console.error('Error creating package:', error);
    throw error;
  }
};

export const getUserPackages = async (userId) => {
  try {
    // Remove orderBy to avoid composite index requirement
    const q = query(
      collection(db, 'packages'), 
      where('userId', '==', userId)
    );
    const querySnapshot = await getDocs(q);
    const packages = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // Sort by createdAt in memory (most recent first)
    packages.sort((a, b) => {
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateB - dateA;
    });
    
    return packages;
  } catch (error) {
    console.error('Error fetching packages:', error);
    throw error;
  }
};

export const updatePackageStatus = async (packageId, status) => {
  try {
    const packageRef = doc(db, 'packages', packageId);
    await updateDoc(packageRef, {
      status,
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error updating package:', error);
    throw error;
  }
};

// Delivery operations
export const createDelivery = async (deliveryData) => {
  try {
    const docRef = await addDoc(collection(db, 'deliveries'), {
      ...deliveryData,
      createdAt: new Date(),
      status: 'assigned'
    });
    return docRef.id;
  } catch (error) {
    console.error('Error creating delivery:', error);
    throw error;
  }
};

export const getUserDeliveries = async (userId) => {
  try {
    // Remove orderBy to avoid composite index requirement
    const q = query(
      collection(db, 'deliveries'), 
      where('driverId', '==', userId)
    );
    const querySnapshot = await getDocs(q);
    const deliveries = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // Sort by createdAt in memory (most recent first)
    deliveries.sort((a, b) => {
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateB - dateA;
    });
    
    return deliveries;
  } catch (error) {
    console.error('Error fetching deliveries:', error);
    throw error;
  }
};

export const updateDeliveryStatus = async (deliveryId, status, location = null) => {
  try {
    const deliveryRef = doc(db, 'deliveries', deliveryId);
    const updateData = {
      status,
      updatedAt: new Date()
    };
    
    if (location) {
      updateData.currentLocation = location;
    }
    
    await updateDoc(deliveryRef, updateData);
  } catch (error) {
    console.error('Error updating delivery:', error);
    throw error;
  }
};

// Message operations
export const sendMessage = async (messageData) => {
  try {
    const docRef = await addDoc(collection(db, 'messages'), {
      ...messageData,
      timestamp: new Date(),
      read: false
    });
    return docRef.id;
  } catch (error) {
    console.error('Error sending message:', error);
    throw error;
  }
};

export const getUserMessages = async (userId) => {
  try {
    // Remove orderBy to avoid composite index requirement
    const q = query(
      collection(db, 'messages'), 
      where('participants', 'array-contains', userId)
    );
    const querySnapshot = await getDocs(q);
    const messages = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // Sort by timestamp in memory (most recent first)
    messages.sort((a, b) => {
      const dateA = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp || 0);
      const dateB = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp || 0);
      return dateB - dateA;
    });
    
    return messages;
  } catch (error) {
    console.error('Error fetching messages:', error);
    throw error;
  }
};

// Real-time message listener
export const subscribeToMessages = (userId, callback) => {
  // Remove orderBy to avoid composite index requirement
  const q = query(
    collection(db, 'messages'),
    where('participants', 'array-contains', userId)
  );
  
  return onSnapshot(q, (querySnapshot) => {
    const messages = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // Sort by timestamp in memory (most recent first)
    messages.sort((a, b) => {
      const dateA = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp || 0);
      const dateB = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp || 0);
      return dateB - dateA;
    });
    
    callback(messages);
  });
};

// Customer profile operations
export const createCustomerProfile = async (customerData) => {
  try {
    // Create Firebase Auth user first
    const userCredential = await createUserWithEmailAndPassword(auth, customerData.email, customerData.password);
    const firebaseUser = userCredential.user;

    // Create customer profile in Firestore (without password - handled by Firebase Auth)
    const newCustomer = {
              fullName: customerData.fullName,
      email: customerData.email,
      phoneNumber: customerData.phoneNumber,
      firebaseUid: firebaseUser.uid, // Link to Firebase Auth
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Use the Firebase Auth UID as the document ID to maintain consistency
    const customerRef = doc(db, 'customers', firebaseUser.uid);
    await setDoc(customerRef, newCustomer);

    return {
      id: firebaseUser.uid,
      ...newCustomer
    };
  } catch (error) {
    console.error('Error creating customer profile:', error);
    // Re-throw with user-friendly message
    if (error.code === 'auth/email-already-in-use') {
      throw new Error('An account with this email already exists. Please login instead.');
    } else if (error.code === 'auth/weak-password') {
      throw new Error('Password is too weak. Please choose a stronger password.');
    } else if (error.code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    } else {
      throw error;
    }
  }
};

export const getCustomerProfile = async (customerId) => {
  try {
    const customerRef = doc(db, 'customers', customerId);
    const docSnap = await getDoc(customerRef);
    
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() };
    } else {
      return null; // Profile doesn't exist
    }
  } catch (error) {
    console.error('Error fetching customer profile:', error);
    throw error;
  }
};

export const updateCustomerProfile = async (customerId, updateData) => {
  try {
    console.log('Updating customer profile:', customerId, updateData);
    const customerRef = doc(db, 'customers', customerId);
    await updateDoc(customerRef, {
      ...updateData,
      updatedAt: new Date()
    });
    console.log('Customer profile updated successfully');
  } catch (error) {
    console.error('Error updating customer profile:', error);
    throw error;
  }
};

// File upload operations
export const uploadImage = async (uri, path) => {
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    
    const imageRef = ref(storage, path);
    await uploadBytes(imageRef, blob);
    
    const downloadURL = await getDownloadURL(imageRef);
    return downloadURL;
  } catch (error) {
    console.error('Error uploading image:', error);
    throw error;
  }
};

// Simple login function that just handles Firebase Auth
export const loginWithFirebase = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return userCredential.user;
  } catch (error) {
    console.error('Error logging in:', error);
    // Re-throw with user-friendly message
    if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
      throw new Error('Invalid email or password. Please try again.');
    } else if (error.code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    } else if (error.code === 'auth/too-many-requests') {
      throw new Error('Too many failed attempts. Please try again later.');
    } else {
      throw error;
    }
  }
};

// Legacy functions for backward compatibility (can be removed later)
export const login = loginWithFirebase;

export const logout = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Error logging out:', error);
    throw error;
  }
};

export const getCurrentUser = () => {
  return auth?.currentUser || null;
};

export const getCurrentCustomerProfile = async () => {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      return null;
    }

    return await getCustomerProfile(currentUser.uid);
  } catch (error) {
    console.error('Error getting current customer profile:', error);
    throw error;
  }
};

export const onFirebaseAuthStateChanged = (callback) => {
  return onAuthStateChanged(auth, callback);
}; 