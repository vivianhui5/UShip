import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  Alert,
  RefreshControl,
  ScrollView,
  TouchableOpacity
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ScreenHeader from '../components/ScreenHeader';
import AddressInput from '../components/AddressInput';
import NegotiationModal from '../components/NegotiationModal';
import OrderCard from '../components/OrderCard';
import { formatDate, formatDeadline } from '../utils/dateUtils';
import { calculateOrderDistances } from '../utils/distanceUtils';
import { sendCompleteMessage, createOrFindConversation } from '../services/messagingService';
import { acceptOrder } from '../services/orderService';

export default function DeliveryScreen() {
  const [availableOrders, setAvailableOrders] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Negotiation modal states
  const [showNegotiationModal, setShowNegotiationModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  
  // Route-based ranking states
  const [userStart, setUserStart] = useState('');
  const [userDestination, setUserDestination] = useState('');
  const [selectedStart, setSelectedStart] = useState(null);
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [ordersWithDistance, setOrdersWithDistance] = useState([]);
  const [loadingDistances, setLoadingDistances] = useState(false);
  
  // Cache for coordinates to avoid repeated API calls
  const [coordinateCache, setCoordinateCache] = useState({});
  
  // Collapsible route section state
  const [isRouteExpanded, setIsRouteExpanded] = useState(true);

  useEffect(() => {
    loadCurrentUser();
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadAvailableOrders();
    }
  }, [currentUser]);

  // Calculate distances and rank orders when start/destination changes
  useEffect(() => {
    if (selectedStart && selectedDestination && availableOrders.length > 0) {
      handleCalculateDistances();
    } else {
      setOrdersWithDistance(availableOrders);
    }
  }, [selectedStart, selectedDestination, availableOrders]);

  const loadCurrentUser = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('currentUser');
      if (userDataString) {
        setCurrentUser(JSON.parse(userDataString));
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const loadAvailableOrders = async () => {
    try {
      const { db } = await import('../config/firebase');
      const { collection, query, where, getDocs } = await import('firebase/firestore');

      // Get all pending orders with empty 'accepted' field
      const ordersRef = collection(db, 'orders');
      const q = query(
        ordersRef,
        where('status', '==', 'pending'),
        where('accepted', '==', '')
      );

      const querySnapshot = await getDocs(q);
      const orders = [];
      const now = new Date();
      
      querySnapshot.forEach((doc) => {
        const orderData = doc.data();
        
        // Filter out orders created by current user
        if (orderData.userId !== currentUser.id) {
          // Check if order has expired (deadline passed)
          if (orderData.deadline) {
            const deadlineDate = new Date(orderData.deadline);
            // Only include orders that haven't expired
            if (deadlineDate > now) {
              orders.push({
                id: doc.id,
                ...orderData,
              });
            }
          } else {
            // Include orders without deadline for backward compatibility
            orders.push({
              id: doc.id,
              ...orderData,
            });
          }
        }
      });

      // Sort by deadline (most urgent first) then by creation date
      orders.sort((a, b) => {
        // Orders with deadlines come first
        if (a.deadline && !b.deadline) return -1;
        if (!a.deadline && b.deadline) return 1;
        
        // Both have deadlines, sort by deadline
        if (a.deadline && b.deadline) {
          const deadlineA = new Date(a.deadline);
          const deadlineB = new Date(b.deadline);
          return deadlineA - deadlineB; // Most urgent first
        }
        
        // Neither has deadline, sort by creation date (newest first)
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt);
        return dateB - dateA;
      });

      setAvailableOrders(orders);
    } catch (error) {
      console.error('Error loading orders:', error);
      Alert.alert('Error', 'Failed to load available orders');
    }
    setLoading(false);
    setRefreshing(false);
  };

  const handleCalculateDistances = async () => {
    if (!selectedStart || !selectedDestination) return;
    
    setLoadingDistances(true);
    
    try {
      const ordersWithDistanceData = await calculateOrderDistances(
        availableOrders,
        selectedStart,
        selectedDestination,
        coordinateCache,
        setCoordinateCache
      );
      
      setOrdersWithDistance(ordersWithDistanceData);
    } catch (error) {
      console.error('Error calculating order distances:', error);
      setOrdersWithDistance(availableOrders);
    }
    
    setLoadingDistances(false);
  };

  const handleStartAddressSelect = (address) => {
    setUserStart(address.display_name);
    setSelectedStart(address);
  };

  const handleDestinationAddressSelect = (address) => {
    setUserDestination(address.display_name);
    setSelectedDestination(address);
  };

  const handleNegotiateOrder = (order) => {
    setSelectedOrder(order);
    setShowNegotiationModal(true);
  };

  const handleNegotiationSubmit = async (negotiationData) => {
    try {
      if (negotiationData.negotiationType === 'accept') {
        // Accept as-is
        await handleAcceptOrder(selectedOrder);
      } else {
        // Send negotiation message
        await sendNegotiationMessage(selectedOrder, negotiationData);
        Alert.alert('Success', 'Your negotiation proposal has been sent to the customer!');
      }
      
      setShowNegotiationModal(false);
    } catch (error) {
      console.error('Error handling negotiation:', error);
      Alert.alert('Error', 'Failed to process negotiation');
    }
  };

  const sendNegotiationMessage = async (order, proposalData) => {
    try {
      // Create or find conversation between driver and customer
      const conversationId = await createOrFindConversation(
        order.userId,
        currentUser.id,
        {
          name: order.userName,
          email: order.userEmail
        },
        {
          name: currentUser.username,
          email: currentUser.email
        },
        order.id
      );

      // Create negotiation message
      const hasChanges = 
        proposalData.pickupAddress !== order.pickupAddress ||
        proposalData.destinationAddress !== order.destinationAddress ||
        proposalData.proposedPrice !== order.bidPrice;

      const messageText = hasChanges 
        ? `💼 Counter-offer for Order #${order.id.slice(-6)}:\n\n` +
          `Pickup: ${proposalData.pickupAddress}\n` +
          `Destination: ${proposalData.destinationAddress}\n` +
          `Price: $${proposalData.proposedPrice}\n\n` +
          `Do you accept these terms?`
        : `✅ I accept your order #${order.id.slice(-6)} as-is for $${order.bidPrice}`;

      // Send negotiation message
      const messageData = {
        conversationId: conversationId,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: messageText,
        messageType: 'negotiation',
        negotiationData: {
          orderId: order.id,
          pickupAddress: proposalData.pickupAddress,
          destinationAddress: proposalData.destinationAddress,
          proposedPrice: proposalData.proposedPrice,
          driverInfo: {
            driverId: currentUser.id,
            driverName: currentUser.username,
            driverEmail: currentUser.email,
            driverPhone: currentUser.phoneNumber
          },
          status: 'pending'
        }
      };

      await sendCompleteMessage(messageData, conversationId);
    } catch (error) {
      console.error('Error sending negotiation message:', error);
      throw error;
    }
  };

  const handleAcceptOrder = async (order) => {
    try {
      const driverInfo = {
        driverId: currentUser.id,
        driverName: currentUser.username,
        driverEmail: currentUser.email,
        driverPhone: currentUser.phoneNumber
      };

      // Accept the order
      await acceptOrder(order.id, driverInfo);

      // Create conversation between customer and driver
      try {
        const conversationId = await createConversationForOrder(
          order.id,
          {
            userId: order.userId,
            userName: order.userName,
            userEmail: order.userEmail,
            pickupAddress: order.pickupAddress,
            destinationAddress: order.destinationAddress
          },
          driverInfo
        );

        Alert.alert(
          'Success!', 
          'Order accepted successfully!\n\nA conversation has been created with the customer. Check the Messages tab to coordinate pickup and delivery.',
          [
            { text: 'View Messages', onPress: () => {} },
            { text: 'OK', style: 'default' }
          ]
        );
      } catch (conversationError) {
        console.error('Error creating conversation:', conversationError);
        Alert.alert(
          'Order Accepted!', 
          'Order accepted successfully! You can contact the customer manually if needed.'
        );
      }
      
      // Refresh the list to remove the accepted order
      loadAvailableOrders();

    } catch (error) {
      console.error('Error accepting order:', error);
      Alert.alert('Error', 'Failed to accept order. Please try again.');
    }
  };

  // Import createConversationForOrder function
  const createConversationForOrder = async (orderId, customer, driver) => {
    try {
      const conversationId = await createOrFindConversation(
        customer.userId, 
        driver.driverId, 
        {
          name: customer.userName,
          username: customer.userName,
          email: customer.userEmail
        },
        {
          name: driver.driverName,
          username: driver.driverName,
          email: driver.driverEmail
        },
        orderId
      );

      // Add initial message from the driver who accepted
      const messageData = {
        conversationId: conversationId,
        senderId: driver.driverId,
        senderName: driver.driverName,
        message: `Hi! I've accepted your delivery order and will handle the pickup from ${customer.pickupAddress} to ${customer.destinationAddress}. Let me know when you're ready!`,
      };

      await sendCompleteMessage(messageData, conversationId);

      return conversationId;
    } catch (error) {
      console.error('Error creating conversation:', error);
      throw error;
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadAvailableOrders();
  };

  const renderOrderItem = ({ item: order }) => (
    <OrderCard
      order={order}
      onPress={handleNegotiateOrder}
      buttonText="Make Offer"
      showDistance={selectedStart && selectedDestination}
    />
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading available orders...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Fulfill A Delivery Request" subtitle = "Enter your start and end locations to see delivery requests ranked by route convenience."/>
      
      {/* Collapsible Route Section */}
      <View style={styles.routeSection}>
        <TouchableOpacity 
          style={styles.routeHeader}
          onPress={() => setIsRouteExpanded(!isRouteExpanded)}
        >
          <Text style={styles.routeSectionTitle}>Your Route </Text>
          <Text style={styles.arrow}>
            {isRouteExpanded ? '▼' : '▶'}
          </Text>
        </TouchableOpacity>
        
        {isRouteExpanded && (
          <View style={styles.routeContent}>
            <Text style={styles.routeSubtitle}>Enter your start and end locations to see delivery requests ranked by route convenience.</Text>
            
            <AddressInput
              label="From:"
              placeholder="Where are you starting from?"
              value={userStart}
              onChangeText={setUserStart}
              onSelectAddress={handleStartAddressSelect}
              style={styles.addressInput}
            />

            <AddressInput
              label="To:"
              placeholder="Where are you going?"
              value={userDestination}
              onChangeText={setUserDestination}
              onSelectAddress={handleDestinationAddressSelect}
              style={styles.addressInput}
            />

            {loadingDistances && (
              <Text style={styles.calculatingText}>📍 Calculating distances...</Text>
            )}
          </View>
        )}

        {selectedStart && selectedDestination && !loadingDistances && (
          <Text style={styles.routeSetText}>✅ Orders ranked by convenience for your route</Text>
        )}
      </View>
      
      {ordersWithDistance.length === 0 ? (
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={styles.emptyContainer}
        >
          <Text style={styles.emptyText}>No available orders at the moment</Text>
          <Text style={styles.emptySubtext}>Pull down to refresh</Text>
        </ScrollView>
      ) : (
        <FlatList
          data={ordersWithDistance}
          keyExtractor={(item) => item.id}
          renderItem={renderOrderItem}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          style={styles.ordersList}
        />
      )}

      {/* Negotiation Modal */}
      <NegotiationModal
        visible={showNegotiationModal}
        onClose={() => setShowNegotiationModal(false)}
        order={selectedOrder}
        currentUser={currentUser}
        onSubmit={handleNegotiationSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    textAlign: 'center',
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  listContainer: {
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  routeSection: {
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  routeSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  routeSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 10,
  },
  addressInput: {
    marginBottom: 10,
  },
  calculatingText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 10,
  },
  routeSetText: {
    fontSize: 14,
    color: '#28a745',
    textAlign: 'center',
    marginBottom: 10,
  },
  routeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrow: {
    fontSize: 14,
    color: '#666',
  },
  routeContent: {
    marginBottom: 10,
  },
  ordersList: {
    paddingHorizontal: 20,
  },
}); 