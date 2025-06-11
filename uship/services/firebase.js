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
import { db, storage } from '../config/firebase';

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
    const q = query(
      collection(db, 'packages'), 
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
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
    const q = query(
      collection(db, 'deliveries'), 
      where('driverId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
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
    const q = query(
      collection(db, 'messages'), 
      where('participants', 'array-contains', userId),
      orderBy('timestamp', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error fetching messages:', error);
    throw error;
  }
};

// Real-time message listener
export const subscribeToMessages = (userId, callback) => {
  const q = query(
    collection(db, 'messages'),
    where('participants', 'array-contains', userId),
    orderBy('timestamp', 'desc')
  );
  
  return onSnapshot(q, (querySnapshot) => {
    const messages = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(messages);
  });
};

// User profile operations
export const createUserProfile = async (userId, profileData) => {
  try {
    const userRef = doc(db, 'users', userId);
    await setDoc(userRef, {
      ...profileData,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error creating user profile:', error);
    throw error;
  }
};

export const updateUserProfile = async (userId, profileData) => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      ...profileData,
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error updating user profile:', error);
    throw error;
  }
};

export const getUserProfile = async (userId) => {
  try {
    const userRef = doc(db, 'users', userId);
    const docSnap = await getDoc(userRef);
    
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() };
    } else {
      return null; // Profile doesn't exist
    }
  } catch (error) {
    console.error('Error fetching user profile:', error);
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