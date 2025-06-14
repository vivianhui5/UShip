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

// Customer profile operations
export const createCustomerProfile = async (customerData) => {
  try {
    const { db } = await import('../config/firebase');
    const { collection, query, where, getDocs, addDoc } = await import('firebase/firestore');

    // Check if customer already exists
    const customersRef = collection(db, 'customers');
    const q = query(customersRef, where('email', '==', customerData.email));
    const querySnapshot = await getDocs(q);

    if (!querySnapshot.empty) {
      throw new Error('Customer already exists. Please login instead.');
    }

    // Create new customer
    const newCustomer = {
      ...customerData,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const docRef = await addDoc(customersRef, newCustomer);
    return {
      id: docRef.id,
      ...newCustomer
    };
  } catch (error) {
    console.error('Error creating customer profile:', error);
    throw error;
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

export const login = async (email, password) => {
  try {
    const { db } = await import('../config/firebase');
    const { collection, query, where, getDocs } = await import('firebase/firestore');

    const customersRef = collection(db, 'customers');
    const q = query(customersRef, where('email', '==', email));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      throw new Error('Customer not found');
    }

    const customerDoc = querySnapshot.docs[0];
    const customerData = customerDoc.data();

    if (customerData.password !== password) {
      throw new Error('Invalid password');
    }

    return {
      id: customerDoc.id,
      ...customerData
    };
  } catch (error) {
    console.error('Error logging in:', error);
    throw error;
  }
}; 