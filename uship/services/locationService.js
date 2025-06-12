import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { db } from '../config/firebase';
import { doc, updateDoc, onSnapshot, collection, addDoc } from 'firebase/firestore';

const LOCATION_TASK_NAME = 'background-location-task';
let locationSubscription = null;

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
    // Request foreground permissions
    const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
    if (foregroundStatus !== 'granted') {
      throw new Error('Foreground location permission not granted');
    }

    // Request background permissions for continuous tracking
    const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
    if (backgroundStatus !== 'granted') {
      console.warn('Background location permission not granted - will use foreground only');
    }

    return {
      foreground: foregroundStatus === 'granted',
      background: backgroundStatus === 'granted'
    };
  } catch (error) {
    console.error('Error requesting location permissions:', error);
    throw error;
  }
};

export const startLiveLocationSharing = async (orderId, driverId) => {
  try {
    console.log('Starting live location sharing for order:', orderId);
    
    // Request permissions first
    const permissions = await requestLocationPermissions();
    if (!permissions.foreground) {
      throw new Error('Location permission required for live tracking');
    }

    // Start watching position with high accuracy
    locationSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 5000, // Update every 5 seconds
        distanceInterval: 10, // Update every 10 meters
      },
      async (location) => {
        try {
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
            lastLocationUpdate: new Date()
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

          console.log('Location updated:', {
            lat: location.coords.latitude,
            lng: location.coords.longitude,
            accuracy: location.coords.accuracy
          });
        } catch (error) {
          console.error('Error updating location:', error);
        }
      }
    );

    return true;
  } catch (error) {
    console.error('Error starting location sharing:', error);
    throw error;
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

    return true;
  } catch (error) {
    console.error('Error stopping location sharing:', error);
    throw error;
  }
};

export const subscribeToDriverLocation = (orderId, callback) => {
  const orderRef = doc(db, 'orders', orderId);
  
  const unsubscribe = onSnapshot(orderRef, (doc) => {
    if (doc.exists()) {
      const data = doc.data();
      if (data.driverLocation) {
        callback(data.driverLocation);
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

export const getEstimatedArrivalTime = (driverLocation, destinationCoords, averageSpeed = 50) => {
  if (!driverLocation || !destinationCoords) return null;
  
  const distance = calculateDistance(
    driverLocation.latitude,
    driverLocation.longitude,
    destinationCoords.latitude,
    destinationCoords.longitude
  );
  
  // Calculate ETA based on distance and average speed (km/h)
  const timeInHours = distance / averageSpeed;
  const timeInMinutes = Math.round(timeInHours * 60);
  
  const eta = new Date();
  eta.setMinutes(eta.getMinutes() + timeInMinutes);
  
  return {
    distance: distance,
    estimatedMinutes: timeInMinutes,
    estimatedArrival: eta
  };
}; 