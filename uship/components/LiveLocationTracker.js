import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity, Platform, Dimensions, TouchableWithoutFeedback, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { subscribeToDriverLocation, getEstimatedArrivalTime, calculateDistance } from '../services/locationService';
import { onSnapshot } from 'firebase/firestore';

export default function LiveLocationTracker({ orderId, destinationCoords, onClose, compact = false, isPaused = false }) {
  const [driverLocation, setDriverLocation] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [eta, setEta] = useState(null);
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!orderId) {
      // If no orderId, wait for actual driver location before showing anything
      return;
    }

    console.log('Starting location tracking for order:', orderId);
    
    // Subscribe to driver location updates
    const unsubscribe = subscribeToDriverLocation(orderId, (location, paused = false) => {
      if (location) {
        setDriverLocation(location);
        setLastUpdate(location.timestamp ? new Date(location.timestamp) : new Date());
        setIsActive(true);
        
        // Calculate ETA from driver location to real destination coordinates
        if (destinationCoords && (destinationCoords.latitude || destinationCoords.lat) && (destinationCoords.longitude || destinationCoords.lon)) {
          // Normalize coordinate format for the calculation
          const normalizedDestination = {
            latitude: destinationCoords.latitude || destinationCoords.lat,
            longitude: destinationCoords.longitude || destinationCoords.lon
          };
          
          const etaInfo = getEstimatedArrivalTime(location, normalizedDestination);
          setEta(etaInfo);
        } else {
          setEta(null);
        }
      }
    });

    return () => {
      console.log('Cleaning up location subscription');
      unsubscribe();
    };
  }, [orderId, destinationCoords]);

  const formatETA = (minutes) => {
    if (minutes < 60) {
      return `${minutes} minutes`;
    } else {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      if (remainingMinutes === 0) {
        return `${hours} hour${hours > 1 ? 's' : ''}`;
      } else {
        return `${hours} hour${hours > 1 ? 's' : ''} ${remainingMinutes} minute${remainingMinutes > 1 ? 's' : ''}`;
      }
    }
  };

  const formatLastUpdate = () => {
    if (!lastUpdate) return 'Never';
    const now = new Date();
    const diffInSeconds = Math.floor((now - lastUpdate) / 1000);
    
    if (diffInSeconds < 60) {
      return `${diffInSeconds} seconds ago`;
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    } else {
      const hours = Math.floor(diffInSeconds / 3600);
      return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    }
  };

  const handleMapPress = () => {
    return;
  };

  if (error) {
    return (
      <View style={[compact ? styles.compactContainer : styles.container, styles.errorContainer]}>
        <Text style={styles.errorText}>Error: {error}</Text>
      </View>
    );
  }

  if (!driverLocation) {
    return (
      <View style={[compact ? styles.compactContainer : styles.container, styles.loadingContainer]}>
        <Text style={styles.loadingText}>Loading location...</Text>
      </View>
    );
  }

  return (
    <View style={compact ? styles.compactContainer : styles.container}>
      <View style={styles.header}>
        <Ionicons name="location-outline" size={24} color="#666" />
        <Text style={styles.title}>Live Location Tracking</Text>
        {onClose && (
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#666" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.statusContainer}>
        <View style={styles.statusIndicator}>
          <View style={[styles.activeIndicator, isPaused && styles.pausedIndicator]} />
          <Text style={[styles.statusText, isPaused && styles.pausedStatusText]}>
            {isPaused ? 'Location sharing paused' : 
             lastUpdate && (new Date() - lastUpdate) > 600000 ? 
             'Driver location may be paused' : 
             'Driver location is being tracked'}
          </Text>
        </View>
        <Text style={styles.lastUpdateText}>Last update: {formatLastUpdate()}</Text>
        {isPaused && (
          <Text style={styles.pausedNote}>
            The driver has temporarily paused location sharing. Tracking will resume shortly.
          </Text>
        )}
      </View>

      {driverLocation && (
        <Pressable 
          style={styles.locationInfo}
          onPress={() => {}}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
        >
          <View style={styles.mapContainer}>
            <MapView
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
              onPress={handleMapPress}
              onPanDrag={handleMapPress}
              onRegionChange={handleMapPress}
              onRegionChangeComplete={handleMapPress}
              onPoiClick={handleMapPress}
              onMarkerPress={handleMapPress}
              onCalloutPress={handleMapPress}
              onLongPress={handleMapPress}
              moveOnMarkerPress={false}
              tracksViewChanges={false}
            >
              <Marker
                coordinate={{
                  latitude: driverLocation.latitude,
                  longitude: driverLocation.longitude,
                }}
                title="Driver Location"
                description={`Last updated: ${formatLastUpdate()}`}
                anchor={{ x: 0.5, y: 0.5 }}
              >
                <View style={styles.markerContainer}>
                  <Ionicons name="location" size={24} color="#007AFF" />
                </View>
              </Marker>
              
              {destinationCoords && (
                <Marker
                  coordinate={{
                    latitude: destinationCoords.latitude || destinationCoords.lat,
                    longitude: destinationCoords.longitude || destinationCoords.lon,
                  }}
                  title="Destination"
                  anchor={{ x: 0.5, y: 1.0 }}
                >
                  <View style={styles.destinationMarkerContainer}>
                    <Ionicons name="flag" size={24} color="#FF9500" />
                  </View>
                </Marker>
              )}
            </MapView>
          </View>

          <View style={styles.coordinatesContainer}>
            <Text style={styles.coordinatesLabel}>Driver Location:</Text>
            <View style={styles.coordinatesGrid}>
              <View style={styles.coordinateRow}>
                <Text style={styles.coordinateLabel}>Latitude:</Text>
                <Text style={styles.coordinateValue}>
                  {driverLocation.latitude.toFixed(8)}°
                </Text>
              </View>
              <View style={styles.coordinateRow}>
                <Text style={styles.coordinateLabel}>Longitude:</Text>
                <Text style={styles.coordinateValue}>
                  {driverLocation.longitude.toFixed(8)}°
                </Text>
              </View>
            </View>
            {driverLocation.accuracy && (
              <Text style={styles.accuracyText}>
                Accuracy: ±{Math.round(driverLocation.accuracy)}m
              </Text>
            )}
            {driverLocation.heading !== undefined && (
              <Text style={styles.headingText}>
                Heading: {Math.round(driverLocation.heading)}°
              </Text>
            )}
          </View>

          {driverLocation.speed && driverLocation.speed > 0 && (
            <View style={styles.speedContainer}>
              <Ionicons name="speedometer-outline" size={16} color="#007AFF" />
              <Text style={styles.speedText}>
                {Math.round(driverLocation.speed * 3.6)} km/h
              </Text>
            </View>
          )}
        </Pressable>
      )}

      {eta && (
        <View style={styles.etaContainer}>
          <Ionicons name="time-outline" size={20} color="#FF9500" />
          <View style={styles.etaInfo}>
            <Text style={styles.etaText} numberOfLines={2}>
              Estimated arrival: {formatETA(eta.estimatedMinutes)}
            </Text>
            <Text style={styles.distanceText}>
              Distance: {eta.distance.toFixed(1)} km
            </Text>
          </View>
        </View>
      )}
    </View>
  );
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
}); 