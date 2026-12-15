import * as FunctionsService from '../services/functionsService';

// Set to false once Cloud Functions turn out to be unreachable
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializeAddressService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
  } catch (error) {
    console.warn('Functions connection test failed:', error);
    useFunctions = false;
  }
};

/**
 * Search for address suggestions via Firebase Functions
 * @param {string} query - The search query
 * @param {number} maxResults - Maximum number of results to return (default: 5)
 * @returns {Promise<Array>} Array of address suggestions
 */
export const searchAddresses = async (query, maxResults = 5) => {
  if (query.length < 3) return [];
  
  await initializeAddressService();

  if (useFunctions) {
    try {
      const result = await FunctionsService.searchAddressesWithCoords(query, maxResults, 'us');
      return result.addresses || [];
    } catch (error) {
      console.warn('Functions address search failed:', error);
      useFunctions = false;
    }
  }

  // No client-side fallback: the Places API key only lives in Cloud Functions
  return [];
};

/**
 * Get place details via Firebase Functions
 * @param {string} placeId - Google Places place ID
 * @param {string} fields - Fields to retrieve
 * @returns {Promise<Object|null>} Place details object
 */
export const getPlaceDetails = async (placeId, fields = 'geometry,formatted_address') => {
  if (useFunctions) {
    try {
      const result = await FunctionsService.getPlaceDetails(placeId, fields);
      return result.result || null;
    } catch (error) {
      console.warn('Functions place details failed:', error);
      useFunctions = false;
    }
  }

  return null;
};
