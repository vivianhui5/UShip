import * as FunctionsService from './functionsService';
import * as LegacyShippingService from './shippingService';

// Flag to determine whether to use Firebase Functions or legacy service
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializeShippingService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
    console.log(`🚚 Shipping service initialized: ${useFunctions ? 'Using Firebase Functions' : 'Using legacy API calls'}`);
  } catch (error) {
    console.warn('Functions connection test failed, using legacy service:', error);
    useFunctions = false;
  }
};

// Note: Initialization moved to lazy - called on first function use

// ===== SHIPPING FUNCTIONS WITH FALLBACK =====

export const getShippingEstimates = async (shipmentData) => {
  await initializeShippingService();
  
  if (useFunctions) {
    try {
      console.log('📦 Getting shipping estimates via Firebase Functions...');
      const result = await FunctionsService.getShippingEstimates(shipmentData);
      return result.estimates;
    } catch (error) {
      console.warn('Functions call failed, falling back to legacy shipping service:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('📦 Getting shipping estimates via legacy API...');
  return await LegacyShippingService.getShippingEstimates(shipmentData);
};

// Utility functions
export const getFunctionsStatus = () => useFunctions;
export const setFunctionsMode = (enabled) => { useFunctions = enabled; };

// Re-export any other functions from the legacy service that don't have Functions equivalents
export * from './shippingService';
