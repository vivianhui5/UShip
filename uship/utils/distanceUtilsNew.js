import * as FunctionsService from '../services/functionsService';
import * as LegacyDistanceUtils from './distanceUtils';
import { searchAddresses } from './addressUtilsNew';

// Flag to determine whether to use Firebase Functions or legacy service
let useFunctions = true;

// Lazy initialization - only test when first function is called
let hasInitialized = false;
const initializeDistanceService = async () => {
  if (hasInitialized) return;
  hasInitialized = true;
  
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
    console.log(`🚗 Distance service initialized: ${useFunctions ? 'Using Firebase Functions' : 'Using legacy Google API'}`);
  } catch (error) {
    console.warn('Functions connection test failed, using legacy service:', error);
    useFunctions = false;
  }
};

// Note: Initialization moved to lazy - called on first function use

/**
 * Calculate distance between two points using Haversine formula (fallback)
 * @param {number} lat1 - Latitude of first point
 * @param {number} lon1 - Longitude of first point
 * @param {number} lat2 - Latitude of second point
 * @param {number} lon2 - Longitude of second point
 * @returns {number} Distance in miles
 */
export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  // Re-export the same calculation from legacy utils
  return LegacyDistanceUtils.calculateDistance(lat1, lon1, lat2, lon2);
};

/**
 * Get driving distance and time using Firebase Functions first, then fallback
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
  
  await initializeDistanceService();
  
  if (useFunctions) {
    try {
      console.log('🗺️ Getting driving distance via Firebase Functions...');
      const result = await FunctionsService.getDistanceMatrix(
        [{lat: origin.lat, lon: origin.lon}],
        [{lat: destination.lat, lon: destination.lon}],
        'imperial'
      );
      
      if (result.status === 'OK' && result.results && result.results.length > 0) {
        const routeResult = result.results[0];
        if (routeResult.distance && routeResult.duration) {
          const formattedResult = {
            distance: routeResult.distance.miles,
            distanceText: routeResult.distance.text,
            duration: routeResult.duration.minutes,
            durationText: routeResult.duration.text
          };
          
          // Update cache
          setCacheCallback(prev => ({
            ...prev,
            [cacheKey]: formattedResult
          }));
          
          return formattedResult;
        }
      }
      
      // If Functions didn't return good data, fall back
      console.warn('Functions returned invalid data, falling back to legacy API');
      useFunctions = false;
    } catch (error) {
      console.warn('Functions distance calculation failed, falling back to legacy API:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('🗺️ Getting driving distance via legacy Google API...');
  return await LegacyDistanceUtils.getDrivingDistanceAndTime(origin, destination, cache, setCacheCallback);
};

/**
 * Get coordinates for an address with caching using Firebase Functions first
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
 * Calculate detour time for orders based on user's route using Firebase Functions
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

          // Calculate driving times using Firebase Functions or legacy API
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

// Utility functions
export const getFunctionsStatus = () => useFunctions;
export const setFunctionsMode = (enabled) => { useFunctions = enabled; };

// Re-export all other functions from the legacy service
export const distanceFromPointToLine = LegacyDistanceUtils.distanceFromPointToLine;
export const isOrderWithinRouteRange = LegacyDistanceUtils.isOrderWithinRouteRange;
export const preFilterOrdersByRoute = LegacyDistanceUtils.preFilterOrdersByRoute;
export const getDeadlineUrgency = LegacyDistanceUtils.getDeadlineUrgency;
