import { searchAddresses } from './addressUtils';

/**
 * Calculate distance between two points using the Haversine formula
 * @param {number} lat1 - Latitude of first point
 * @param {number} lon1 - Longitude of first point
 * @param {number} lat2 - Latitude of second point
 * @param {number} lon2 - Longitude of second point
 * @returns {number} Distance in miles
 */
export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  try {
    const lat1Num = Number(lat1) || 0;
    const lon1Num = Number(lon1) || 0;
    const lat2Num = Number(lat2) || 0;
    const lon2Num = Number(lon2) || 0;
    
    const R = 3959; // Earth's radius in miles
    const dLat = (lat2Num - lat1Num) * Math.PI / 180;
    const dLon = (lon2Num - lon1Num) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1Num * Math.PI / 180) * Math.cos(lat2Num * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const distance = R * c; // Distance in miles
    
    return Number(distance) || 0;
  } catch (error) {
    console.error('Error calculating distance:', error);
    return 0;
  }
};

/**
 * Get coordinates for an address with caching
 * @param {string} address - Address to geocode
 * @param {Object} cache - Coordinate cache object
 * @param {Function} setCacheCallback - Function to update cache
 * @returns {Promise<Object|null>} Coordinates object with lat/lon or null
 */
export const getCoordinatesWithCache = async (address, cache, setCacheCallback) => {
  // Check cache first
  if (cache[address]) {
    return cache[address];
  }
  
  try {
    const results = await searchAddresses(address, 1);
    if (results.length > 0) {
      const coords = {
        lat: results[0].lat,
        lon: results[0].lon
      };
      
      // Update cache
      setCacheCallback(prev => ({
        ...prev,
        [address]: coords
      }));
      
      return coords;
    }
    
    return null;
  } catch (error) {
    console.error('Error getting coordinates:', error);
    return null;
  }
};
