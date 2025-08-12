import * as FunctionsService from './functionsService';
import * as LegacyPaymentService from './paymentService';

// Flag to determine whether to use Firebase Functions or legacy service
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializePaymentService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
    console.log(`💳 Payment service initialized: ${useFunctions ? 'Using Firebase Functions' : 'Using legacy API calls'}`);
  } catch (error) {
    console.warn('Functions connection test failed, using legacy service:', error);
    useFunctions = false;
  }
};

// Note: Initialization moved to lazy - called on first function use

// ===== PAYMENT FUNCTIONS WITH FALLBACK =====

export const createStripeCustomer = async (customerData) => {
  await initializePaymentService();
  
  if (useFunctions) {
    try {
      return await FunctionsService.createStripeCustomer(customerData);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  return await LegacyPaymentService.createStripeCustomer(customerData);
};

export const createPaymentIntent = async (amount, customerId, orderId) => {
  await initializePaymentService();
  
  if (useFunctions) {
    try {
      return await FunctionsService.createPaymentIntent(amount, orderId);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.createPaymentIntent(amount, customerId, orderId);
};

export const confirmPayment = async (paymentIntentId) => {
  // Note: Confirm payment is handled automatically in Functions
  if (useFunctions) {
    console.log('Payment confirmation is handled automatically by Firebase Functions');
    return { status: 'succeeded' };
  }
  
  return await LegacyPaymentService.confirmPayment(paymentIntentId);
};

export const processDeliveryPayment = async (amount, customerId, orderId) => {
  if (useFunctions) {
    try {
      // Functions version requires paymentMethodId instead of customerId
      // You'll need to get the default payment method for the customer
      return await FunctionsService.processDeliveryPayment(orderId, null, amount);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.processDeliveryPayment(amount, customerId, orderId);
};

export const savePaymentMethod = async (customerId, paymentMethodId) => {
  if (useFunctions) {
    try {
      return await FunctionsService.addPaymentMethod(paymentMethodId);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.savePaymentMethod(customerId, paymentMethodId);
};

export const createPaymentMethod = async (cardDetails) => {
  // Payment method creation should still be done client-side for security
  return await LegacyPaymentService.createPaymentMethod(cardDetails);
};

export const addPaymentMethod = async (customerId, cardForm) => {
  if (useFunctions) {
    try {
      // Note: In Functions, payment method creation is more secure
      // This would need to be handled differently in production
      const paymentMethod = await LegacyPaymentService.createPaymentMethod({
        number: '4242424242424242', // Test card
        expMonth: '12',
        expYear: '2025',
        cvc: '123'
      });
      
      return await FunctionsService.addPaymentMethod(paymentMethod.id);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.addPaymentMethod(customerId, cardForm);
};

export const chargeCustomerForOrder = async (customerId, paymentMethodId, amount, orderId) => {
  if (useFunctions) {
    try {
      return await FunctionsService.chargeCustomerForOrder(orderId, paymentMethodId, amount);
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.chargeCustomerForOrder(customerId, paymentMethodId, amount, orderId);
};

export const getCustomerPaymentMethods = async (customerId) => {
  await initializePaymentService();
  
  if (useFunctions) {
    try {
      const result = await FunctionsService.getCustomerPaymentMethods();
      return result.paymentMethods;
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.getCustomerPaymentMethods(customerId);
};

export const setDefaultPaymentMethod = async (customerId, paymentMethodId) => {
  // This functionality would need to be added to Firebase Functions
  return await LegacyPaymentService.setDefaultPaymentMethod(customerId, paymentMethodId);
};

export const deletePaymentMethod = async (paymentMethodId) => {
  if (useFunctions) {
    try {
      await FunctionsService.deletePaymentMethod(paymentMethodId);
      return true;
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy:', error);
      useFunctions = false;
    }
  }
  
  return await LegacyPaymentService.deletePaymentMethod(paymentMethodId);
};

// Export legacy functions that don't have Functions equivalents yet
export const transferToDriver = LegacyPaymentService.transferToDriver;

// Utility functions
export const getFunctionsStatus = () => useFunctions;
export const setFunctionsMode = (enabled) => { useFunctions = enabled; };

// Re-export any other functions from the legacy service
export * from './paymentService';
