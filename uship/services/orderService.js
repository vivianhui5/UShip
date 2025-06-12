import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  query, 
  where,
  orderBy 
} from 'firebase/firestore';

/**
 * Get all orders
 * @returns {Promise<Array>} Array of orders
 */
export const getAllOrders = async () => {
  try {
    const ordersRef = collection(db, 'orders');
    const querySnapshot = await getDocs(ordersRef);
    const orders = [];
    
    querySnapshot.forEach((doc) => {
      orders.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    
    return orders;
  } catch (error) {
    console.error('Error getting orders:', error);
    throw error;
  }
};

/**
 * Get orders for a specific user
 * @param {string} userId - User ID
 * @returns {Promise<Array>} Array of user's orders
 */
export const getUserOrders = async (userId) => {
  try {
    const ordersRef = collection(db, 'orders');
    const q = query(ordersRef, where('userId', '==', userId));
    const querySnapshot = await getDocs(q);
    const orders = [];
    
    querySnapshot.forEach((doc) => {
      orders.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    
    return orders;
  } catch (error) {
    console.error('Error getting user orders:', error);
    throw error;
  }
};

/**
 * Get orders between two users (for conversation)
 * @param {string} userId1 - First user ID
 * @param {string} userId2 - Second user ID
 * @returns {Promise<Array>} Array of orders between users
 */
export const getOrdersBetweenUsers = async (userId1, userId2) => {
  try {
    const orders = await getAllOrders();
    
    const filteredOrders = orders.filter(order => {
      const isMyOrderAcceptedByOther = order.userId === userId1 && 
                                      order.acceptedBy && 
                                      order.acceptedBy.driverId === userId2;
      
      const isOtherOrderAcceptedByMe = order.userId === userId2 && 
                                      order.acceptedBy && 
                                      order.acceptedBy.driverId === userId1;
      
      return isMyOrderAcceptedByOther || isOtherOrderAcceptedByMe;
    });

    // Sort by deadline then by creation date
    filteredOrders.sort((a, b) => {
      if (a.deadline && !b.deadline) return -1;
      if (!a.deadline && b.deadline) return 1;
      
      if (a.deadline && b.deadline) {
        const deadlineA = new Date(a.deadline);
        const deadlineB = new Date(b.deadline);
        return deadlineA - deadlineB;
      }
      
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateB - dateA;
    });

    return filteredOrders;
  } catch (error) {
    console.error('Error getting orders between users:', error);
    throw error;
  }
};

/**
 * Create a new order
 * @param {Object} orderData - Order data
 * @returns {Promise<string>} Order ID
 */
export const createOrder = async (orderData) => {
  try {
    const ordersRef = collection(db, 'orders');
    const docRef = await addDoc(ordersRef, {
      ...orderData,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    return docRef.id;
  } catch (error) {
    console.error('Error creating order:', error);
    throw error;
  }
};

/**
 * Update an order
 * @param {string} orderId - Order ID
 * @param {Object} updateData - Data to update
 * @returns {Promise<void>}
 */
export const updateOrder = async (orderId, updateData) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      ...updateData,
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error updating order:', error);
    throw error;
  }
};

/**
 * Update multiple orders with pickup time
 * @param {Array<string>} orderIds - Array of order IDs
 * @param {Date} pickupTime - Pickup time
 * @param {string} userId - User ID setting the pickup time
 * @returns {Promise<void>}
 */
export const updateOrdersPickupTime = async (orderIds, pickupTime, userId) => {
  try {
    const updatePromises = orderIds.map(orderId => {
      const orderRef = doc(db, 'orders', orderId);
      return updateDoc(orderRef, {
        actualPickupTime: pickupTime.toISOString(),
        pickupTimeSetBy: userId,
        pickupTimeSetAt: new Date(),
        updatedAt: new Date()
      });
    });

    await Promise.all(updatePromises);
  } catch (error) {
    console.error('Error updating orders pickup time:', error);
    throw error;
  }
};

/**
 * Accept an order (driver accepting)
 * @param {string} orderId - Order ID
 * @param {Object} driverInfo - Driver information
 * @returns {Promise<void>}
 */
export const acceptOrder = async (orderId, driverInfo) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      accepted: 'yes',
      acceptedBy: driverInfo,
      acceptedAt: new Date(),
      status: 'accepted',
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error accepting order:', error);
    throw error;
  }
};

/**
 * Reset order to unfulfilled state (after rejection)
 * @param {string} orderId - Order ID
 * @returns {Promise<void>}
 */
export const resetOrderToUnfulfilled = async (orderId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      accepted: '', // Clear accepted status
      acceptedBy: null, // Clear driver info
      acceptedAt: null, // Clear acceptance time
      status: 'pending', // Back to pending
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error resetting order:', error);
    throw error;
  }
};

/**
 * Mark order as fulfilled (driver completing delivery)
 * @param {string} orderId - Order ID
 * @param {string} driverId - Driver ID marking as fulfilled
 * @returns {Promise<void>}
 */
export const markOrderAsFulfilled = async (orderId, driverId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      status: 'fulfilled',
      fulfilledBy: driverId,
      fulfilledAt: new Date(),
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error marking order as fulfilled:', error);
    throw error;
  }
}; 