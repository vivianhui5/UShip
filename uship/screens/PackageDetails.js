import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  TextInput,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import { formatDate, formatTime } from '../utils/dateUtils';

export default function PackageDetails({ route, navigation }) {
  const { package: packageData } = route.params;
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsPosition, setSuggestionsPosition] = useState({ top: 0, left: 0 });

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return '#FFA500';
      case 'accepted':
        return '#28a745';
      case 'in_transit':
        return '#007AFF';
      case 'delivered':
        return '#6c757d';
      default:
        return '#6c757d';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending':
        return 'time-outline';
      case 'accepted':
        return 'checkmark-circle-outline';
      case 'in_transit':
        return 'car-outline';
      case 'delivered':
        return 'checkmark-done-circle-outline';
      default:
        return 'help-circle-outline';
    }
  };

  const handleMessageDriver = () => {
    if (packageData.status === 'accepted' && packageData.driverId) {
      navigation.navigate('Messages', {
        conversationId: packageData.conversationId,
        orderId: packageData.id,
        driverId: packageData.driverId,
        driverName: packageData.driverName,
        conversation: packageData.conversation
      });
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.content}>
        <ScreenHeader
          title="Package Details"
          subtitle="View your package information"
          showBackButton
        />
        {/* Status Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <Ionicons 
              name={getStatusIcon(packageData.status)} 
              size={24} 
              color={getStatusColor(packageData.status)} 
            />
            <Text style={[styles.statusText, { color: getStatusColor(packageData.status) }]}>
              {packageData.status.replace('_', ' ').toUpperCase()}
            </Text>
          </View>
          <Text style={styles.dateText}>
            Created on {formatDate(packageData.createdAt)}
          </Text>
        </View>

        {/* Route Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Route Information</Text>
          <View style={styles.routeContainer}>
            <View style={styles.routePoint}>
              <View style={styles.routeIcon}>
                <Ionicons name="location" size={20} color="#007AFF" />
              </View>
              <View style={styles.routeDetails}>
                <Text style={styles.routeLabel}>Pickup Location</Text>
                <Text style={styles.routeAddress}>{packageData.pickupAddress}</Text>
              </View>
            </View>
            <View style={styles.routeLine} />
            <View style={styles.routePoint}>
              <View style={styles.routeIcon}>
                <Ionicons name="location" size={20} color="#28a745" />
              </View>
              <View style={styles.routeDetails}>
                <Text style={styles.routeLabel}>Delivery Location</Text>
                <Text style={styles.routeAddress}>{packageData.destinationAddress}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Package Details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Package Details</Text>
          <View style={styles.detailsGrid}>
            <View style={styles.detailItem}>
              <Ionicons name="cube-outline" size={24} color="#666" />
              <Text style={styles.detailLabel}>Dimensions</Text>
              <Text style={styles.detailValue}>
                {packageData.packageDimensions?.length || packageData.length || 0}" × {packageData.packageDimensions?.width || packageData.width || 0}" × {packageData.packageDimensions?.height || packageData.height || 0}"
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Ionicons name="barbell-outline" size={24} color="#666" />
              <Text style={styles.detailLabel}>Weight</Text>
              <Text style={styles.detailValue}>{packageData.packageWeight || packageData.weight || 0} lbs</Text>
            </View>
            <View style={styles.detailItem}>
              <Ionicons name="cash-outline" size={24} color="#666" />
              <Text style={styles.detailLabel}>Price</Text>
              <Text style={styles.detailValue}>${packageData.bidPrice}</Text>
            </View>
            {packageData.deadline && (
              <View style={styles.detailItem}>
                <Ionicons name="time-outline" size={24} color="#666" />
                <Text style={styles.detailLabel}>Deadline</Text>
                <Text style={styles.detailValue}>
                  {formatDate(packageData.deadline)}
                </Text>
                <Text style={styles.detailSubtext}>
                  {formatTime(packageData.deadline)}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Notes */}
        {packageData.notes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <View style={styles.notesContainer}>
              <Ionicons name="document-text-outline" size={20} color="#666" />
              <Text style={styles.notesText}>{packageData.notes}</Text>
            </View>
          </View>
        )}

        {/* Driver Information */}
        {packageData.status === 'accepted' && packageData.driverId && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Driver Information</Text>
            <View style={styles.driverCard}>
              <View style={styles.driverInfo}>
                <Ionicons name="person-circle-outline" size={40} color="#007AFF" />
                <View style={styles.driverDetails}>
                  <Text style={styles.driverName}>{packageData.driverName}</Text>
                  <Text style={styles.driverId}>ID: {packageData.driverId}</Text>
                </View>
              </View>
              <TouchableOpacity 
                style={styles.messageButton}
                onPress={handleMessageDriver}
              >
                <Ionicons name="chatbubble-outline" size={20} color="#007AFF" />
                <Text style={styles.messageButtonText}>Message Driver</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Address Suggestions Overlay */}
      {showSuggestions && (
        <View style={[styles.suggestionsContainer, { top: suggestionsPosition.top, left: suggestionsPosition.left }]}>
          <FlatList
            data={suggestions}
            keyExtractor={(item) => item.place_id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.suggestionItem}
                onPress={() => {
                  // Handle suggestion selection
                  setShowSuggestions(false);
                }}
              >
                <Text style={styles.suggestionText}>{item.description}</Text>
              </TouchableOpacity>
            )}
            style={styles.suggestionsList}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusText: {
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  dateText: {
    fontSize: 14,
    color: '#666',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
    color: '#333',
  },
  routeContainer: {
    marginBottom: 8,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  routeIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f8f9fa',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  routeDetails: {
    flex: 1,
  },
  routeLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  routeAddress: {
    fontSize: 16,
    color: '#333',
  },
  routeLine: {
    width: 2,
    height: 24,
    backgroundColor: '#e1e5e9',
    marginLeft: 15,
    marginBottom: 16,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  detailItem: {
    width: '50%',
    padding: 8,
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  detailSubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  notesContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
  },
  notesText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
    lineHeight: 24,
  },
  driverCard: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 16,
  },
  driverInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  driverDetails: {
    marginLeft: 12,
  },
  driverName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  driverId: {
    fontSize: 14,
    color: '#666',
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  messageButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    marginLeft: 8,
  },
  suggestionsContainer: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
    zIndex: 1000,
    maxHeight: 200,
    width: '90%',
    alignSelf: 'center',
  },
  suggestionsList: {
    maxHeight: 200,
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  suggestionText: {
    fontSize: 14,
    color: '#333',
  },
}); 