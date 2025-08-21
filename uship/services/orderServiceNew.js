import * as FunctionsService from './functionsService';
import * as LegacyOrderService from './orderService';

// Flag to determine whether to use Firebase Functions or legacy service
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializeOrderService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
    console.log(`📋 Order service initialized: ${useFunctions ? 'Using Firebase Functions' : 'Using legacy service'}`);
  } catch (error) {
    console.warn('Functions connection test failed, using legacy service:', error);
    useFunctions = false;
  }
};

// Note: Initialization moved to lazy - called on first function use

// ===== ORDER FUNCTIONS WITH FALLBACK =====

export const getAllOrders = async () => {
  await initializeOrderService();
  
  if (useFunctions) {
    try {
      console.log('📋 Getting all orders via Firebase Functions...');
      const result = await FunctionsService.getAllOrders();
      return result.orders;
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy order service:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('📋 Getting all orders via legacy service...');
  return await LegacyOrderService.getAllOrders();
};

export const getUserOrders = async (userId) => {
  await initializeOrderService();
  
  if (useFunctions) {
    try {
      console.log('📋 Getting user orders via Firebase Functions...');
      const result = await FunctionsService.getUserOrders();
      return result.orders;
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy order service:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('📋 Getting user orders via legacy service...');
  return await LegacyOrderService.getUserOrders(userId);
};

export const createOrder = async (orderData) => {
  await initializeOrderService();
  
  if (useFunctions) {
    try {
      console.log('📋 Creating order via Firebase Functions...');
      const result = await FunctionsService.createOrder(orderData);
      return {
        orderId: result.orderId,
        verificationCode: result.verificationCode
      };
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy order service:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('📋 Creating order via legacy service...');
  return await LegacyOrderService.createOrder(orderData);
};

export const updateOrderStatus = async (orderId, status, updates = {}) => {
  if (useFunctions) {
    try {
      console.log('📋 Updating order status via Firebase Functions...');
      return await FunctionsService.updateOrderStatus(orderId, status, updates);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy order service:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('📋 Updating order status via legacy service...');
  return await LegacyOrderService.updateOrderStatus(orderId, status, updates);
};

export const assignDriverToOrder = async (orderId, driverInfo) => {
  if (useFunctions) {
    try {
      console.log('📋 Assigning driver via Firebase Functions...');
      return await FunctionsService.assignDriverToOrder(orderId, driverInfo);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy order service:', error);
      useFunctions = false;
    }
  }
  
  // For legacy service, we'd need to implement this function or use direct Firestore calls
  console.log('📋 Assigning driver via legacy service...');
  throw new Error('Driver assignment not implemented in legacy service. Please use Firebase Functions.');
};

export const cancelOrder = async (orderId) => {
  if (useFunctions) {
    try {
      console.log('📋 Cancelling order via Firebase Functions...');
      return await FunctionsService.cancelOrder(orderId);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy order service:', error);
      useFunctions = false;
    }
  }
  
  // For legacy service, we'd need to implement this function or use direct Firestore calls
  console.log('📋 Cancelling order via legacy service...');
  throw new Error('Order cancellation not implemented in legacy service. Please use Firebase Functions.');
};

// Utility functions
export const getFunctionsStatus = () => useFunctions;
export const setFunctionsMode = (enabled) => { useFunctions = enabled; };

// Re-export any other functions from the legacy service that don't have Functions equivalents
export * from './orderService';
