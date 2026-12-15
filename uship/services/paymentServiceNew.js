import * as FunctionsService from './functionsService';

// Flag to determine whether to use Firebase Functions or legacy service
// Always prefer Cloud Functions for production
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializePaymentService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    if (!functionsAvailable) {
      throw new Error('Cloud Functions are not accessible');
    }
    useFunctions = true;
  } catch (error) {
    console.error('Cloud Functions connection failed:', error);
    throw new Error('Cloud Functions are required but not accessible. Please ensure they are deployed and the app has proper network access.');
  }
};

// Note: Initialization moved to lazy - called on first function use

// ===== PAYMENT FUNCTIONS (via Cloud Functions) =====

export const createStripeCustomer = async (customerData) => {
  await initializePaymentService();
  
  if (!useFunctions) {
    throw new Error('Cloud Functions are required for Stripe operations. Please ensure they are deployed and accessible.');
  }
  
  try {
    return await FunctionsService.createStripeCustomer(customerData);
  } catch (error) {
    console.error('Cloud Function createStripeCustomer failed:', error);
    throw new Error(`Failed to create Stripe customer: ${error.message}`);
  }
};

export const addPaymentMethod = async (customerId, cardForm) => {
  if (!useFunctions) {
    throw new Error('Cloud Functions are required for payment operations. Please ensure they are deployed and accessible.');
  }
  
  try {
    // Step 1: Get SetupIntent from Cloud Function
    const setupIntentResult = await FunctionsService.createSetupIntent();
    
    if (!setupIntentResult.clientSecret) {
      throw new Error('Failed to get SetupIntent from server');
    }
    
    // Step 2: Complete the SetupIntent with card details
    const { confirmSetupIntent } = await import('@stripe/stripe-react-native');
    
    const { setupIntent, error } = await confirmSetupIntent(
      setupIntentResult.clientSecret,
      {
        paymentMethodType: 'Card',
        paymentMethodData: {
          billingDetails: {
            name: 'Test User', // You can get this from user profile
          },
        },
      }
    );
    
    if (error) {
      throw new Error(`SetupIntent confirmation failed: ${error.message}`);
    }
    
    if (setupIntent.status !== 'Succeeded') {
      throw new Error(`SetupIntent not completed: ${setupIntent.status}`);
    }
    
    return { success: true, setupIntent };
    
  } catch (error) {
    console.error('Payment method creation failed:', error);
    throw new Error(`Failed to add payment method: ${error.message}`);
  }
};

export const getCustomerPaymentMethods = async (customerId) => {
  await initializePaymentService();
  
  if (!useFunctions) {
    throw new Error('Cloud Functions are required for payment operations. Please ensure they are deployed and accessible.');
  }
  
  try {
    const result = await FunctionsService.getCustomerPaymentMethods();
    return result.paymentMethods;
  } catch (error) {
    console.error('Cloud Function getCustomerPaymentMethods failed:', error);
    throw new Error(`Failed to get payment methods: ${error.message}`);
  }
};

export const setDefaultPaymentMethod = async (customerId, paymentMethodId) => {
  if (!useFunctions) {
    throw new Error('Cloud Functions are required for payment operations. Please ensure they are deployed and accessible.');
  }
  
  try {
    return await FunctionsService.setDefaultPaymentMethod(paymentMethodId);
  } catch (error) {
    console.error('Cloud Function setDefaultPaymentMethod failed:', error);
    throw new Error(`Failed to set default payment method: ${error.message}`);
  }
};

export const deletePaymentMethod = async (paymentMethodId) => {
  if (!useFunctions) {
    throw new Error('Cloud Functions are required for payment operations. Please ensure they are deployed and accessible.');
  }
  
  try {
    await FunctionsService.deletePaymentMethod(paymentMethodId);
    return true;
  } catch (error) {
    console.error('Cloud Function deletePaymentMethod failed:', error);
    throw new Error(`Failed to delete payment method: ${error.message}`);
  }
};
