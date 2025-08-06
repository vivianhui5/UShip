import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { db } from '../config/firebase';
import { doc, updateDoc, onSnapshot, collection, addDoc } from 'firebase/firestore';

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

export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Radius of the Earth in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distance = R * c; // Distance in kilometers
  return distance;
};

export const getEstimatedArrivalTime = async (driverLocation, destinationCoords) => {
  if (!driverLocation || !destinationCoords) {
    return null;
  }
  
  try {
    // Use Google Maps Distance Matrix API for real driving time
    const { getDrivingDistanceAndTime } = await import('../utils/distanceUtils');
    
    const origin = {
      lat: driverLocation.latitude,
      lon: driverLocation.longitude
    };
    
    const destination = {
      lat: destinationCoords.latitude,
      lon: destinationCoords.longitude
    };
    
    console.log('🗺️ Getting real driving time from Google Maps...', { origin, destination });
    
    const cache = {};
    const setCacheCallback = () => {}; // No-op for simple usage
    
    const routeInfo = await getDrivingDistanceAndTime(origin, destination, cache, setCacheCallback);
    
    if (routeInfo && routeInfo.duration) {
      const eta = new Date();
      eta.setMinutes(eta.getMinutes() + routeInfo.duration);
      
      const result = {
        distance: routeInfo.distance, // Distance in miles from Google Maps
        estimatedMinutes: Math.round(routeInfo.duration), // Duration in minutes from Google Maps
        estimatedArrival: eta,
        isRealRoute: true // Flag to indicate this is real driving data
      };
      
      console.log('✅ Real driving ETA calculated:', result);
      return result;
    }
  } catch (error) {
    console.warn('⚠️ Google Maps API failed, falling back to straight-line calculation:', error);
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