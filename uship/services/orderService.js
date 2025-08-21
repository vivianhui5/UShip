import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  query, 
  where,
  orderBy,
  getDoc
} from 'firebase/firestore';
import { transferToDriver } from './paymentService';
import { chargeCustomerForOrder } from './paymentServiceNew';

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
    console.log('🔍 Getting orders for user: [REDACTED]');
    const ordersRef = collection(db, 'orders');
    const q = query(
      ordersRef, 
      where('userId', '==', userId)
    );
    console.log('🔍 Executing Firestore query...');
    const querySnapshot = await getDocs(q);
    console.log('🔍 Query returned', querySnapshot.size, 'documents');
    
    const orders = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      console.log('📦 Found order:', {
        id: doc.id,
        status: data.status,
        accepted: data.accepted,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : data.createdAt
      });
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
    
    console.log('✅ Returning', orders.length, 'sorted orders');
    return orders;
  } catch (error) {
    console.error('❌ Error getting user orders:', error);
    throw error;
  }
};

/**
 * Get orders for a specific customer
 * @param {string} customerId - Customer ID
 * @returns {Promise<Array>} Array of customer's orders
 */
export const getOrdersByCustomer = async (customerId) => {
  try {
    console.log('🔍 Getting orders for customer:', customerId);
    const ordersRef = collection(db, 'orders');
    // Remove orderBy to avoid composite index requirement
    const q = query(
      ordersRef, 
      where('customerId', '==', customerId)
    );
    console.log('🔍 Executing Firestore query...');
    const querySnapshot = await getDocs(q);
    console.log('🔍 Query returned', querySnapshot.size, 'documents');
    
    const orders = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      console.log('📦 Found order:', {
        id: doc.id,
        status: data.status,
        customerId: data.customerId,
        pickupCoords: data.pickupCoords,
        destinationCoords: data.destinationCoords,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : data.createdAt
      });
      orders.push({
        id: doc.id,
        ...data,
      });
    });
    
    // Sort by createdAt in memory (most recent first)
    orders.sort((a, b) => {
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateB - dateA;
    });
    
    console.log('✅ Returning', orders.length, 'orders for customer, sorted by creation date');
    return orders;
  } catch (error) {
    console.error('Error getting customer orders:', error);
    throw error;
  }
};

/**
 * Cancel an order
 * @param {string} orderId - Order ID to cancel
 * @returns {Promise<void>}
 */
export const cancelOrder = async (orderId) => {
  try {
    console.log('🚫 Canceling order:', orderId);
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      status: 'cancelled',
      cancelledAt: new Date(),
    });
    console.log('✅ Order cancelled successfully');
  } catch (error) {
    console.error('Error cancelling order:', error);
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
    // First, get the order details to access pricing information
    const orderRef = doc(db, 'orders', orderId);
    const orderSnapshot = await getDoc(orderRef);
    
    if (!orderSnapshot.exists()) {
      throw new Error('Order not found');
    }
    
    const orderData = orderSnapshot.data();
    
    // Update order status first
    await updateDoc(orderRef, {
      status: 'fulfilled',
      fulfilledBy: driverId,
      fulfilledAt: new Date(),
      updatedAt: new Date()
    });
    
    // Step 1: Charge the customer's payment method
    let customerPayment = null;
    if (orderData.paymentMethodId && orderData.customerId && orderData.bidPrice > 0) {
      try {
        console.log('💳 Charging customer for completed delivery...');
        customerPayment = await chargeCustomerForOrder(
          orderData.customerId,
          orderData.paymentMethodId,
          orderData.bidPrice,
          orderId
        );
        
        // Update order with payment information
        await updateDoc(orderRef, {
          customerPayment: {
            paymentIntentId: customerPayment.id,
            amount: orderData.bidPrice,
            status: 'succeeded',
            chargedAt: new Date()
          },
          updatedAt: new Date()
        });
        
        console.log('✅ Customer charged successfully:', customerPayment.id);
      } catch (paymentError) {
        console.error('❌ Failed to charge customer:', paymentError);
        
        // Update order with payment failure
        await updateDoc(orderRef, {
          customerPayment: {
            error: paymentError.message,
            amount: orderData.bidPrice,
            status: 'failed',
            attemptedAt: new Date()
          },
          updatedAt: new Date()
        });
        
        // Don't proceed with driver payment if customer charge failed
        throw new Error(`Customer payment failed: ${paymentError.message}`);
      }
    }
    
    // Step 2: Transfer payment to driver if customer was charged successfully
    if (orderData.bidPrice && orderData.bidPrice > 0 && customerPayment) {
      try {
        console.log(`Transferring $${orderData.bidPrice} to driver ${driverId} for order ${orderId}`);
        
        const transfer = await transferToDriver(
          driverId,
          orderData.bidPrice,
          orderId,
          {
            customerUserId: orderData.userId,
            orderType: 'delivery',
            pickupAddress: orderData.pickupAddress,
            destinationAddress: orderData.destinationAddress,
            completedAt: new Date().toISOString()
          }
        );
        
        // Update order with transfer information
        await updateDoc(orderRef, {
          paymentTransfer: {
            transferId: transfer.id,
            amount: orderData.bidPrice,
            transferredAt: new Date(),
            status: 'completed'
          },
          updatedAt: new Date()
        });
        
        console.log(`Payment transfer completed: ${transfer.id}`);
        
      } catch (paymentError) {
        console.error('Payment transfer failed:', paymentError);
        
        // Update order with payment failure information
        await updateDoc(orderRef, {
          paymentTransfer: {
            error: paymentError.message,
            amount: orderData.bidPrice,
            attemptedAt: new Date(),
            status: 'failed'
          },
          updatedAt: new Date()
        });
        
        // Don't throw the error - order is still fulfilled even if payment fails
        // The payment can be retried later
        console.warn('Order marked as fulfilled but payment transfer failed. Manual intervention may be required.');
      }
    } else {
      console.log('No bid price found for order, skipping payment transfer');
    }
    
  } catch (error) {
    console.error('Error marking order as fulfilled:', error);
    throw error;
  }
};

/**
 * Retry payment transfer for a fulfilled order
 * @param {string} orderId - Order ID
 * @returns {Promise<void>}
 */
export const retryPaymentTransfer = async (orderId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnapshot = await getDoc(orderRef);
    
    if (!orderSnapshot.exists()) {
      throw new Error('Order not found');
    }
    
    const orderData = orderSnapshot.data();
    
    // Check if order is fulfilled and has payment transfer info
    if (orderData.status !== 'fulfilled') {
      throw new Error('Order is not fulfilled');
    }
    
    if (!orderData.paymentTransfer || orderData.paymentTransfer.status !== 'failed') {
      throw new Error('No failed payment transfer to retry');
    }
    
    if (!orderData.bidPrice || orderData.bidPrice <= 0) {
      throw new Error('No valid amount to transfer');
    }
    
    if (!orderData.fulfilledBy) {
      throw new Error('No driver information found');
    }
    
    console.log(`Retrying payment transfer for order ${orderId}`);
    
    const transfer = await transferToDriver(
      orderData.fulfilledBy,
      orderData.bidPrice,
      orderId,
      {
        customerUserId: orderData.userId,
        orderType: 'delivery',
        pickupAddress: orderData.pickupAddress,
        destinationAddress: orderData.destinationAddress,
        completedAt: orderData.fulfilledAt?.toISOString() || new Date().toISOString(),
        retryAttempt: true
      }
    );
    
    // Update order with successful transfer information
    await updateDoc(orderRef, {
      paymentTransfer: {
        transferId: transfer.id,
        amount: orderData.bidPrice,
        transferredAt: new Date(),
        status: 'completed',
        previousFailure: orderData.paymentTransfer,
        retried: true
      },
      updatedAt: new Date()
    });
    
    console.log(`Payment transfer retry successful: ${transfer.id}`);
    return transfer;
    
  } catch (error) {
    console.error('Error retrying payment transfer:', error);
    
    // Update order with retry failure information
    try {
      const orderRef = doc(db, 'orders', orderId);
      const currentDoc = await getDoc(orderRef);
      if (currentDoc.exists()) {
        await updateDoc(orderRef, {
          'paymentTransfer.retryError': error.message,
          'paymentTransfer.retryAttemptedAt': new Date(),
          updatedAt: new Date()
        });
      }
    } catch (updateError) {
      console.error('Error updating retry failure:', updateError);
    }
    
    throw error;
  }
};

/**
 * Get payment transfer status for an order
 * @param {string} orderId - Order ID
 * @returns {Promise<Object|null>} Payment transfer information or null if no transfer
 */
export const getOrderPaymentStatus = async (orderId) => {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnapshot = await getDoc(orderRef);
    
    if (!orderSnapshot.exists()) {
      throw new Error('Order not found');
    }
    
    const orderData = orderSnapshot.data();
    
    return {
      orderId: orderId,
      bidPrice: orderData.bidPrice || 0,
      status: orderData.status,
      paymentTransfer: orderData.paymentTransfer || null,
      fulfilledAt: orderData.fulfilledAt,
      fulfilledBy: orderData.fulfilledBy
    };
    
  } catch (error) {
    console.error('Error getting payment status:', error);
    throw error;
  }
}; 