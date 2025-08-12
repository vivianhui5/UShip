import { searchAddresses } from './addressUtils';

// ⚠️ LEGACY DISTANCE UTILS - DEPRECATED
// This service is kept for fallback purposes only
// Production uses Firebase Functions for secure API calls

// Google Places API key REMOVED FOR SECURITY
// const GOOGLE_PLACES_API_KEY = 'REMOVED_FOR_SECURITY_USE_FIREBASE_FUNCTIONS';

/**
 * Calculate distance between two points using Haversine formula (fallback)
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
 * Get driving distance and time using Google Maps Distance Matrix API
 * @param {Object} origin - Origin coordinates {lat, lon}
 * @param {Object} destination - Destination coordinates {lat, lon}
 * @param {Object} cache - Cache object to store results
 * @param {Function} setCacheCallback - Function to update cache
 * @returns {Promise<Object>} Object with distance and duration info
 */
export const getDrivingDistanceAndTime = async (origin, destination, cache, setCacheCallback) => {
  const cacheKey = `${origin.lat},${origin.lon}-${destination.lat},${destination.lon}`;
  
  // Check cache first
  if (cache[cacheKey]) {
    return cache[cacheKey];
  }
  
  try {
    // ⚠️ LEGACY SERVICE - API key removed for security
    // This function will now fall back to Haversine calculation
    console.warn('⚠️ Google Maps API key not available, using fallback calculation');
    throw new Error('Google Maps API not available - using fallback');
    
    if (data.status === 'OK' && data.rows && data.rows[0] && data.rows[0].elements && data.rows[0].elements[0]) {
      const element = data.rows[0].elements[0];
      
      if (element.status === 'OK') {
        const result = {
          distance: Number(element.distance.value / 1609.34) || 0, // Convert meters to miles
          distanceText: String(element.distance.text || '0 mi'),
          duration: Number(element.duration.value / 60) || 0, // Convert seconds to minutes
          durationText: String(element.duration.text || '0 min')
        };
        
        // Update cache
        setCacheCallback(prev => ({
          ...prev,
          [cacheKey]: result
        }));
        
        return result;
      }
    }
    
    // Fallback to Haversine calculation if Google API fails
    console.warn('Google Distance Matrix API failed, using fallback calculation');
    const fallbackDistance = calculateDistance(origin.lat, origin.lon, destination.lat, destination.lon);
    const estimatedTime = fallbackDistance * 2; // Rough estimate: 30 mph average = 2 minutes per mile
    
    const fallbackResult = {
      distance: Number(fallbackDistance) || 0,
      distanceText: String(`${(Number(fallbackDistance) || 0).toFixed(1)} mi`),
      duration: Number(estimatedTime) || 0,
      durationText: String(`${Math.round(Number(estimatedTime) || 0)} min`),
      isFallback: true
    };
    
    return fallbackResult;
    
  } catch (error) {
    console.error('Error getting driving distance:', error);
    
    // Fallback to Haversine calculation
    const fallbackDistance = calculateDistance(origin.lat, origin.lon, destination.lat, destination.lon);
    const estimatedTime = fallbackDistance * 2; // Rough estimate: 30 mph average = 2 minutes per mile
    
    return {
      distance: Number(fallbackDistance) || 0,
      distanceText: String(`${(Number(fallbackDistance) || 0).toFixed(1)} mi`),
      duration: Number(estimatedTime) || 0,
      durationText: String(`${Math.round(Number(estimatedTime) || 0)} min`),
      isFallback: true
    };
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
    
    console.log('No coordinates found for address:', address);
    return null;
  } catch (error) {
    console.error('Error getting coordinates:', error);
    return null;
  }
};

/**
 * Calculate the perpendicular distance from a point to a line segment
 * @param {Object} point - Point coordinates {lat, lon}
 * @param {Object} lineStart - Line start coordinates {lat, lon}
 * @param {Object} lineEnd - Line end coordinates {lat, lon}
 * @returns {number} Distance in miles
 */
export const distanceFromPointToLine = (point, lineStart, lineEnd) => {
  // Convert to projected coordinates for better accuracy over shorter distances
  const toRadians = (deg) => deg * Math.PI / 180;
  const toDegrees = (rad) => rad * 180 / Math.PI;
  
  const lat1 = toRadians(lineStart.lat);
  const lon1 = toRadians(lineStart.lon);
  const lat2 = toRadians(lineEnd.lat);
  const lon2 = toRadians(lineEnd.lon);
  const lat3 = toRadians(point.lat);
  const lon3 = toRadians(point.lon);
  
  // Use cross-track distance formula for spherical geometry
  const dLon13 = lon3 - lon1;
  const y = Math.sin(dLon13) * Math.cos(lat3);
  const x = Math.cos(lat1) * Math.sin(lat3) - Math.sin(lat1) * Math.cos(lat3) * Math.cos(dLon13);
  const bearing13 = Math.atan2(y, x);
  
  const dLon12 = lon2 - lon1;
  const y2 = Math.sin(dLon12) * Math.cos(lat2);
  const x2 = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon12);
  const bearing12 = Math.atan2(y2, x2);
  
  const dBearing = Math.abs(bearing13 - bearing12);
  const crossTrackDistance = Math.asin(Math.sin(calculateDistance(lineStart.lat, lineStart.lon, point.lat, point.lon) / 3959) * Math.sin(dBearing)) * 3959;
  
  return Math.abs(crossTrackDistance);
};

/**
 * Check if an order is within reasonable range of the user's route
 * @param {Object} order - Order object with pickup and destination coordinates
 * @param {Object} userStart - User's start coordinates {lat, lon}
 * @param {Object} userEnd - User's end coordinates {lat, lon}
 * @param {number} maxDeviationMiles - Maximum deviation from route in miles (default: 15)
 * @returns {boolean} True if order is within reasonable range
 */
export const isOrderWithinRouteRange = (order, userStart, userEnd, maxDeviationMiles = 15) => {
  const { pickupCoords, destinationCoords } = order;
  
  if (!pickupCoords || !destinationCoords) {
    return false; // Can't evaluate without coordinates
  }
  
  // Calculate distances from pickup and dropoff to user's route line
  const pickupDistanceFromRoute = distanceFromPointToLine(pickupCoords, userStart, userEnd);
  const dropoffDistanceFromRoute = distanceFromPointToLine(destinationCoords, userStart, userEnd);
  
  // Also check if points are within reasonable distance of start/end points
  const pickupToStart = calculateDistance(pickupCoords.lat, pickupCoords.lon, userStart.lat, userStart.lon);
  const pickupToEnd = calculateDistance(pickupCoords.lat, pickupCoords.lon, userEnd.lat, userEnd.lon);
  const dropoffToStart = calculateDistance(destinationCoords.lat, destinationCoords.lon, userStart.lat, userStart.lon);
  const dropoffToEnd = calculateDistance(destinationCoords.lat, destinationCoords.lon, userEnd.lat, userEnd.lon);
  
  // Order is considered reasonable if:
  // 1. Both pickup and dropoff are within maxDeviationMiles of the route line, OR
  // 2. Either pickup or dropoff is close to start/end points (within maxDeviationMiles)
  const withinRouteCorridor = pickupDistanceFromRoute <= maxDeviationMiles && dropoffDistanceFromRoute <= maxDeviationMiles;
  const nearStartEnd = (pickupToStart <= maxDeviationMiles || pickupToEnd <= maxDeviationMiles) && 
                       (dropoffToStart <= maxDeviationMiles || dropoffToEnd <= maxDeviationMiles);
  
  return withinRouteCorridor || nearStartEnd;
};

/**
 * Pre-filter orders based on geometric proximity to user's route
 * @param {Array} orders - Array of orders
 * @param {Object} userStart - User's start coordinates {lat, lon}
 * @param {Object} userEnd - User's end coordinates {lat, lon}
 * @param {Object} cache - Coordinate cache
 * @param {Function} setCacheCallback - Function to update cache
 * @param {number} maxDeviationMiles - Maximum deviation from route in miles
 * @returns {Promise<Array>} Filtered orders with coordinates
 */
export const preFilterOrdersByRoute = async (orders, userStart, userEnd, cache, setCacheCallback, maxDeviationMiles = 15) => {
  console.log(`🔍 Pre-filtering ${orders.length} orders within ${maxDeviationMiles} miles of route...`);
  
  // Log automatic filtering decision
  if (orders.length > 100) {
    console.log(`📊 Large dataset detected (${orders.length} orders) - using strict ${maxDeviationMiles}mi filtering to optimize performance`);
  } else if (orders.length > 50) {
    console.log(`📊 Medium dataset detected (${orders.length} orders) - using moderate ${maxDeviationMiles}mi filtering`);
  } else {
    console.log(`📊 Small dataset detected (${orders.length} orders) - using lenient ${maxDeviationMiles}mi filtering`);
  }
  
  // First, get coordinates for all orders
  const ordersWithCoords = await Promise.all(
    orders.map(async (order) => {
      try {
        const pickupCoords = await getCoordinatesWithCache(order.pickupAddress, cache, setCacheCallback);
        const destinationCoords = await getCoordinatesWithCache(order.destinationAddress, cache, setCacheCallback);
        
        return {
          ...order,
          pickupCoords,
          destinationCoords
        };
      } catch (error) {
        console.error('Error getting coordinates for order:', order.id, error);
        return {
          ...order,
          pickupCoords: null,
          destinationCoords: null
        };
      }
    })
  );
  
  // Filter orders based on geometric proximity to route
  const filteredOrders = ordersWithCoords.filter(order => 
    isOrderWithinRouteRange(order, userStart, userEnd, maxDeviationMiles)
  );
  
  const filterPercentage = (filteredOrders.length / orders.length * 100).toFixed(1);
  console.log(`✅ Filtered to ${filteredOrders.length} orders within route range (${filterPercentage}% of total)`);
  console.log(`⚡ Performance: Avoided calculating routes for ${orders.length - filteredOrders.length} orders`);
  
  return filteredOrders;
};

/**
 * Calculate detour time for orders based on user's route using Google Maps
 * @param {Array} orders - Array of orders
 * @param {Object} startCoords - Start coordinates {lat, lon}
 * @param {Object} endCoords - End coordinates {lat, lon}
 * @param {Object} cache - Coordinate cache
 * @param {Function} setCacheCallback - Function to update cache
 * @param {number} maxDeviationMiles - Maximum deviation from route for pre-filtering (default: 15)
 * @returns {Promise<Array>} Orders with time information
 */
export const calculateOrderDistances = async (orders, startCoords, endCoords, cache, setCacheCallback, maxDeviationMiles = 15) => {
  try {
    // Step 1: Pre-filter orders based on geometric proximity to route
    const filteredOrders = await preFilterOrdersByRoute(orders, startCoords, endCoords, cache, setCacheCallback, maxDeviationMiles);
    
    if (filteredOrders.length === 0) {
      console.log('No orders within route range - returning empty results');
      return [];
    }
    
    // Step 2: Calculate precise driving times only for filtered orders
    console.log(`Calculating precise driving times for ${filteredOrders.length} filtered orders...`);
    
    const ordersWithTimeData = await Promise.all(
      filteredOrders.map(async (order) => {
        try {
          // Coordinates already obtained during pre-filtering
          const { pickupCoords, destinationCoords } = order;
          
          if (!pickupCoords || !destinationCoords) {
            return { 
              ...order, 
              extraTime: 999999,
              pickupCoords: null,
              destinationCoords: null
            };
          }

          // Calculate driving times using Google Maps Distance Matrix API
          const directRoute = await getDrivingDistanceAndTime(startCoords, endCoords, cache, setCacheCallback);
          const startToPickup = await getDrivingDistanceAndTime(startCoords, pickupCoords, cache, setCacheCallback);
          const pickupToDropoff = await getDrivingDistanceAndTime(pickupCoords, destinationCoords, cache, setCacheCallback);
          const dropoffToEnd = await getDrivingDistanceAndTime(destinationCoords, endCoords, cache, setCacheCallback);

          const directTime = directRoute.duration;
          const detourTime = startToPickup.duration + pickupToDropoff.duration + dropoffToEnd.duration;
          const extraTime = detourTime - directTime;

          return {
            ...order,
            extraTime: extraTime, // Extra time in minutes
            extraTimeText: `${Math.round(extraTime)} min`,
            directTime: directTime,
            detourTime: detourTime,
            pickupCoords: pickupCoords,
            destinationCoords: destinationCoords,
            routeSegments: {
              startToPickup: startToPickup,
              pickupToDropoff: pickupToDropoff,
              dropoffToEnd: dropoffToEnd,
              direct: directRoute
            }
          };
        } catch (error) {
          console.error('Error calculating time for order:', order.id, error);
          return { 
            ...order, 
            extraTime: 999999,
            pickupCoords: order.pickupCoords || null,
            destinationCoords: order.destinationCoords || null
          };
        }
      })
    );

    // Step 3: Add filtered-out orders at the end with high penalty scores
    const excludedOrders = orders.filter(order => 
      !filteredOrders.some(filtered => filtered.id === order.id)
    ).map(order => ({
      ...order,
      extraTime: 999999,
      extraTimeText: 'Too far from route',
      pickupCoords: null,
      destinationCoords: null,
      filteredOut: true
    }));

    const allOrders = [...ordersWithTimeData, ...excludedOrders];

    // Sort by extra time (least extra time first)
    allOrders.sort((a, b) => a.extraTime - b.extraTime);
    
    console.log(`Route calculation complete: ${ordersWithTimeData.length} orders processed, ${excludedOrders.length} filtered out`);
    
    return allOrders;
  } catch (error) {
    console.error('Error calculating order times:', error);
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