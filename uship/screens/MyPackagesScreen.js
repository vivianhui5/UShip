import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, FlatList, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import OrderCard from '../components/OrderCard';
import LiveLocationTracker from '../components/LiveLocationTracker';
import ReviewSection from '../components/ReviewSection';
import { getUserOrders as getOrdersByCustomer, cancelOrder } from '../services/orderServiceNew';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatTime } from '../utils/dateUtils';
import { getCoordinatesWithCache } from '../utils/distanceUtilsNew';
import { formatVerificationCode } from '../utils/codeUtils';

export default function MyPackagesScreen({ navigation }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('active');
  const [expandedPackageId, setExpandedPackageId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [orderToCancel, setOrderToCancel] = useState(null);
  const { customerProfile } = useAuth();

  useEffect(() => {
    loadOrders();
  }, [customerProfile]);

  const loadOrders = async () => {
    try {
      if (!customerProfile?.id) {
        console.log('No customer profile available');
        setLoading(false);
        return;
      }

      console.log('Loading orders for customer:', customerProfile.id);
      const customerOrders = await getOrdersByCustomer(customerProfile.id);
      
      // Check and fix missing coordinates for existing orders
      const ordersWithCoords = await Promise.all(
        customerOrders.map(async (order) => {
          // If order already has coordinates, return as-is
          if (order.destinationCoords && order.destinationCoords.lat) {
            console.log('✅ Order', order.id, 'has coordinates:', order.destinationCoords);
            return order;
          }
          
          // If no coordinates, try to get them from the address
          if (order.destinationAddress) {
            console.log('🌍 Getting coordinates for order', order.id, 'destination:', order.destinationAddress);
            try {
              const cache = {};
              const setCacheCallback = () => {};
              const coords = await getCoordinatesWithCache(order.destinationAddress, cache, setCacheCallback);
              
              if (coords) {
                console.log('✅ Got coordinates for order', order.id, ':', coords);
                return {
                  ...order,
                  destinationCoords: coords
                };
              }
            } catch (error) {
              console.warn('⚠️ Could not get coordinates for order', order.id, ':', error);
            }
          }
          
          console.log('❌ Order', order.id, 'has no coordinates');
          return order;
        })
      );
      
      setOrders(ordersWithCoords);
    } catch (error) {
      console.error('Error loading orders:', error);
      Alert.alert('Error', 'Failed to load your packages');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadOrders();
    } catch (error) {
      console.error('Error refreshing orders:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return '#FFA500';
      case 'accepted':
        return '#28a745';
      case 'in_transit':
        return '#007AFF';
      case 'on-the-way':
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
      case 'on-the-way':
        return 'navigate-outline';
      case 'delivered':
        return 'checkmark-done-circle-outline';
      default:
        return 'help-circle-outline';
    }
  };

  const handleMessageDriver = async (order) => {
    if (!customerProfile?.id) {
      Alert.alert('Error', 'No customer profile available');
      return;
    }
    
    try {
      if (!order.acceptedBy && !order.driverId) {
        Alert.alert('Error', 'This order has not been accepted by a driver yet.');
        return;
      }

      const { createOrFindConversation } = await import('../services/messagingService');
      
      // Always use createOrFindConversation which will either find existing or create new
      const conversationId = await createOrFindConversation(
        customerProfile.id,
        order.acceptedBy?.driverId || order.driverId,
        {
          id: customerProfile.id,
          name: customerProfile.fullName || customerProfile.username,
          username: customerProfile.username,
          email: customerProfile.email
        },
        {
          id: order.acceptedBy?.driverId || order.driverId,
          name: order.acceptedBy?.driverName || order.driverName,
          username: order.acceptedBy?.driverName || order.driverName,
          email: order.acceptedBy?.driverEmail || order.driverEmail
        },
        order.id
      );

      if (!conversationId) {
        throw new Error('Failed to create or find conversation');
      }

      // Navigate to messaging screen with the conversation ID and force it to show the conversation
      const navParams = {
        conversationId: conversationId,
        orderId: order.id,
        driverId: order.acceptedBy?.driverId || order.driverId,
        driverName: order.acceptedBy?.driverName || order.driverName,
        // Add these parameters to match the conversation view state
        selectedConversationId: conversationId,
        selectedOrderId: order.id
      };
      
      console.log('🚀 Navigating to Messages with params:', navParams);
      navigation.navigate('Messages', navParams);
    } catch (error) {
      console.error('Error handling message to driver:', error);
      Alert.alert('Error', 'Failed to open conversation with driver. Please try again.');
    }
  };

  const handleCancelOrder = async (order) => {
    if (!customerProfile?.id) {
      Alert.alert('Error', 'No customer profile available');
      return;
    }

    // Set the order to cancel and show the modal
    setOrderToCancel(order);
    setShowCancelModal(true);
  };

  const confirmCancelOrder = async () => {
    if (!orderToCancel) return;

    try {
      // Call the cancel order function
      const { cancelOrder } = await import('../services/orderServiceNew');
      
      const result = await cancelOrder(orderToCancel.id);
      
      if (result.success) {
        // Update the order status to cancelled in local state
        setOrders(prevOrders => prevOrders.map(o => 
          o.id === orderToCancel.id 
            ? { ...o, status: 'cancelled', cancelledAt: new Date() }
            : o
        ));

        // If order has a driver, send cancellation message
        if (orderToCancel.driverId || orderToCancel.acceptedBy?.driverId) {
          try {
            const { createOrFindConversation, sendCompleteMessage } = await import('../services/messagingService');
            
            const driverId = orderToCancel.driverId || orderToCancel.acceptedBy.driverId;
            const driverName = orderToCancel.driverName || orderToCancel.acceptedBy.driverName;
            
            // Create or find conversation
            const conversationId = await createOrFindConversation(
              customerProfile.id,
              driverId,
              {
                id: customerProfile.id,
                name: customerProfile.fullName || customerProfile.username,
                username: customerProfile.username,
                email: customerProfile.email
              },
              {
                id: driverId,
                name: driverName,
                username: driverName,
                email: orderToCancel.acceptedBy?.driverEmail || orderToCancel.driverEmail
              },
              orderToCancel.id
            );

            // Send cancellation message
            await sendCompleteMessage({
              conversationId,
              senderId: customerProfile.id,
              senderName: customerProfile.fullName || customerProfile.username,
              message: `Order from start to end has been cancelled by the customer.`,
            }, conversationId);

            console.log('✅ Cancellation message sent to driver');
          } catch (messageError) {
            console.error('❌ Error sending cancellation message:', messageError);
            // Don't fail the entire cancellation if message fails
          }
        }
        
        // Show success message
        Alert.alert(
          'Order Cancelled',
          orderToCancel.driverId || orderToCancel.acceptedBy?.driverId 
            ? 'Order has been cancelled and the driver has been notified.'
            : 'Order has been cancelled successfully.'
        );
      } else {
        Alert.alert('Error', result.error || 'Failed to cancel order');
      }
    } catch (error) {
      console.error('Error cancelling order:', error);
      Alert.alert('Error', 'Failed to cancel order. Please try again.');
    } finally {
      // Close modal and reset
      setShowCancelModal(false);
      setOrderToCancel(null);
    }
  };

  const togglePackageExpansion = (packageId) => {
    setExpandedPackageId(expandedPackageId === packageId ? null : packageId);
  };

  const renderPackageItem = ({ item }) => {
    const isExpanded = expandedPackageId === item.id;
    const hasDriver = !!(item.acceptedBy?.driverName || item.driverName);
    const isOnTheWay = item.status === 'on-the-way';
    const isDelivered = item.status === 'delivered';
    
    return (
      <View style={styles.packageCard}>
        <TouchableOpacity 
          style={styles.packageHeader}
          onPress={() => togglePackageExpansion(item.id)}
          activeOpacity={0.7}
        >
          <View style={styles.statusContainer}>
            <Ionicons 
              name={getStatusIcon(item.status)} 
              size={20} 
              color={getStatusColor(item.status)} 
            />
            <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
              {item.status.replace('_', ' ').toUpperCase()}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.dateText}>
              {formatDate(item.createdAt)}
            </Text>
            <Ionicons 
              name={isExpanded ? "chevron-up" : "chevron-down"} 
              size={20} 
              color="#666" 
            />
          </View>
        </TouchableOpacity>
        
        {/* Review Section - Integrated above route details */}
        {isDelivered && item.driverId && (
          <View style={styles.reviewSection}>
            <ReviewSection 
              order={item}
              customerId={customerProfile?.id}
            />
          </View>
        )}
        
        <View style={styles.routeContainer}>
          <View style={styles.routePoint}>
            <Ionicons name="location" size={16} color="#434fa8" />
            <Text style={styles.addressText} numberOfLines={1}>
              {item.pickupAddress}
            </Text>
          </View>
          <View style={styles.routeLine} />
          <View style={styles.routePoint}>
            <Ionicons name="location" size={16} color="#28a745" />
            <Text style={styles.addressText} numberOfLines={1}>
              {item.destinationAddress}
            </Text>
          </View>
        </View>
        
        <View style={styles.packageDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Driver:</Text>
            <Text style={styles.detailValue}>
              {item.acceptedBy?.driverName || item.driverName || 'Not assigned'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Price:</Text>
            <Text style={styles.detailValue}>${item.bidPrice}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Verification Code:</Text>
            <Text style={[styles.detailValue, styles.verificationCodeText]}>
              {formatVerificationCode(item.verificationCode)}
            </Text>
          </View>
        </View>

        {/* Action Buttons - Always visible */}
        <View style={styles.actionButtonsContainer}>
          {/* Cancel Order Button - Only show for pending or accepted orders */}
          {(item.status === 'pending' || item.status === 'accepted') && (
            <TouchableOpacity 
              style={styles.cancelButton}
              onPress={() => handleCancelOrder(item)}
            >
              <Ionicons name="close-circle" size={20} color="#dc3545" />
              <Text style={styles.cancelButtonText}>Cancel Order</Text>
            </TouchableOpacity>
          )}

          {/* Message Driver Button - Only show if there's a driver */}
          {hasDriver && (
            <TouchableOpacity 
              style={styles.messageButton}
              onPress={() => handleMessageDriver(item)}
            >
              <Ionicons name="chatbubble" size={20} color="#434fa8" />
              <Text style={styles.messageButtonText}>Message Driver</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Expanded Details */}
        {isExpanded && (
          <View style={styles.expandedDetails}>
            <View style={styles.expandedSection}>
              <Text style={styles.expandedSectionTitle}>Package Information</Text>
              <View style={styles.expandedGrid}>
                <View style={styles.expandedItem}>
                  <Ionicons name="cube" size={20} color="#434fa8" />
                  <Text style={styles.expandedLabel}>Dimensions</Text>
                  <Text style={styles.expandedValue}>
                    {item.packageDimensions?.length || item.length || 0}" × {item.packageDimensions?.width || item.width || 0}" × {item.packageDimensions?.height || item.height || 0}"
                  </Text>
                </View>
                <View style={styles.expandedItem}>
                  <Ionicons name="barbell" size={20} color="#434fa8" />
                  <Text style={styles.expandedLabel}>Weight</Text>
                  <Text style={styles.expandedValue}>{item.packageWeight || item.weight || 0} lbs</Text>
                </View>

              </View>
            </View>

            {isOnTheWay && isExpanded && (
              <View style={styles.expandedSection}>
                <Text style={styles.expandedSectionTitle}>Live Tracking</Text>
                {(() => {
                  console.log('🎯 Checking destinationCoords for order', item.id, ':', JSON.stringify(item.destinationCoords, null, 2));
                  
                  if (!item.destinationCoords) {
                    console.log('❌ No destinationCoords at all');
                    return (
                      <View style={styles.noTrackingContainer}>
                        <Ionicons name="location" size={24} color="#666" />
                        <Text style={styles.noTrackingText}>
                          Location tracking unavailable - destination coordinates not found
                        </Text>
                      </View>
                    );
                  }
                  
                  const hasValidLat = item.destinationCoords.latitude || item.destinationCoords.lat;
                  const hasValidLon = item.destinationCoords.longitude || item.destinationCoords.lon;
                  
                  if (!hasValidLat || !hasValidLon) {
                    console.log('❌ Invalid coordinates - lat:', hasValidLat, 'lon:', hasValidLon);
                    return (
                      <View style={styles.noTrackingContainer}>
                        <Ionicons name="location" size={24} color="#666" />
                        <Text style={styles.noTrackingText}>
                          Location tracking unavailable - invalid coordinates
                        </Text>
                      </View>
                    );
                  }
                  
                  console.log('✅ Valid coordinates found, rendering LiveLocationTracker');
                  return (
                    <LiveLocationTracker
                      key={`tracker-${item.id}`}
                      orderId={item.id}
                      destinationCoords={item.destinationCoords}
                      compact={true}
                    />
                  );
                })()}
              </View>
            )}

            {item.deadline && (
              <View style={styles.expandedSection}>
                <Text style={styles.expandedSectionTitle}>Delivery Deadline</Text>
                <View style={styles.deadlineContainer}>
                  <Ionicons name="time" size={20} color="#434fa8" />
                  <Text style={styles.deadlineText}>
                    {formatDate(item.deadline)} at {formatTime(item.deadline)}
                  </Text>
                </View>
              </View>
            )}

            {item.notes && (
              <View style={styles.expandedSection}>
                <Text style={styles.expandedSectionTitle}>Notes</Text>
                <View style={styles.notesContainer}>
                  <Ionicons name="document-text" size={20} color="#434fa8" />
                  <Text style={styles.notesText}>{item.notes}</Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading your packages...</Text>
      </View>
    );
  }

  // Filter orders based on active tab
  const currentPackages = orders.filter(order => {
    if (activeTab === 'active') {
      return ['pending', 'accepted', 'picked-up', 'in_transit', 'on-the-way'].includes(order.status);
    } else if (activeTab === 'completed') {
      return order.status === 'delivered';
    }
    return false;
  });
  const isEmpty = currentPackages.length === 0;

  return (
    <View style={styles.container}>
      {/* Simple page title */}
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>My Packages</Text>
      </View>
      
      <View style={styles.tabBarWrapper}>
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'active' && styles.activeTab]}
            onPress={() => setActiveTab('active')}
          >
            <Text style={[styles.tabText, activeTab === 'active' && styles.activeTabText]}>
              Active ({orders.filter(o => ['pending', 'accepted', 'picked-up', 'in_transit', 'on-the-way'].includes(o.status)).length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'completed' && styles.activeTab]}
            onPress={() => setActiveTab('completed')}
          >
            <Text style={[styles.tabText, activeTab === 'completed' && styles.activeTabText]}>
              Delivered ({orders.filter(o => o.status === 'delivered').length})
            </Text>
          </TouchableOpacity>

        </View>
      </View>

      {isEmpty ? (
        <View style={styles.emptyContainer}>
          <Ionicons 
            name={activeTab === 'delivered' ? "checkmark-done-circle-outline" : "cube-outline"} 
            size={64} 
            color="#ccc" 
          />
          <Text style={styles.emptyText}>
            {activeTab === 'delivered' ? 'No delivered packages' : 'No active packages'}
          </Text>
          <Text style={styles.emptySubtext}>
            {activeTab === 'delivered' 
              ? 'Your delivered packages will appear here'
              : 'Your active delivery requests will appear here'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={currentPackages}
          renderItem={renderPackageItem}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Cancel Order Modal */}
      {showCancelModal && orderToCancel && (
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            setShowCancelModal(false);
            setOrderToCancel(null);
          }}
        >
          <TouchableOpacity 
            style={styles.modalContainer}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <TouchableOpacity 
              style={styles.modalCloseButton}
              onPress={() => {
                setShowCancelModal(false);
                setOrderToCancel(null);
              }}
            >
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
            
            <View style={styles.modalHeader}>
              <Ionicons name="warning" size={32} color="#dc3545" />
              <Text style={styles.modalTitle}>Cancel Order</Text>
            </View>
            
            <View style={styles.modalContent}>
              <Text style={styles.modalMessage}>
                Are you sure you want to cancel this order? This action cannot be undone.
              </Text>
              
              {orderToCancel.status === 'accepted' && (
                <View style={styles.feeWarning}>
                  <Ionicons name="information-circle" size={20} color="#FFA500" />
                  <Text style={styles.feeWarningText}>
                    A 10% cancellation fee will be charged for accepted orders.
                  </Text>
                </View>
              )}
            </View>
            
            <TouchableOpacity 
              style={styles.modalButtonPrimary}
              onPress={confirmCancelOrder}
            >
              <Text style={styles.modalButtonPrimaryText}>Cancel Order</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  listContainer: {
    padding: 16,
  },
  packageCard: {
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
  packageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  dateText: {
    fontSize: 12,
    color: '#666',
  },
  routeContainer: {
    marginBottom: 16,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  routeLine: {
    width: 2,
    height: 20,
    backgroundColor: '#e1e5e9',
    marginLeft: 7,
  },
  addressText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 8,
    flex: 1,
  },
  packageDetails: {
    borderTopWidth: 1,
    borderTopColor: '#e1e5e9',
    paddingTop: 12,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#666',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  verificationCodeText: {
    fontFamily: 'monospace', // Use monospace font for better code readability
    color: '#434fa8', // Brand color for emphasis
    fontWeight: '700',
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    marginTop: 8,
  },
  messageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
    marginLeft: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  expandedDetails: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e1e5e9',
  },
  expandedSection: {
    marginBottom: 16,
  },
  expandedSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  expandedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  expandedItem: {
    width: '50%',
    padding: 8,
    alignItems: 'center',
  },
  expandedLabel: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    marginBottom: 4,
  },
  expandedValue: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  deadlineContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
  },
  deadlineText: {
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tabBarWrapper: {
    marginHorizontal: 20,
    marginBottom: 16,
  },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  activeTab: {
    backgroundColor: '#434fa8',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  activeTabText: {
    color: '#fff',
  },
  noTrackingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  noTrackingText: {
    flex: 1,
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
    lineHeight: 20,
  },
  reviewSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    backgroundColor: 'transparent',
    borderRadius: 0,
    paddingHorizontal: 0,
    paddingBottom: 16,
    marginHorizontal: 0,
  },
  pageHeader: {
    paddingHorizontal: 26,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#f8f9fa',
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    flex: 1,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#dc3545',
    marginLeft: 8,
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    flex: 1,
  },
  messageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#434fa8',
    marginLeft: 8,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    margin: 20,
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    position: 'relative',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
    marginTop: 12,
  },
  modalContent: {
    marginBottom: 24,
  },
  modalMessage: {
    fontSize: 16,
    color: '#333',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 16,
  },
  feeWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#FFA500',
  },
  feeWarningText: {
    fontSize: 14,
    color: '#856404',
    marginLeft: 8,
    flex: 1,
    lineHeight: 20,
  },

  modalCloseButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 1,
    padding: 8,
  },
  modalButtonPrimary: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#dc3545',
    alignItems: 'center',
    marginTop: 16,
  },
  modalButtonPrimaryText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },

}); 