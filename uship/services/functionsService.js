import { auth } from '../config/firebase';

// Get the Firebase Functions URL - updated with the deployed URL
let FUNCTIONS_BASE_URL = 'https://us-central1-uship-4a210.cloudfunctions.net';

// Helper function to get auth token
const getAuthToken = async () => {
  const user = auth.currentUser;
  if (!user) {
    console.error('Auth state:', { currentUser: !!user, uid: user?.uid });
    throw new Error('User not authenticated');
  }
  
  try {
    const token = await user.getIdToken();
    console.log('Auth token obtained successfully, length:', token.length);
    return token;
  } catch (error) {
    console.error('Error getting auth token:', error);
    throw new Error(`Failed to get auth token: ${error.message}`);
  }
};

// Helper function to make authenticated API calls to Firebase Functions
const callFunction = async (functionName, data = {}, method = 'POST') => {
  try {
    const token = await getAuthToken();
    
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    };

    if (method === 'POST' && Object.keys(data).length > 0) {
      options.body = JSON.stringify(data);
    }

    const response = await fetch(`${FUNCTIONS_BASE_URL}/${functionName}`, options);
    
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`Error calling function ${functionName}:`, error);
    throw error;
  }
};

// ===== STRIPE PAYMENT FUNCTIONS =====

export const createStripeCustomer = async (customerData) => {
  return await callFunction('createStripeCustomer', { customerData });
};

export const createPaymentIntent = async (amount, orderId, paymentMethodId = null) => {
  return await callFunction('createPaymentIntent', { amount, orderId, paymentMethodId });
};

export const createSetupIntent = async () => {
  return await callFunction('createSetupIntent', {});
};

export const addPaymentMethod = async (paymentMethodId, cardData = null) => {
  if (cardData) {
    return await callFunction('addPaymentMethod', { cardData });
  } else {
    return await callFunction('addPaymentMethod', { paymentMethodId });
  }
};

export const getCustomerPaymentMethods = async () => {
  return await callFunction('getPaymentMethods', {}, 'GET');
};

export const setDefaultPaymentMethod = async (paymentMethodId) => {
  return await callFunction('setDefaultPaymentMethod', { paymentMethodId });
};

export const deletePaymentMethod = async (paymentMethodId) => {
  return await callFunction('deletePaymentMethod', { paymentMethodId });
};

export const processDeliveryPayment = async (orderId, paymentMethodId, amount) => {
  return await callFunction('processOrderPayment', { orderId, paymentMethodId, amount });
};



// ===== ORDER MANAGEMENT FUNCTIONS =====

export const createOrder = async (orderData) => {
  return await callFunction('createOrder', orderData);
};

export const getAllOrders = async () => {
  return await callFunction('getAllOrders', {}, 'GET');
};

export const getUserOrders = async () => {
  return await callFunction('getUserOrders', {}, 'GET');
};

export const updateOrderStatus = async (orderId, status, updates = {}) => {
  return await callFunction('updateOrderStatus', { orderId, status, updates });
};

export const assignDriverToOrder = async (orderId, driverInfo) => {
  return await callFunction('assignDriverToOrder', { orderId, driverInfo });
};

export const cancelOrder = async (orderId) => {
  return await callFunction('cancelOrder', { orderId });
};

export const chargeCustomerForOrder = async (orderId, paymentMethodId, amount) => {
  return await callFunction('processOrderPayment', { orderId, paymentMethodId, amount });
};

// ===== GOOGLE MAPS FUNCTIONS =====

export const getDistanceMatrix = async (origins, destinations, units = 'imperial') => {
  return await callFunction('getDistanceMatrixV2', { origins, destinations, units });
};

export const addressAutocomplete = async (query, maxResults = 5, country = 'us') => {
  return await callFunction('addressAutocompleteV2', { query, maxResults, country });
};

export const getPlaceDetails = async (placeId, fields = 'geometry,formatted_address') => {
  return await callFunction('getPlaceDetailsV2', { placeId, fields });
};

export const searchAddressesWithCoords = async (query, maxResults = 5, country = 'us') => {
  return await callFunction('searchAddressesWithCoordsV2', { query, maxResults, country });
};

// ===== HELPER FUNCTIONS =====

// Function to test if Firebase Functions are available
export const testFunctionsConnection = async () => {
  try {
    await callFunction('getUserOrders', {}, 'GET');
    return true;
  } catch (error) {
    console.warn('Firebase Functions not available, falling back to direct API calls:', error.message);
    return false;
  }
};

// Get the functions URL for local development
export const getFunctionsUrl = () => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    // For local development, use the emulator
    return 'http://localhost:5001/uship-4a210/us-central1';
  }
  return FUNCTIONS_BASE_URL;
};

// Update the base URL (useful for switching between local and production)
export const setFunctionsBaseUrl = (url) => {
  FUNCTIONS_BASE_URL = url;
  console.log(`🔧 Firebase Functions URL updated to: ${url}`);
};
