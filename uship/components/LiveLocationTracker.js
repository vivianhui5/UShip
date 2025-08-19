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

  useEffect(() => {
    if (!safeOrderId) {
      return;
    }

    const unsubscribe = subscribeToDriverLocation(safeOrderId, async (location, paused = false) => {
      if (location) {
        console.log('Received driver location:', {
          latitude: location.latitude,
          longitude: location.longitude,
          timestamp: location.timestamp
        });
        
        // Store location directly like the working driver app
        setDriverLocation(location);
        setLastUpdate(new Date());
        setIsActive(true);
        
        // Calculate ETA like the working version
        if (destinationCoords && (destinationCoords.latitude || destinationCoords.lat) && (destinationCoords.longitude || destinationCoords.lon)) {
          const normalizedDestination = {
            latitude: destinationCoords.latitude || destinationCoords.lat,
            longitude: destinationCoords.longitude || destinationCoords.lon
          };
          
          try {
            console.log('🚗 Calculating ETA using Google Maps...');
            const etaInfo = await getEstimatedArrivalTime(location, normalizedDestination);
            setEta(etaInfo);
            console.log('✅ ETA calculated:', etaInfo);
          } catch (error) {
            console.error('❌ Error calculating ETA:', error);
            setEta(null);
          }
        } else {
          setEta(null);
        }
      }
    });

    return () => {
      setIsMounted(false);
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [safeOrderId]);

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
        return 'Never';
      }
      const now = new Date();
      const diffInSeconds = Math.floor((now - lastUpdate) / 1000);
      
      if (isNaN(diffInSeconds) || diffInSeconds < 0) {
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
        <Text style={styles.title}>{"Live Location Tracking"}</Text>
        {onClose ? (
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#666" />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.statusContainer}>
        <View style={styles.statusIndicator}>
          <View style={[styles.activeIndicator, safePaused ? styles.pausedIndicator : null]} />
          <Text style={[styles.statusText, safePaused ? styles.pausedStatusText : null]}>
            {safePaused ? "Location sharing paused" : "Driver location is being tracked"}
          </Text>
        </View>
        <Text style={styles.lastUpdateText}>
          {"Last update: " + String(formatLastUpdate() || 'Never')}
        </Text>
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
            
            {/* Center/Reset Button */}
            <TouchableOpacity 
              style={styles.centerButton}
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
          <Text style={styles.etaLabel}>{"Estimated Arrival"}</Text>
          <Text style={styles.etaText}>
            {String(formatETA(eta.estimatedMinutes) || 'Calculating...')}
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
}); 