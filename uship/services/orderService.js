import * as FunctionsService from './functionsService';
import * as FirestoreOrderService from './firestoreOrderService';

// Whether to call Cloud Functions or fall back to direct Firestore access
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializeOrderService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
  } catch (error) {
    console.warn('Functions connection test failed, using Firestore fallback:', error);
    useFunctions = false;
  }
};

// ===== ORDER FUNCTIONS WITH FALLBACK =====

export const getUserOrders = async (userId) => {
  await initializeOrderService();
  
  if (useFunctions) {
    try {
      const result = await FunctionsService.getUserOrders();
      return result.orders;
    } catch (error) {
      console.warn('Functions call failed, falling back to Firestore:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  return await FirestoreOrderService.getUserOrders(userId);
};

export const createOrder = async (orderData) => {
  await initializeOrderService();
  
  if (useFunctions) {
    try {
      const result = await FunctionsService.createOrder(orderData);
      return {
        orderId: result.orderId,
        verificationCode: result.verificationCode
      };
    } catch (error) {
      console.warn('Functions call failed, falling back to Firestore:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  return await FirestoreOrderService.createOrder(orderData);
};

export const cancelOrder = async (orderId) => {
  if (useFunctions) {
    try {
      return await FunctionsService.cancelOrder(orderId);
    } catch (error) {
      console.warn('Functions call failed, falling back to Firestore:', error);
      useFunctions = false;
    }
  }
  
  // For legacy service, we'd need to implement this function or use direct Firestore calls
  throw new Error('Order cancellation not implemented in legacy service. Please use Firebase Functions.');
};
