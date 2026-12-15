import { auth } from '../config/firebase';

// Base URL of the deployed Firebase Cloud Functions
const FUNCTIONS_BASE_URL = 'https://us-central1-uship-4a210.cloudfunctions.net';

// Helper function to get auth token
const getAuthToken = async () => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User not authenticated');
  }
  
  try {
    const token = await user.getIdToken();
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

// ===== ORDER MANAGEMENT FUNCTIONS =====

export const createOrder = async (orderData) => {
  return await callFunction('createOrder', orderData);
};

export const getUserOrders = async () => {
  return await callFunction('getUserOrders', {}, 'GET');
};

export const cancelOrder = async (orderId) => {
  return await callFunction('cancelOrder', { orderId });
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

// Update the base URL (useful for switching between local and production)
