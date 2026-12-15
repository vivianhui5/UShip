import { db } from '../config/firebase';
import {
  collection,
  getDocs,
  addDoc,
  query,
  where
} from 'firebase/firestore';

// Direct Firestore fallback used by orderServiceNew when Cloud Functions are unavailable.

/**
 * Get orders for a specific user
 * @param {string} userId - User ID
 * @returns {Promise<Array>} Array of user's orders
 */
export const getUserOrders = async (userId) => {
  try {
    const ordersRef = collection(db, 'orders');
    const q = query(
      ordersRef, 
      where('userId', '==', userId)
    );
    const querySnapshot = await getDocs(q);
    
    const orders = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      orders.push({
        id: doc.id,
        ...data,
      });
    });
    
    // Sort by createdAt after fetching
    orders.sort((a, b) => {
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateB - dateA;
    });
    
    return orders;
  } catch (error) {
    console.error('Error getting user orders:', error);
    throw error;
  }
};

// Generate a 10-digit verification code
const generateVerificationCode = () => {
  return Math.floor(1000000000 + Math.random() * 9000000000).toString();
};

/**
 * Create a new order
 * @param {Object} orderData - Order data
 * @returns {Promise<Object>} Object with orderId and verificationCode
 */
export const createOrder = async (orderData) => {
  try {
    // Generate verification code
    const verificationCode = generateVerificationCode();
    
    const ordersRef = collection(db, 'orders');
    const docRef = await addDoc(ordersRef, {
      ...orderData,
      verificationCode: verificationCode,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    return {
      orderId: docRef.id,
      verificationCode: verificationCode
    };
  } catch (error) {
    console.error('Error creating order:', error);
    throw error;
  }
};
