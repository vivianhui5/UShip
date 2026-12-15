import { db } from '../config/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { calculateDistance } from '../utils/distanceUtils';

export const subscribeToDriverLocation = (orderId, callback) => {
  const orderRef = doc(db, 'orders', orderId);
  
  const unsubscribe = onSnapshot(orderRef, (doc) => {
    if (doc.exists()) {
      const data = doc.data();
      if (data.driverLocation) {
        callback(data.driverLocation, data.locationSharingPaused || false);
      }
    }
  });

  return unsubscribe;
};

export const getEstimatedArrivalTime = async (driverLocation, destinationCoords) => {
  if (!driverLocation || !destinationCoords) {
    return null;
  }
  
  try {
    // Use Firebase Functions for secure Google Maps API access
    const { getDistanceMatrix } = await import('../services/functionsService');
    
    const origins = [{
      lat: driverLocation.latitude,
      lon: driverLocation.longitude
    }];
    
    const destinations = [{
      lat: destinationCoords.latitude,
      lon: destinationCoords.longitude
    }];

    const result = await getDistanceMatrix(origins, destinations, 'imperial');
    
    if (result && result.status === 'OK' && result.results && result.results.length > 0) {
      const routeResult = result.results[0];
      
      if (routeResult.distance && routeResult.duration) {
        const eta = new Date();
        eta.setMinutes(eta.getMinutes() + routeResult.duration.minutes);
        
        const etaResult = {
          distance: routeResult.distance.miles, // Distance in miles from Google Maps
          estimatedMinutes: Math.round(routeResult.duration.minutes), // Duration in minutes from Google Maps
          estimatedArrival: eta,
          isRealRoute: true // Flag to indicate this is real driving data
        };
        
        return etaResult;
      }
    }
    
    console.warn('Distance matrix returned no valid route data, using straight-line estimate');
  } catch (error) {
    console.error('Error getting driving distance:', error);
  }
  
  // Fallback to straight-line calculation if Google Maps fails
  const distance = calculateDistance(
    driverLocation.latitude,
    driverLocation.longitude,
    destinationCoords.latitude,
    destinationCoords.longitude
  );
  
  // Use more realistic city driving speed (25 mph average including stops)
  const averageSpeedKmh = 40; // 25 mph = ~40 km/h
  const timeInHours = distance / averageSpeedKmh;
  const timeInMinutes = Math.round(timeInHours * 60);
  
  const eta = new Date();
  eta.setMinutes(eta.getMinutes() + timeInMinutes);
  
  const result = {
    distance: distance * 0.621371, // Convert km to miles for consistency
    estimatedMinutes: timeInMinutes,
    estimatedArrival: eta,
    isRealRoute: false // Flag to indicate this is estimated
  };
  
  return result;
}; 