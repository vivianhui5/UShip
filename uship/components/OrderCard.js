import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { formatDate, formatDeadline } from '../utils/dateUtils';
import { getDeadlineUrgency } from '../utils/distanceUtils';
import { formatVerificationCode } from '../utils/codeUtils';
import ReviewSection from './ReviewSection';

const OrderCard = ({ 
  order, 
  onPress, 
  buttonText = "View Details",
  showDistance = false,
  customerId = null
}) => {
  const deadlineInfo = getDeadlineUrgency(order.deadline);

  return (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <Text style={styles.priceText}>${order.bidPrice}</Text>
        <View style={styles.headerRight}>
          <Text style={styles.verificationCodeText}>Code: {formatVerificationCode(order.verificationCode)}</Text>
          <Text style={styles.dateText}>Created: {formatDate(order.createdAt)}</Text>
        </View>
      </View>

      {/* Time Information */}
      {showDistance && order.extraTime !== undefined && order.extraTime < 999999 && (
        <View style={styles.timeSection}>
          <Text style={styles.timeLabel}>Extra Driving Time:</Text>
          <Text style={[styles.timeText, { 
            color: order.extraTime <= 15 ? '#28a745' : 
                  order.extraTime <= 30 ? '#FFA500' : '#dc3545' 
          }]}>
            +{Math.round(order.extraTime)} min
          </Text>
        </View>
      )}

      {/* Deadline Section */}
      {deadlineInfo && (
        <View style={styles.deadlineSection}>
          <Text style={styles.deadlineLabel}>Deadline:</Text>
          <Text style={[styles.deadlineText, { color: deadlineInfo.color }]}>
            {formatDeadline(order.deadline)} ({deadlineInfo.text})
          </Text>
        </View>
      )}
      
      <View style={styles.addressSection}>
        <Text style={styles.addressLabel}>Pickup:</Text>
        <Text style={styles.addressText}>{order.pickupAddress}</Text>
        {order.pickupCoords && (
          <Text style={styles.coordinateText}>
            📍 {order.pickupCoords.lat.toFixed(6)}, {order.pickupCoords.lon.toFixed(6)}
          </Text>
        )}
      </View>
      
      <View style={styles.addressSection}>
        <Text style={styles.addressLabel}>Destination:</Text>
        <Text style={styles.addressText}>{order.destinationAddress}</Text>
        {order.destinationCoords && (
          <Text style={styles.coordinateText}>
            📍 {order.destinationCoords.lat.toFixed(6)}, {order.destinationCoords.lon.toFixed(6)}
          </Text>
        )}
      </View>
      
      <View style={styles.packageInfo}>
        <Text style={styles.packageLabel}>Package:</Text>
        <Text style={styles.dimensionsText}>
          <Text style={styles.highlightedNumbers}>
            {order.packageDimensions?.length || order.length || 0}" × {order.packageDimensions?.width || order.width || 0}" × {order.packageDimensions?.height || order.height || 0}" • {order.packageWeight || order.weight || 0} lbs
          </Text>
        </Text>
      </View>

      <View style={styles.customerInfo}>
        <Text style={styles.customerLabel}>Customer:</Text>
        <Text style={styles.customerText}>{order.customerName || order.userName || 'Unknown Customer'}</Text>
      </View>

      {order.notes && (
        <View style={styles.notesSection}>
          <Text style={styles.notesLabel}>Notes:</Text>
          <Text style={styles.notesText}>{order.notes}</Text>
        </View>
      )}

      {/* Review Section - Only show for delivered orders with driver and customerId */}
      {customerId && order.driverId && (order.status === 'delivered' || order.status === 'completed') && (
        <ReviewSection 
          order={order}
          customerId={customerId}
        />
      )}

      <TouchableOpacity
        style={styles.actionButton}
        onPress={() => onPress(order)}
      >
        <Text style={styles.actionButtonText}>{buttonText}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  orderCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerRight: {
    alignItems: 'flex-end',
  },
  verificationCodeText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#434fa8',
    marginBottom: 4,
    fontFamily: 'monospace', // Use monospace font for better code readability
  },
  priceText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#007AFF',
  },
  dateText: {
    fontSize: 12,
    color: '#666',
  },
  addressSection: {
    marginBottom: 8,
  },
  addressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 2,
  },
  addressText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  packageInfo: {
    marginVertical: 8,
    padding: 8,
    backgroundColor: '#f8f9fa',
    borderRadius: 6,
  },
  packageLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 2,
  },
  dimensionsText: {
    fontSize: 12,
    color: '#666',
  },
  highlightedNumbers: {
    fontSize: 12,
    color: '#666',
    backgroundColor: '#ffff99',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  customerInfo: {
    marginVertical: 4,
  },
  customerLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  customerText: {
    fontSize: 14,
    color: '#333',
  },
  notesSection: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#fff3cd',
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#ffc107',
  },
  notesLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#856404',
    marginBottom: 2,
  },
  notesText: {
    fontSize: 13,
    color: '#856404',
    fontStyle: 'italic',
  },
  deadlineSection: {
    marginBottom: 8,
  },
  deadlineLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 2,
  },
  deadlineText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  timeSection: {
    marginBottom: 8,
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 2,
  },
  timeText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  actionButton: {
    backgroundColor: '#28a745',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  coordinateText: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
});

export default OrderCard; 