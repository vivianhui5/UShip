import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const getCarrierIcon = (provider, service) => {
  if (provider === 'UPS') {
    if (service.toLowerCase().includes('next day')) return 'flash-outline';
    if (service.toLowerCase().includes('ground')) return 'car-outline';
    return 'cube-outline';
  }
  if (provider === 'FedEx') {
    if (service.toLowerCase().includes('overnight')) return 'flash-outline';
    if (service.toLowerCase().includes('ground')) return 'car-outline';
    return 'airplane-outline';
  }
  return 'cube-outline';
};

const getServiceColor = (service) => {
  if (service.toLowerCase().includes('next day') || service.toLowerCase().includes('overnight')) {
    return '#FF3B30'; // Red for express
  }
  if (service.toLowerCase().includes('ground')) {
    return '#34C759'; // Green for ground
  }
  return '#007AFF'; // Blue for standard
};

const getDeliveryTime = (provider, service) => {
  const serviceLower = service.toLowerCase();
  
  if (provider === 'UPS') {
    if (serviceLower.includes('next day air early')) return '8:30 AM';
    if (serviceLower.includes('next day air saver')) return 'End of day';
    if (serviceLower.includes('ground')) return '1-5 days';
  }
  
  if (provider === 'FedEx') {
    if (serviceLower.includes('overnight')) return '8:30 AM';
    if (serviceLower.includes('ground')) return '1-5 days';
  }

  return 'Varies';
};

const formatServiceName = (service) => {
  return service
    .replace(/_/g, ' ')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
};

const ShippingEstimates = ({ estimates, loading }) => {
  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>For Your Reference</Text>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#007AFF" />
          <Text style={styles.loadingText}>Calculating estimates...</Text>
        </View>
      </View>
    );
  }

  if (!estimates || estimates.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>For Your Reference</Text>
        <Text style={styles.noEstimatesText}>
          Enter package details to see carrier estimates
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>For Your Reference</Text>
      <View style={styles.estimatesList}>
        {estimates.map((estimate, index) => (
          <View key={index} style={styles.estimateItem}>
            <View style={styles.carrierInfo}>
              <Ionicons 
                name={getCarrierIcon(estimate.provider, estimate.service)} 
                size={20} 
                color={getServiceColor(estimate.service)} 
              />
              <View style={styles.serviceInfo}>
                <Text style={styles.serviceName}>
                  {formatServiceName(estimate.service)}
                </Text>
                <Text style={styles.deliveryTime}>
                  {getDeliveryTime(estimate.provider, estimate.service)}
                </Text>
              </View>
            </View>
            <Text style={styles.price}>
              ${parseFloat(estimate.price).toFixed(2)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  title: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
    marginBottom: 12,
  },
  estimatesList: {
    gap: 8,
  },
  estimateItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  carrierInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  serviceInfo: {
    gap: 2,
  },
  serviceName: {
    fontSize: 13,
    color: '#333',
  },
  deliveryTime: {
    fontSize: 12,
    color: '#666',
  },
  price: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
  },
  noEstimatesText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    padding: 12,
  },
});

export default ShippingEstimates; 