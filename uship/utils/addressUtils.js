// \u26a0\ufe0f LEGACY ADDRESS UTILS - DEPRECATED  
// This service is kept for fallback purposes only
// Production uses Firebase Functions for secure API calls

// Google Places API key REMOVED FOR SECURITY
// const GOOGLE_PLACES_API_KEY = 'REMOVED_FOR_SECURITY_USE_FIREBASE_FUNCTIONS';

/**
 * Search for address suggestions using Google Places API
 * @param {string} query - The search query
 * @param {number} maxResults - Maximum number of results to return (default: 5)
 * @returns {Promise<Array>} Array of address suggestions
 */
export const searchAddresses = async (query, maxResults = 5) => {
  if (query.length < 3) return [];
  
  try {
    // ⚠️ LEGACY SERVICE - API key removed for security
    // This function will return empty results
    console.warn('⚠️ Google Places API key not available, returning empty results');
    throw new Error('Google Places API not available');
    
    const autocompleteResponse = await fetch(autocompleteUrl);
    const autocompleteData = await autocompleteResponse.json();
    
    if (autocompleteData.status === 'OK' && autocompleteData.predictions) {
      // Get detailed information for each prediction to get coordinates
      const detailedSuggestions = await Promise.all(
        autocompleteData.predictions.slice(0, maxResults).map(async (prediction) => {
          try {
            const detailUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${prediction.place_id}&fields=geometry,formatted_address&key=${GOOGLE_PLACES_API_KEY}`;
            const detailResponse = await fetch(detailUrl);
            const detailData = await detailResponse.json();
            
            if (detailData.status === 'OK' && detailData.result && detailData.result.geometry) {
              return {
                display_name: prediction.description,
                lat: detailData.result.geometry.location.lat,
                lon: detailData.result.geometry.location.lng,
                place_id: prediction.place_id,
                formatted_address: detailData.result.formatted_address
              };
            }
            return null;
          } catch (error) {
            console.error('Error getting place details for:', prediction.place_id, error);
            return null;
          }
        })
      );
      
      const validSuggestions = detailedSuggestions.filter(s => s !== null);
      return validSuggestions;
    } else if (autocompleteData.status === 'ZERO_RESULTS') {
      return [];
    } else {
      console.error('Google Places API error:', autocompleteData.status, autocompleteData.error_message);
      return [];
    }
  } catch (error) {
    console.error('Google Places API error:', error);
    return [];
  }
};

/**
 * Create a debounced address search function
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