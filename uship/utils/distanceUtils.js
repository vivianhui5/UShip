import { searchAddresses } from './addressUtils';

/**
 * Calculate distance between two points using Haversine formula
 * @param {number} lat1 - Latitude of first point
 * @param {number} lon1 - Longitude of first point
 * @param {number} lat2 - Latitude of second point
 * @param {number} lon2 - Longitude of second point
 * @returns {number} Distance in miles
 */
export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 3959; // Earth's radius in miles
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c; // Distance in miles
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
    
    console.log('No coordinates found for address:', address);
    return null;
  } catch (error) {
    console.error('Error getting coordinates:', error);
    return null;
  }
};

/**
 * Calculate detour distance for orders based on user's route
 * @param {Array} orders - Array of orders
 * @param {Object} startCoords - Start coordinates {lat, lon}
 * @param {Object} endCoords - End coordinates {lat, lon}
 * @param {Object} cache - Coordinate cache
 * @param {Function} setCacheCallback - Function to update cache
 * @returns {Promise<Array>} Orders with distance information
 */
export const calculateOrderDistances = async (orders, startCoords, endCoords, cache, setCacheCallback) => {
  try {
    const ordersWithDistanceData = await Promise.all(
      orders.map(async (order) => {
        try {
          // Get coordinates for pickup and dropoff addresses
          const pickupCoords = await getCoordinatesWithCache(order.pickupAddress, cache, setCacheCallback);
          const dropoffCoords = await getCoordinatesWithCache(order.destinationAddress, cache, setCacheCallback);
          
          if (!pickupCoords || !dropoffCoords) {
            return { 
              ...order, 
              extraDistance: 999999,
              pickupCoords: null,
              destinationCoords: null
            }; // Put at end if can't calculate
          }

          // Calculate distances
          const directDistance = calculateDistance(
            startCoords.lat, startCoords.lon,
            endCoords.lat, endCoords.lon
          );
          
          const detourDistance = calculateDistance(
            startCoords.lat, startCoords.lon,
            pickupCoords.lat, pickupCoords.lon
          ) + calculateDistance(
            pickupCoords.lat, pickupCoords.lon,
            dropoffCoords.lat, dropoffCoords.lon
          ) + calculateDistance(
            dropoffCoords.lat, dropoffCoords.lon,
            endCoords.lat, endCoords.lon
          );

          const extraDistance = detourDistance - directDistance;

          return {
            ...order,
            extraDistance: extraDistance,
            directDistance: directDistance,
            detourDistance: detourDistance,
            pickupCoords: pickupCoords,
            destinationCoords: dropoffCoords
          };
        } catch (error) {
          console.error('Error calculating distance for order:', order.id, error);
          return { 
            ...order, 
            extraDistance: 999999,
            pickupCoords: null,
            destinationCoords: null
          };
        }
      })
    );

    // Sort by extra distance (least extra distance first)
    ordersWithDistanceData.sort((a, b) => a.extraDistance - b.extraDistance);
    
    return ordersWithDistanceData;
  } catch (error) {
    console.error('Error calculating order distances:', error);
    return orders;
  }
};

/**
 * Get urgency info for a deadline
 * @param {string|Date} deadline - Deadline date
 * @returns {Object|null} Urgency info with color, text, and formatted date
 */
export const getDeadlineUrgency = (deadline) => {
  if (!deadline) return null;
  
  const deadlineDate = new Date(deadline);
  const now = new Date();
  const hoursUntilDeadline = (deadlineDate - now) / (1000 * 60 * 60);
  
  let urgencyColor = '#28a745'; // Green for plenty of time
  let urgencyText = 'Plenty of time';
  
  if (hoursUntilDeadline <= 24) {
    urgencyColor = '#dc3545'; // Red for urgent
    urgencyText = 'URGENT';
  } else if (hoursUntilDeadline <= 48) {
    urgencyColor = '#FFA500'; // Orange for soon
    urgencyText = 'Soon';
  }
  
  return {
    color: urgencyColor,
    text: urgencyText,
    hoursUntil: hoursUntilDeadline
  };
}; 