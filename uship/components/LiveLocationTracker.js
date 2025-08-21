import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity, Platform, Dimensions, TouchableWithoutFeedback, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { subscribeToDriverLocation, getEstimatedArrivalTime, calculateDistance } from '../services/locationService';
import { onSnapshot } from 'firebase/firestore';

export default function LiveLocationTracker({ orderId, destinationCoords, onClose, compact = false, isPaused = false }) {
  // Validate props immediately
  const safeOrderId = String(orderId || '');
  const safePaused = Boolean(isPaused);
  const safeCompact = Boolean(compact);
  const mapRef = React.useRef(null);
  
  // Debug logging for props
  console.log('🎯 LiveLocationTracker initialized with:', {
    orderId: safeOrderId,
    destinationCoords: destinationCoords,
    destinationCoordsType: typeof destinationCoords,
    destinationCoordsKeys: destinationCoords ? Object.keys(destinationCoords) : null
  });
  
  // Early return if invalid props
  if (!safeOrderId) {
    return (
      <View style={[safeCompact ? styles.compactContainer : styles.container, styles.errorContainer]}>
        <Text style={styles.errorText}>{"Invalid order ID"}</Text>
      </View>
    );
  }
  
  const [driverLocation, setDriverLocation] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [eta, setEta] = useState(null);
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState(null);
  const [isMounted, setIsMounted] = useState(true);
  const [subscriptionActive, setSubscriptionActive] = useState(false);

  useEffect(() => {
    if (!safeOrderId) {
      return;
    }

    console.log('🎯 Setting up driver location subscription for order:', safeOrderId);
    setSubscriptionActive(true);
    
    const unsubscribe = subscribeToDriverLocation(safeOrderId, async (location, paused = false) => {
      if (!isMounted) return;
      
      const now = new Date();
      console.log('📍 Driver location update received at', now.toLocaleTimeString(), {
        orderId: safeOrderId,
        hasLocation: !!location,
        paused: paused,
        longitude: location?.longitude,
        timestamp: location?.timestamp
      });
      
      if (location) {
        // Store location directly and update timestamp
        setDriverLocation(location);
        
        // Ensure timestamp is a proper Date object
        let updateTime = now;
        if (location.timestamp) {
          try {
            updateTime = location.timestamp instanceof Date ? location.timestamp : new Date(location.timestamp);
            // Validate the Date object
            if (isNaN(updateTime.getTime())) {
              console.warn('Invalid timestamp from location:', location.timestamp);
              updateTime = now;
            }
          } catch (timeError) {
            console.warn('Error parsing timestamp:', location.timestamp, timeError);
            updateTime = now;
          }
        }
        
        console.log('🕒 Setting lastUpdate to:', updateTime);
        setLastUpdate(updateTime);
        setIsActive(!paused);
        setError(null);
        
        // Calculate ETA if we have destination coordinates
        if (destinationCoords) {
          console.log('🎯 Processing destinationCoords for ETA:', destinationCoords);
          
          const lat = destinationCoords.latitude || destinationCoords.lat;
          const lon = destinationCoords.longitude || destinationCoords.lon;
          
          console.log('🎯 Extracted coordinates - lat:', lat, 'lon:', lon);
          
          if (lat && lon) {
            const normalizedDestination = {
              latitude: lat,
              longitude: lon
            };
            
            console.log('🎯 Normalized destination for ETA:', normalizedDestination);
            
            try {
              const etaResult = await getEstimatedArrivalTime(location, normalizedDestination);
              if (etaResult && isMounted) {
                console.log('✅ ETA calculated successfully:', etaResult);
                setEta(etaResult);
              }
            } catch (etaError) {
              console.warn('Failed to calculate ETA:', etaError);
            }
          } else {
            console.warn('⚠️ Missing latitude or longitude in destinationCoords');
          }
        } else {
          console.warn('⚠️ No destinationCoords provided');
        }
      } else {
        // No location data
        setDriverLocation(null);
        setIsActive(false);
        setEta(null);
      }
    });

    // Cleanup function
    return () => {
      console.log('🧹 Cleaning up driver location subscription for order:', safeOrderId);
      setSubscriptionActive(false);
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [safeOrderId, destinationCoords, isMounted]);

  const formatETA = (minutes) => {
    if (!minutes || typeof minutes !== 'number' || isNaN(minutes) || minutes <= 0) {
      return 'Calculating...';
    }
    
    const roundedMinutes = Math.round(minutes);
    if (roundedMinutes < 60) {
      return `${roundedMinutes} minute${roundedMinutes !== 1 ? 's' : ''}`;
    } else {
      const hours = Math.floor(roundedMinutes / 60);
      const remainingMinutes = roundedMinutes % 60;
      if (remainingMinutes === 0) {
        return `${hours} hour${hours > 1 ? 's' : ''}`;
      } else {
        return `${hours} hour${hours > 1 ? 's' : ''} ${remainingMinutes} minute${remainingMinutes > 1 ? 's' : ''}`;
      }
    }
  };

  const formatLastUpdate = () => {
    try {
      if (!lastUpdate) {
        console.log('🕒 formatLastUpdate: No lastUpdate value');
        return 'Never';
      }
      
      const now = new Date();
      
      // Ensure lastUpdate is a Date object
      let updateDate = lastUpdate;
      if (!(lastUpdate instanceof Date)) {
        try {
          updateDate = new Date(lastUpdate);
        } catch (parseError) {
          console.warn('🕒 Error parsing lastUpdate to Date:', lastUpdate, parseError);
          return 'Never';
        }
      }
      
      // Validate the date
      if (isNaN(updateDate.getTime())) {
        console.warn('🕒 Invalid lastUpdate date:', lastUpdate);
        return 'Never';
      }
      
      const diffInSeconds = Math.floor((now - updateDate) / 1000);
      
      console.log('🕒 formatLastUpdate calculation:', {
        now: now.toISOString(),
        lastUpdate: updateDate.toISOString(),
        diffInSeconds: diffInSeconds
      });
      
      if (isNaN(diffInSeconds) || diffInSeconds < 0) {
        console.warn('🕒 Invalid time difference:', diffInSeconds);
        return 'Never';
      }
      
      if (diffInSeconds < 60) {
        return `${diffInSeconds} seconds ago`;
      } else if (diffInSeconds < 3600) {
        const minutes = Math.floor(diffInSeconds / 60);
        return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
      } else {
        const hours = Math.floor(diffInSeconds / 3600);
        return `${hours} hour${hours > 1 ? 's' : ''} ago`;
      }
    } catch (error) {
      console.error('Error in formatLastUpdate:', error);
      return 'Never';
    }
  };

  // Check if location is stale (older than 10 minutes)
  const isLocationStale = () => {
    if (!lastUpdate) return true;
    
    const now = new Date();
    let updateDate = lastUpdate;
    
    if (!(lastUpdate instanceof Date)) {
      try {
        updateDate = new Date(lastUpdate);
      } catch (error) {
        return true;
      }
    }
    
    if (isNaN(updateDate.getTime())) return true;
    
    const diffInMinutes = Math.floor((now - updateDate) / (1000 * 60));
    return diffInMinutes > 10;
  };

  const handleMapPress = () => {
    return;
  };

  if (error) {
    return (
      <View style={[safeCompact ? styles.compactContainer : styles.container, styles.errorContainer]}>
        <Text style={styles.errorText}>{"Error: " + String(error)}</Text>
      </View>
    );
  }

  if (!driverLocation) {
    return (
      <View style={[safeCompact ? styles.compactContainer : styles.container, styles.loadingContainer]}>
        <Text style={styles.loadingText}>{"Loading location..."}</Text>
      </View>
    );
  }

  try {
    return (
    <View style={safeCompact ? styles.compactContainer : styles.container}>
      <View style={styles.header}>
        <Ionicons name="location-outline" size={24} color="#666" />
        <Text style={styles.title}>
          {isLocationStale() ? "Driver Location (Last Known)" : "Live Location Tracking"}
        </Text>
        {onClose ? (
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#666" />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.statusContainer}>
        <View style={styles.statusIndicator}>
          <View style={[styles.activeIndicator, safePaused ? styles.pausedIndicator : null]} />
          <Text style={[styles.statusText, safePaused ? styles.pausedStatusText : null, isLocationStale() && styles.staleText]}>
            {safePaused ? "Location sharing paused" : 
             isLocationStale() ? "Driver location has not been updated recently" : 
             "Driver location is being tracked"}
          </Text>
        </View>
        
        <View style={styles.updateInfoContainer}>
          <Text style={[styles.lastUpdateText, isLocationStale() && styles.staleText]}>
            {"Last update: " + String(formatLastUpdate() || 'Never')}
          </Text>
          <View style={styles.connectionIndicator}>
            <View style={[styles.connectionDot, subscriptionActive ? styles.connectionDotActive : styles.connectionDotInactive]} />
            <Text style={[styles.connectionText, isLocationStale() && styles.staleText]}>
              {isLocationStale() ? 'Stale' : (subscriptionActive ? 'Live' : 'Disconnected')}
            </Text>
          </View>
        </View>
        
        {safePaused ? (
          <Text style={styles.pausedNote}>
            {"The driver has temporarily paused location sharing. Tracking will resume shortly."}
          </Text>
        ) : null}
      </View>

      {driverLocation ? (
        <View style={styles.locationInfo}>
          <View style={styles.mapContainer}>
            <MapView
              ref={mapRef}
              key={`map-${safeOrderId}`}
              provider={Platform.OS === 'ios' ? undefined : PROVIDER_GOOGLE}
              style={styles.map}
              initialRegion={{
                latitude: driverLocation.latitude,
                longitude: driverLocation.longitude,
                latitudeDelta: 0.005,
                longitudeDelta: 0.005,
              }}
              showsUserLocation={false}
              showsMyLocationButton={false}
              showsCompass={true}
              rotateEnabled={true}
              scrollEnabled={true}
              zoomEnabled={true}
              followsUserLocation={true}
              showsScale={true}
              moveOnMarkerPress={false}
              tracksViewChanges={false}
            >
              <Marker
                identifier={`driver-${safeOrderId}`}
                coordinate={{
                  latitude: driverLocation.latitude || 0,
                  longitude: driverLocation.longitude || 0,
                }}
                anchor={{ x: 0.5, y: 0.5 }}
              >
                <View style={styles.markerContainer}>
                  <Ionicons name="car" size={24} color="#434fa8" />
                </View>
              </Marker>
            </MapView>
            
            {/* Map Controls */}
            <View style={styles.mapControls}>
              {/* Center/Reset Button */}
              <TouchableOpacity 
                style={styles.controlButton}
                onPress={() => {
                  if (mapRef && mapRef.current) {
                    mapRef.current.animateToRegion({
                      latitude: driverLocation.latitude,
                      longitude: driverLocation.longitude,
                      latitudeDelta: 0.005,
                      longitudeDelta: 0.005,
                    }, 1000);
                  }
                }}
              >
                <Ionicons name="locate" size={20} color="#434fa8" />
              </TouchableOpacity>
            </View>
          </View>

          {driverLocation.speed && driverLocation.speed > 0 ? (
            <View style={styles.speedContainer}>
              <Ionicons name="speedometer-outline" size={16} color="#007AFF" />
              <Text style={styles.speedText}>
                {Math.round((driverLocation.speed || 0) * 3.6)} km/h
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {eta ? (
        <View style={styles.etaContainer}>
          <Text style={styles.etaLabel}>
            {isLocationStale() ? "Last Known ETA" : "Estimated Arrival"}
          </Text>
          <Text style={styles.etaText}>
            {isLocationStale() 
              ? `${formatLastUpdate()} ETA was ${formatETA(eta.estimatedMinutes) || 'unknown'}. Driver location has not been updated.`
              : String(formatETA(eta.estimatedMinutes) || 'Calculating...')
            }
          </Text>
        </View>
      ) : null}

    </View>
    );
  } catch (renderError) {
    console.error('LiveLocationTracker render error:', renderError);
    return (
      <View style={[safeCompact ? styles.compactContainer : styles.container, styles.errorContainer]}>
        <Text style={styles.errorText}>{"Render Error: " + String(renderError.message || 'Unknown error')}</Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  closeButton: {
    padding: 4,
  },
  statusContainer: {
    marginBottom: 16,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  activeIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#28a745',
    marginRight: 8,
  },
  pausedIndicator: {
    backgroundColor: '#FF9500',
  },
  statusText: {
    fontSize: 16,
    color: '#28a745',
    fontWeight: '600',
  },
  pausedStatusText: {
    color: '#FF9500',
  },
  lastUpdateText: {
    fontSize: 14,
    color: '#666',
  },
  locationInfo: {
    marginTop: 12,
  },
  mapContainer: {
    height: 200,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 12,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  markerContainer: {
    backgroundColor: 'white',
    padding: 4,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#007AFF',
  },
  destinationMarkerContainer: {
    backgroundColor: 'white',
    padding: 4,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#FF9500',
  },
  coordinatesContainer: {
    marginBottom: 8,
  },
  coordinatesLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 2,
  },
  coordinatesGrid: {
    backgroundColor: '#f0f0f0',
    padding: 8,
    borderRadius: 6,
    marginTop: 4,
  },
  coordinateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  coordinateLabel: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  coordinateValue: {
    fontSize: 14,
    color: '#333',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontWeight: '600',
  },
  accuracyText: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  speedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  speedText: {
    fontSize: 14,
    color: '#007AFF',
    marginLeft: 4,
    fontWeight: '600',
  },
  etaContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#FF9500',
  },
  etaInfo: {
    marginLeft: 8,
    flex: 1,
  },
  etaText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FF9500',
    flexWrap: 'wrap',
  },
  distanceText: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  inactiveContainer: {
    alignItems: 'center',
    padding: 20,
  },
  inactiveText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 4,
  },
  inactiveSubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  pausedNote: {
    fontSize: 14,
    color: '#FF9500',
    textAlign: 'center',
  },
  headingText: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
  },
  compactContainer: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  errorContainer: {
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 4,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  pausedText: {
    color: '#FF9500',
    fontStyle: 'italic',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#666',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  viewMapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  viewMapButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  etaContainer: {
    backgroundColor: '#f0f7ff',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  etaLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
    marginBottom: 4,
  },
  etaText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '500',
  },
  centerButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  mapControls: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    flexDirection: 'column',
    gap: 8,
  },
  controlButton: {
    backgroundColor: '#fff',
    borderRadius: 25,
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  controlButtonDisabled: {
    backgroundColor: '#f5f5f5',
    opacity: 0.7,
  },

  updateInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  connectionIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  connectionDotActive: {
    backgroundColor: '#28a745',
  },
  connectionDotInactive: {
    backgroundColor: '#dc3545',
  },
  connectionText: {
    fontSize: 12,
    fontWeight: '500',
  },
  staleText: {
    color: '#FF9500', // Yellow/orange color for stale location
  },
}); 