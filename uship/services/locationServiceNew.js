import * as FunctionsService from './functionsService';
import * as LegacyLocationService from './locationService';

// Flag to determine whether to use Firebase Functions or legacy service
let useFunctions = true;

// Test and initialize the service
const initializeLocationService = async () => {
  try {
    const functionsAvailable = await FunctionsService.testFunctionsConnection();
    useFunctions = functionsAvailable;
    console.log(`📍 Location service initialized: ${useFunctions ? 'Using Firebase Functions' : 'Using legacy Google API'}`);
  } catch (error) {
    console.warn('Failed to test Functions connection, using legacy service:', error);
    useFunctions = false;
  }
};

// Initialize on import
initializeLocationService();

/**
 * Get estimated arrival time using Firebase Functions first, then fallback
 * @param {Object} driverLocation - Driver's current location
 * @param {Object} destinationCoords - Destination coordinates
 * @returns {Promise<Object|null>} ETA information
 */
export const getEstimatedArrivalTime = async (driverLocation, destinationCoords) => {
  if (!driverLocation || !destinationCoords) {
    return null;
  }
  
  if (useFunctions) {
    try {
      console.log('🗺️ Getting ETA via Firebase Functions...');
      
      const origin = {
        lat: driverLocation.latitude,
        lon: driverLocation.longitude
      };
      
      const destination = {
        lat: destinationCoords.latitude,
        lon: destinationCoords.longitude
      };
      
      const result = await FunctionsService.getDistanceMatrix(
        [origin],
        [destination],
        'imperial'
      );
      
      if (result.status === 'OK' && result.results && result.results.length > 0) {
        const routeResult = result.results[0];
        if (routeResult.distance && routeResult.duration) {
          const eta = new Date();
          eta.setMinutes(eta.getMinutes() + routeResult.duration.minutes);
          
          const etaResult = {
            distance: routeResult.distance.miles,
            estimatedMinutes: Math.round(routeResult.duration.minutes),
            estimatedArrival: eta,
            isRealRoute: true // Flag to indicate this is real driving data
          };
          
          console.log('✅ Real driving ETA calculated via Functions:', etaResult);
          return etaResult;
        }
      }
      
      // If Functions didn't return good data, fall back
      console.warn('Functions returned invalid ETA data, falling back to legacy service');
      useFunctions = false;
    } catch (error) {
      console.warn('Functions ETA calculation failed, falling back to legacy service:', error);
      useFunctions = false;
    }
  }
  
  // Fallback to legacy service
  console.log('📍 Getting ETA via legacy service...');
  return await LegacyLocationService.getEstimatedArrivalTime(driverLocation, destinationCoords);
};

/**
 * Calculate distance between two points using the same logic as legacy service
 * @param {number} lat1 - Latitude of first point
 * @param {number} lon1 - Longitude of first point
 * @param {number} lat2 - Latitude of second point
 * @param {number} lon2 - Longitude of second point
 * @returns {number} Distance in kilometers
 */
export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  // Re-export the same calculation from legacy service
  return LegacyLocationService.calculateDistance(lat1, lon1, lat2, lon2);
};

// Utility functions
export const getFunctionsStatus = () => useFunctions;
export const setFunctionsMode = (enabled) => { useFunctions = enabled; };

// Re-export all other functions from the legacy service that don't use Google APIs
export const requestLocationPermissions = LegacyLocationService.requestLocationPermissions;
export const startLiveLocationSharing = LegacyLocationService.startLiveLocationSharing;
export const stopLiveLocationSharing = LegacyLocationService.stopLiveLocationSharing;
export const pauseLiveLocationSharing = LegacyLocationService.pauseLiveLocationSharing;
export const resumeLiveLocationSharing = LegacyLocationService.resumeLiveLocationSharing;
export const subscribeToDriverLocation = LegacyLocationService.subscribeToDriverLocation;
export const getCurrentLocation = LegacyLocationService.getCurrentLocation;
