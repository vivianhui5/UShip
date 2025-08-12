import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { db } from '../config/firebase';
import { doc, updateDoc, onSnapshot, collection, addDoc } from 'firebase/firestore';
import { calculateDistance } from '../utils/distanceUtils';

const LOCATION_TASK_NAME = 'background-location-task';
let locationSubscription = null;
let isPaused = false;

// Define the background task for location tracking
TaskManager.defineTask(LOCATION_TASK_NAME, ({ data, error }) => {
  if (error) {
    console.error('Location task error:', error);
    return;
  }
  if (data) {
    const { locations } = data;
    // Handle location updates in background
    console.log('Background location update:', locations);
  }
});

export const requestLocationPermissions = async () => {
  try {
    console.log('Requesting location permissions...');
    
    // Request foreground permissions first
    const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
    console.log('Foreground permission status:', foregroundStatus);
    
    if (foregroundStatus !== 'granted') {
      throw new Error('Location permission is required for live tracking. Please enable location access in your device settings.');
    }

    // Request background permissions for continuous tracking (optional)
    let backgroundStatus = 'denied';
    try {
      const backgroundResult = await Location.requestBackgroundPermissionsAsync();
      backgroundStatus = backgroundResult.status;
      console.log('Background permission status:', backgroundStatus);
    } catch (backgroundError) {
      console.warn('Background location permission request failed:', backgroundError.message);
      // Continue without background permissions
    }

    return {
      foreground: foregroundStatus === 'granted',
      background: backgroundStatus === 'granted'
    };
  } catch (error) {
    console.error('Error requesting location permissions:', error);
    throw new Error(`Location permission error: ${error.message}`);
  }
};

export const startLiveLocationSharing = async (orderId, driverId) => {
  try {
    console.log('Starting live location sharing for order:', orderId);
    
    // Check if location services are available
    const isAvailable = await Location.hasServicesEnabledAsync();
    if (!isAvailable) {
      throw new Error('Location services are disabled. Please enable location services in your device settings.');
    }
    
    // Request permissions first
    const permissions = await requestLocationPermissions();
    if (!permissions.foreground) {
      throw new Error('Location permission is required for live tracking. Please enable location access in your device settings.');
    }

    console.log('Starting location tracking with permissions:', permissions);

    // Start watching position with high accuracy
    locationSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 5000, // Update every 5 seconds
        distanceInterval: 10, // Update every 10 meters
      },
      async (location) => {
        try {
          console.log('Location update received:', {
            lat: location.coords.latitude,
            lng: location.coords.longitude,
            accuracy: location.coords.accuracy
          });

          // Skip location updates if paused
          if (isPaused) {
            console.log('Location sharing is paused, skipping update');
            return;
          }

          // Update the order document with current location
          const orderRef = doc(db, 'orders', orderId);
          await updateDoc(orderRef, {
            driverLocation: {
              latitude: location.coords.latitude,
              longitude: location.coords.longitude,
              timestamp: new Date(),
              accuracy: location.coords.accuracy,
              speed: location.coords.speed,
              heading: location.coords.heading
            },
            lastLocationUpdate: new Date(),
            locationSharingActive: true
          });

          // Also add to location history for tracking
          const locationHistoryRef = collection(db, 'locationHistory');
          await addDoc(locationHistoryRef, {
            orderId: orderId,
            driverId: driverId,
            location: {
              latitude: location.coords.latitude,
              longitude: location.coords.longitude,
              timestamp: new Date(),
              accuracy: location.coords.accuracy,
              speed: location.coords.speed,
              heading: location.coords.heading
            }
          });

        } catch (error) {
          console.error('Error updating location in Firebase:', error);
        }
      }
    );

    console.log('Location sharing started successfully');
    return true;
  } catch (error) {
    console.error('Error starting location sharing:', error);
    
    // Provide more specific error messages
    if (error.message.includes('NSLocation')) {
      throw new Error('Location permissions not configured. Please restart the app or check your device settings.');
    } else if (error.message.includes('permission')) {
      throw new Error('Location permission denied. Please enable location access in your device settings and try again.');
    } else {
      throw new Error(`Failed to start location sharing: ${error.message}`);
    }
  }
};

export const stopLiveLocationSharing = async (orderId) => {
  try {
    console.log('Stopping live location sharing for order:', orderId);
    
    // Stop the location subscription
    if (locationSubscription) {
      locationSubscription.remove();
      locationSubscription = null;
    }

    // Clear the driver location from the order
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      driverLocation: null,
      lastLocationUpdate: new Date(),
      locationSharingActive: false
    });

    isPaused = false;
    return true;
  } catch (error) {
    console.error('Error stopping location sharing:', error);
    throw error;
  }
};

export const pauseLiveLocationSharing = async (orderId) => {
  try {
    console.log('Pausing live location sharing for order:', orderId);
    
    // Set paused flag but keep subscription active
    isPaused = true;

    // Update the order to indicate paused status
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      locationSharingPaused: true,
      lastLocationUpdate: new Date(),
    });

    return true;
  } catch (error) {
    console.error('Error pausing location sharing:', error);
    throw error;
  }
};

export const resumeLiveLocationSharing = async (orderId) => {
  try {
    console.log('Resuming live location sharing for order:', orderId);
    
    // Clear paused flag
    isPaused = false;

    // Update the order to indicate resumed status
    const orderRef = doc(db, 'orders', orderId);
    await updateDoc(orderRef, {
      locationSharingPaused: false,
      lastLocationUpdate: new Date(),
    });

    return true;
  } catch (error) {
    console.error('Error resuming location sharing:', error);
    throw error;
  }
};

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

export const getCurrentLocation = async () => {
  try {
    const permissions = await requestLocationPermissions();
    if (!permissions.foreground) {
      throw new Error('Location permission not granted');
    }

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.BestForNavigation,
    });

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy,
      timestamp: new Date()
    };
  } catch (error) {
    console.error('Error getting current location:', error);
    throw error;
  }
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
    
    console.log('🗺️ Getting real driving time from Google Maps...', { origin: origins[0], destination: destinations[0] });
    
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
        
        console.log('✅ Real driving ETA calculated:', etaResult);
        return etaResult;
      }
    }
    
    console.warn('⚠️ Google Maps API returned no valid route data');
  } catch (error) {
    console.warn('⚠️ Google Maps API key not available, using fallback calculation');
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
  
  console.log('📏 Fallback ETA calculated:', result);
  return result;
}; 