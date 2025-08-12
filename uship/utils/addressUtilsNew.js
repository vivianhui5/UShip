import * as FunctionsService from '../services/functionsService';
import * as LegacyAddressUtils from './addressUtils';

// Flag to determine whether to use Firebase Functions or legacy service
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializeAddressService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
    console.log(`🗺️ Address service initialized: ${useFunctions ? 'Using Firebase Functions' : 'Using legacy Google API'}`);
  } catch (error) {
    console.warn('Functions connection test failed, using legacy service:', error);
    useFunctions = false;
  }
};

// Note: Initialization moved to lazy - called on first function use

/**
 * Search for address suggestions using Firebase Functions first, then fallback
 * @param {string} query - The search query
 * @param {number} maxResults - Maximum number of results to return (default: 5)
 * @returns {Promise<Array>} Array of address suggestions
 */
export const searchAddresses = async (query, maxResults = 5) => {
  if (query.length < 3) return [];
  
  await initializeAddressService();

  if (useFunctions) {
    try {
      console.log('🔍 Searching addresses via Firebase Functions...');
      const result = await FunctionsService.searchAddressesWithCoords(query, maxResults, 'us');
      console.log('📍 Found predictions:', result.addresses || []);
      return result.addresses || [];
    } catch (error) {
      console.warn('Functions address search failed, falling back to legacy API:', error);
      useFunctions = false;
    }
  }

  // Fallback to legacy service
  console.log('🔍 Searching addresses via legacy Google API...');
  return await LegacyAddressUtils.searchAddresses(query, maxResults);
};

/**
 * Get place details using Firebase Functions first, then fallback
 * @param {string} placeId - Google Places place ID
 * @param {string} fields - Fields to retrieve
 * @returns {Promise<Object|null>} Place details object
 */
export const getPlaceDetails = async (placeId, fields = 'geometry,formatted_address') => {
  if (useFunctions) {
    try {
      console.log('📍 Getting place details via Firebase Functions...');
      const result = await FunctionsService.getPlaceDetails(placeId, fields);
      return result.result || null;
    } catch (error) {
      console.warn('Functions place details failed, falling back to legacy API:', error);
      useFunctions = false;
    }
  }

  // For legacy fallback, we'd need to implement this in the legacy utils
  // For now, return null since the legacy utils don't have this function
  console.warn('Place details not available in legacy mode');
  return null;
};

/**
 * Get address autocomplete suggestions using Firebase Functions first, then fallback
 * @param {string} query - The search query
 * @param {number} maxResults - Maximum number of results to return
 * @param {string} country - Country code filter
 * @returns {Promise<Array>} Array of autocomplete predictions
 */
export const getAutocomplete = async (query, maxResults = 5, country = 'us') => {
  if (query.length < 3) return [];

  if (useFunctions) {
    try {
      console.log('📝 Getting autocomplete via Firebase Functions...');
      const result = await FunctionsService.addressAutocomplete(query, maxResults, country);
      return result.predictions || [];
    } catch (error) {
      console.warn('Functions autocomplete failed, falling back to legacy API:', error);
      useFunctions = false;
    }
  }

  // For legacy fallback, we can use the existing searchAddresses function
  console.log('📝 Getting autocomplete via legacy search...');
  return await LegacyAddressUtils.searchAddresses(query, maxResults);
};

/**
 * Create a debounced address search function with Firebase Functions support
 * @param {Function} callback - Function to call with search results
 * @param {number} delay - Delay in milliseconds (default: 500)
 * @returns {Object} Object with searchFunction and clearTimeout function
 */
export const createDebouncedAddressSearch = (callback, delay = 500) => {
  let timeout = null;
  
  const searchFunction = async (query) => {
    // Clear previous timeout
    if (timeout) {
      clearTimeout(timeout);
    }
    
    if (query.length >= 3) {
      timeout = setTimeout(async () => {
        try {
          const suggestions = await searchAddresses(query);
          callback(suggestions);
        } catch (error) {
          console.error('Debounced search error:', error);
          callback([]);
        }
      }, delay);
    } else {
      callback([]);
    }
  };
  
  const clearSearch = () => {
    if (timeout) {
      clearTimeout(timeout);
      timeout = null;
    }
  };
  
  return { searchFunction, clearSearch };
};

// Utility functions
export const getFunctionsStatus = () => useFunctions;
export const setFunctionsMode = (enabled) => { useFunctions = enabled; };

// Re-export any other functions from the legacy service that don't have Functions equivalents
export * from './addressUtils';
