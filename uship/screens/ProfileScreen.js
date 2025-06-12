import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert, 
  ScrollView, 
  FlatList,
  RefreshControl,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { markOrderAsFulfilled, acceptOrder } from '../services/orderService';
import { sendCompleteMessage, createOrFindConversation } from '../services/messagingService';
import { startLiveLocationSharing, stopLiveLocationSharing, requestLocationPermissions, getCurrentLocation, pauseLiveLocationSharing, resumeLiveLocationSharing } from '../services/locationService';
import LiveLocationTracker from '../components/LiveLocationTracker';
import PaymentMethodsModal from '../components/PaymentMethodsModal';

export default function ProfileScreen({ currentUser, onLogout, updateUser, navigation }) {
  const [myOrders, setMyOrders] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const [pastOrders, setPastOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' or 'deliveries'
  
  // Fulfillment modal states
  const [showFulfillmentModal, setShowFulfillmentModal] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [fulfillmentLoading, setFulfillmentLoading] = useState(false);

  // Past orders modal states
  const [showPastOrdersModal, setShowPastOrdersModal] = useState(false);
  const [pastOrdersTab, setPastOrdersTab] = useState('requests'); // 'requests' or 'deliveries'

  // Edit profile modal states
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    username: '',
    email: '',
    phoneNumber: '',
    role: ''
  });

  // Payment methods modal state
  const [showPaymentMethodsModal, setShowPaymentMethodsModal] = useState(false);

  // Location sharing states
  const [locationSharingActive, setLocationSharingActive] = useState({});
  const [startingLocationShare, setStartingLocationShare] = useState({});
  const [locationSharingPaused, setLocationSharingPaused] = useState({});

  // Customer location tracking states
  const [showLocationTracker, setShowLocationTracker] = useState({});
  const [trackingOrderId, setTrackingOrderId] = useState(null);

  useEffect(() => {
    if (currentUser) {
      loadOrderHistory();
    }
  }, [currentUser]);

  // Cleanup location sharing on unmount
  useEffect(() => {
    return () => {
      // Stop all active location sharing when component unmounts
      Object.keys(locationSharingActive).forEach(async (orderId) => {
        if (locationSharingActive[orderId]) {
          try {
            await stopLiveLocationSharing(orderId);
          } catch (error) {
            console.error('Error stopping location sharing on unmount:', error);
          }
        }
      });
    };
  }, [locationSharingActive]);

  const loadOrderHistory = async () => {
    try {
      const { db } = await import('../config/firebase');
      const { collection, query, where, getDocs } = await import('firebase/firestore');

      // Load orders created by user
      const ordersRef = collection(db, 'orders');
      const myOrdersQuery = query(
        ordersRef,
        where('userId', '==', currentUser.id)
      );

      const myOrdersSnapshot = await getDocs(myOrdersQuery);
      const orders = [];
      const fulfilledPackageRequests = [];
      
      myOrdersSnapshot.forEach((doc) => {
        const orderData = {
          id: doc.id,
          ...doc.data(),
        };
        
        // Separate fulfilled orders from active orders
        if (orderData.status === 'fulfilled') {
          fulfilledPackageRequests.push({
            ...orderData,
            type: 'package-request'
          });
        } else {
          orders.push(orderData);
        }
      });

      // Sort active orders by pickup time first (if set), then deadline, then creation date
      orders.sort((a, b) => {
        // Get pickup times
        const pickupA = a.actualPickupTime ? new Date(a.actualPickupTime) : null;
        const pickupB = b.actualPickupTime ? new Date(b.actualPickupTime) : null;
        
        // If both have pickup times, sort by pickup time
        if (pickupA && pickupB) {
          return pickupA - pickupB;
        }
        
        // If only one has pickup time, it comes first
        if (pickupA && !pickupB) return -1;
        if (!pickupA && pickupB) return 1;
        
        // Neither has pickup time, use deadline as backup (treat as pickup time)
        const deadlineA = a.deadline ? new Date(a.deadline) : null;
        const deadlineB = b.deadline ? new Date(b.deadline) : null;
        
        // If both have deadlines, sort by deadline
        if (deadlineA && deadlineB) {
          return deadlineA - deadlineB;
        }
        
        // Orders with deadlines come first
        if (deadlineA && !deadlineB) return -1;
        if (!deadlineA && deadlineB) return 1;
        
        // If neither has deadline, sort by creation date (newest first)
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateB - dateA;
      });

      setMyOrders(orders);

      // Load deliveries accepted by user (where acceptedBy.driverId matches current user)
      const allOrdersSnapshot = await getDocs(ordersRef);
      const deliveries = [];
      const fulfilledDeliveries = [];
      
      allOrdersSnapshot.forEach((doc) => {
        const orderData = doc.data();
        
        // Only include orders accepted by current user
        const isMyAcceptedOrder = orderData.acceptedBy && 
                                  orderData.acceptedBy.driverId === currentUser.id;
        
        if (isMyAcceptedOrder) {
          const delivery = {
            id: doc.id,
            ...orderData,
          };
          
          // Separate fulfilled deliveries from active deliveries
          if (orderData.status === 'fulfilled') {
            fulfilledDeliveries.push({
              ...delivery,
              type: 'delivery'
            });
          } else {
            deliveries.push(delivery);
          }
        }
      });

      // Sort active deliveries by pickup time first (if set), then deadline, then acceptance date
      deliveries.sort((a, b) => {
        // Get pickup times
        const pickupA = a.actualPickupTime ? new Date(a.actualPickupTime) : null;
        const pickupB = b.actualPickupTime ? new Date(b.actualPickupTime) : null;
        
        // If both have pickup times, sort by pickup time
        if (pickupA && pickupB) {
          return pickupA - pickupB;
        }
        
        // If only one has pickup time, it comes first
        if (pickupA && !pickupB) return -1;
        if (!pickupA && pickupB) return 1;
        
        // Neither has pickup time, use deadline as backup (treat as pickup time)
        const deadlineA = a.deadline ? new Date(a.deadline) : null;
        const deadlineB = b.deadline ? new Date(b.deadline) : null;
        
        // If both have deadlines, sort by deadline
        if (deadlineA && deadlineB) {
          return deadlineA - deadlineB;
        }
        
        // Orders with deadlines come first
        if (deadlineA && !deadlineB) return -1;
        if (!deadlineA && deadlineB) return 1;
        
        // If neither has deadline, sort by acceptance date (newest first)
        const dateA = a.acceptedAt?.toDate ? a.acceptedAt.toDate() : new Date(a.acceptedAt || 0);
        const dateB = b.acceptedAt?.toDate ? b.acceptedAt.toDate() : new Date(b.acceptedAt || 0);
        return dateB - dateA;
      });

      setMyDeliveries(deliveries);

      // Combine all fulfilled orders and sort by fulfillment date (newest first)
      const allPastOrders = [...fulfilledPackageRequests, ...fulfilledDeliveries];
      allPastOrders.sort((a, b) => {
        const dateA = a.fulfilledAt?.toDate ? a.fulfilledAt.toDate() : new Date(a.fulfilledAt || 0);
        const dateB = b.fulfilledAt?.toDate ? b.fulfilledAt.toDate() : new Date(b.fulfilledAt || 0);
        return dateB - dateA;
      });

      setPastOrders(allPastOrders);

    } catch (error) {
      console.error('Error loading order history:', error);
    }
    setLoading(false);
    setRefreshing(false);
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadOrderHistory();
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: onLogout,
        },
      ]
    );
  };

  const formatDate = (date) => {
    if (!date) return '';
    const d = date.toDate ? date.toDate() : new Date(date);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#FFA500';
      case 'accepted': return '#28a745';
      case 'picked-up': return '#17a2b8';
      case 'on-the-way': return '#007AFF';
      case 'in-progress': return '#007AFF';
      case 'delivered': return '#6c757d';
      case 'fulfilled': return '#28a745';
      case 'cancelled': return '#dc3545';
      default: return '#6c757d';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending': return 'time-outline';
      case 'accepted': return 'checkmark-circle-outline';
      case 'picked-up': return 'cube-outline';
      case 'on-the-way': return 'car-outline';
      case 'in-progress': return 'car-outline';
      case 'delivered': return 'checkmark-done-outline';
      case 'fulfilled': return 'checkmark-done-circle-outline';
      case 'cancelled': return 'close-circle-outline';
      default: return 'help-circle-outline';
    }
  };

  const getStatusDisplayText = (status) => {
    switch (status) {
      case 'picked-up': return 'PICKED UP';
      case 'on-the-way': return 'ON THE WAY';
      case 'in-progress': return 'IN PROGRESS';
      default: return status?.toUpperCase() || 'PENDING';
    }
  };

  const handlePickupPackage = async (delivery) => {
    Alert.alert(
      'Confirm Package Pickup',
      'Have you successfully picked up the package from the customer?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Picked Up',
          onPress: () => updateDeliveryStatus(delivery, 'picked-up', 'Package Picked Up! 📦', 
            `Great news! Your package has been picked up by ${currentUser.username}.\n\nThe driver is now preparing for delivery. You'll receive another update when they start the route.`)
        }
      ]
    );
  };

  const handleStartRoute = async (delivery) => {
    Alert.alert(
      'Start Delivery Route',
      'Are you ready to start the delivery route?\n\nThis will begin live location sharing with the customer so they can track your progress.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start Route & Share Location',
          onPress: async () => {
            setStartingLocationShare(prev => ({ ...prev, [delivery.id]: true }));
            
            try {
              // Start live location sharing first
              await startLiveLocationSharing(delivery.id, currentUser.id);
              setLocationSharingActive(prev => ({ ...prev, [delivery.id]: true }));
              
              // Update delivery status
              await updateDeliveryStatus(
                delivery, 
                'on-the-way', 
                'On The Way with Live Tracking! 🚗📍', 
                `Your package is now on the way! ${currentUser.username} has started the delivery route.\n\n📍 Live location tracking is now active - you can see the driver's real-time location.\n\nEstimated delivery: Soon\nYou'll receive a final update when the package is delivered.`
              );
              
            } catch (error) {
              console.error('Error starting route with location sharing:', error);
              Alert.alert(
                'Location Sharing Error',
                'Could not start live location sharing. The route will still begin, but location tracking may not be available.\n\nError: ' + error.message,
                [
                  {
                    text: 'Continue Anyway',
                    onPress: () => updateDeliveryStatus(delivery, 'on-the-way', 'On The Way! 🚗', 
                      `Your package is now on the way! ${currentUser.username} has started the delivery route.\n\nEstimated delivery: Soon\nYou'll receive a final update when the package is delivered.`)
                  },
                  { text: 'Cancel', style: 'cancel' }
                ]
              );
            } finally {
              setStartingLocationShare(prev => ({ ...prev, [delivery.id]: false }));
            }
          }
        }
      ]
    );
  };

  const handleMarkAsDelivered = (delivery) => {
    setSelectedDelivery(delivery);
    setShowFulfillmentModal(true);
  };

  const handleStopLocationSharing = async (delivery) => {
    Alert.alert(
      'Stop Location Sharing',
      'Are you sure you want to stop sharing your live location with the customer?\n\nThey will no longer be able to track your progress.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop Sharing',
          style: 'destructive',
          onPress: async () => {
            try {
              await stopLiveLocationSharing(delivery.id);
              setLocationSharingActive(prev => ({ ...prev, [delivery.id]: false }));
              setLocationSharingPaused(prev => ({ ...prev, [delivery.id]: false }));
              
              // Send message to customer about location sharing being stopped
              try {
                const conversationId = await createOrFindConversation(
                  delivery.userId,
                  currentUser.id,
                  {
                    name: delivery.userName,
                    email: delivery.userEmail
                  },
                  {
                    name: currentUser.username,
                    email: currentUser.email
                  },
                  delivery.id
                );

                const messageData = {
                  conversationId: conversationId,
                  senderId: currentUser.id,
                  senderName: currentUser.username,
                  message: `📍 Location Sharing Update\n\nOrder #${delivery.id.slice(-6)}\n\nLive location tracking has been stopped by the driver. Your package is still on the way and you'll receive an update when it's delivered.`,
                };

                await sendCompleteMessage(messageData, conversationId);
              } catch (messageError) {
                console.error('Error sending location sharing stop message:', messageError);
              }
              
              Alert.alert('Success', 'Location sharing has been stopped.');
            } catch (error) {
              console.error('Error stopping location sharing:', error);
              Alert.alert('Error', 'Failed to stop location sharing. Please try again.');
            }
          }
        }
      ]
    );
  };

  const handlePauseLocationSharing = async (delivery) => {
    try {
      await pauseLiveLocationSharing(delivery.id);
      setLocationSharingPaused(prev => ({ ...prev, [delivery.id]: true }));
      
      // Send message to customer about location sharing being paused
      try {
        const conversationId = await createOrFindConversation(
          delivery.userId,
          currentUser.id,
          {
            name: delivery.userName,
            email: delivery.userEmail
          },
          {
            name: currentUser.username,
            email: currentUser.email
          },
          delivery.id
        );

        const messageData = {
          conversationId: conversationId,
          senderId: currentUser.id,
          senderName: currentUser.username,
          message: `⏸️ Location Sharing Paused\n\nOrder #${delivery.id.slice(-6)}\n\nLive location tracking has been temporarily paused. Your package is still on the way and tracking will resume shortly.`,
        };

        await sendCompleteMessage(messageData, conversationId);
      } catch (messageError) {
        console.error('Error sending location sharing pause message:', messageError);
      }
      
      Alert.alert('Paused', 'Location sharing has been paused. You can resume it anytime.');
    } catch (error) {
      console.error('Error pausing location sharing:', error);
      Alert.alert('Error', 'Failed to pause location sharing. Please try again.');
    }
  };

  const handleResumeLocationSharing = async (delivery) => {
    try {
      await resumeLiveLocationSharing(delivery.id);
      setLocationSharingPaused(prev => ({ ...prev, [delivery.id]: false }));
      
      // Send message to customer about location sharing being resumed
      try {
        const conversationId = await createOrFindConversation(
          delivery.userId,
          currentUser.id,
          {
            name: delivery.userName,
            email: delivery.userEmail
          },
          {
            name: currentUser.username,
            email: currentUser.email
          },
          delivery.id
        );

        const messageData = {
          conversationId: conversationId,
          senderId: currentUser.id,
          senderName: currentUser.username,
          message: `▶️ Location Sharing Resumed\n\nOrder #${delivery.id.slice(-6)}\n\nLive location tracking has been resumed. You can now see the driver's real-time location again.`,
        };

        await sendCompleteMessage(messageData, conversationId);
      } catch (messageError) {
        console.error('Error sending location sharing resume message:', messageError);
      }
      
      Alert.alert('Resumed', 'Location sharing has been resumed.');
    } catch (error) {
      console.error('Error resuming location sharing:', error);
      Alert.alert('Error', 'Failed to resume location sharing. Please try again.');
    }
  };

  const updateDeliveryStatus = async (delivery, newStatus, alertTitle, customerMessage) => {
    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc } = await import('firebase/firestore');

      // Update order status in Firestore
      const orderRef = doc(db, 'orders', delivery.id);
      await updateDoc(orderRef, {
        status: newStatus,
        updatedAt: new Date(),
        [`${newStatus}At`]: new Date(),
        [`${newStatus}By`]: currentUser.id
      });

      // Send message to customer
      try {
        const conversationId = await createOrFindConversation(
          delivery.userId,
          currentUser.id,
          {
            name: delivery.userName,
            email: delivery.userEmail
          },
          {
            name: currentUser.username,
            email: currentUser.email
          },
          delivery.id
        );

        const messageData = {
          conversationId: conversationId,
          senderId: currentUser.id,
          senderName: currentUser.username,
          message: `${alertTitle}\n\nOrder #${delivery.id.slice(-6)}\n\n${customerMessage}`,
        };

        await sendCompleteMessage(messageData, conversationId);
      } catch (messageError) {
        console.error('Error sending status update message:', messageError);
        // Don't fail the status update if message sending fails
      }

      Alert.alert(
        'Success!',
        `Delivery status updated to "${newStatus.replace('-', ' ')}".\n\nA notification has been sent to the customer.`,
        [
          {
            text: 'OK',
            onPress: () => {
              loadOrderHistory(); // Refresh the list
            }
          }
        ]
      );

    } catch (error) {
      console.error('Error updating delivery status:', error);
      Alert.alert('Error', 'Failed to update delivery status. Please try again.');
    }
  };

  const confirmFulfillment = async () => {
    if (!selectedDelivery) return;
    
    setFulfillmentLoading(true);
    try {
      // Stop live location sharing first
      if (locationSharingActive[selectedDelivery.id]) {
        try {
          await stopLiveLocationSharing(selectedDelivery.id);
          setLocationSharingActive(prev => ({ ...prev, [selectedDelivery.id]: false }));
          setLocationSharingPaused(prev => ({ ...prev, [selectedDelivery.id]: false }));
        } catch (error) {
          console.error('Error stopping location sharing:', error);
          // Continue with fulfillment even if location sharing stop fails
        }
      }
      
      // Mark order as fulfilled (delivered)
      await markOrderAsFulfilled(selectedDelivery.id, currentUser.id);
      
      // Send delivery completion message to customer
      try {
        const conversationId = await createOrFindConversation(
          selectedDelivery.userId,
          currentUser.id,
          {
            name: selectedDelivery.userName,
            email: selectedDelivery.userEmail
          },
          {
            name: currentUser.username,
            email: currentUser.email
          },
          selectedDelivery.id
        );

        const messageData = {
          conversationId: conversationId,
          senderId: currentUser.id,
          senderName: currentUser.username,
          message: `🎉 Delivery Complete!\n\nOrder #${selectedDelivery.id.slice(-6)}\n\nYour package has been successfully delivered! Thank you for using UShip! 📦\n\n📍 Live location tracking has ended.\n\nWe hope you're satisfied with our service. Have a great day!`,
        };

        await sendCompleteMessage(messageData, conversationId);
      } catch (messageError) {
        console.error('Error sending delivery completion message:', messageError);
        // Don't fail the fulfillment if message sending fails
      }
      
      Alert.alert(
        'Delivery Complete!',
        `Package has been marked as delivered successfully. Great job!${selectedDelivery.bidPrice ? `\n\n💰 Payment of $${selectedDelivery.bidPrice} has been transferred to your account.` : ''}\n\nLive location sharing has been stopped and a completion notification has been sent to the customer.`,
        [
          {
            text: 'OK',
            onPress: () => {
              setShowFulfillmentModal(false);
              setSelectedDelivery(null);
              loadOrderHistory(); // Refresh the list
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error marking delivery as complete:', error);
      Alert.alert('Error', 'Failed to mark delivery as complete. Please try again.');
    }
    setFulfillmentLoading(false);
  };

  const closeFulfillmentModal = () => {
    setShowFulfillmentModal(false);
    setSelectedDelivery(null);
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

      Alert.alert(
        'Success!', 
        'Order accepted successfully! You can now see it in your delivery tasks.',
        [
          {
            text: 'OK',
            onPress: () => {
              loadOrderHistory(); // Refresh the list
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error accepting order:', error);
      Alert.alert('Error', 'Failed to accept order. Please try again.');
    }
  };

  const handleOpenChat = async (order, isDelivery = false) => {
    try {
      let otherUserId, otherUserInfo;
      
      if (isDelivery) {
        // For deliveries, chat with the customer
        otherUserId = order.userId;
        otherUserInfo = {
          name: order.userName,
          email: order.userEmail
        };
      } else {
        // For package requests, chat with the driver
        if (!order.acceptedBy) {
          Alert.alert('Info', 'No driver has been assigned to this order yet.');
          return;
        }
        otherUserId = order.acceptedBy.driverId;
        otherUserInfo = {
          name: order.acceptedBy.driverName,
          email: order.acceptedBy.driverEmail
        };
      }

      // Create or find conversation
      const conversationId = await createOrFindConversation(
        currentUser.id,
        otherUserId,
        {
          name: currentUser.username,
          email: currentUser.email
        },
        otherUserInfo,
        order.id
      );

      // Navigate to messaging screen with the conversation
      navigation.navigate('Messages', { 
        conversationId: conversationId,
        otherUserName: otherUserInfo.name,
        fromProfile: true
      });

    } catch (error) {
      console.error('Error opening chat:', error);
      Alert.alert('Error', 'Failed to open chat. Please try again.');
    }
  };

  const handleEditProfile = () => {
    // Initialize form with current user data
    setProfileForm({
      username: currentUser?.username || '',
      email: currentUser?.email || '',
      phoneNumber: currentUser?.phoneNumber || '',
      role: currentUser?.role || 'customer'
    });
    setShowEditProfileModal(true);
  };

  const handleSaveProfile = async () => {
    // Validate form
    if (!profileForm.username.trim()) {
      Alert.alert('Error', 'Username is required');
      return;
    }
    if (!profileForm.email.trim()) {
      Alert.alert('Error', 'Email is required');
      return;
    }
    if (!profileForm.phoneNumber.trim()) {
      Alert.alert('Error', 'Phone number is required');
      return;
    }

    setEditingProfile(true);
    
    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc } = await import('firebase/firestore');

      // Update user document in Firestore
      const userRef = doc(db, 'users', currentUser.id);
      await updateDoc(userRef, {
        username: profileForm.username.trim(),
        email: profileForm.email.trim(),
        phoneNumber: profileForm.phoneNumber.trim(),
        role: profileForm.role,
        updatedAt: new Date()
      });

      // Update current user state via parent component
      const updatedUser = {
        ...currentUser,
        username: profileForm.username.trim(),
        email: profileForm.email.trim(),
        phoneNumber: profileForm.phoneNumber.trim(),
        role: profileForm.role
      };
      
      if (updateUser) {
        await updateUser(updatedUser);
      }

      Alert.alert(
        'Success!',
        'Your profile has been updated successfully.',
        [
          {
            text: 'OK',
            onPress: () => {
              setShowEditProfileModal(false);
              // Refresh will happen automatically due to currentUser state change
            }
          }
        ]
      );

    } catch (error) {
      console.error('Error updating profile:', error);
      Alert.alert('Error', 'Failed to update profile. Please try again.');
    }
    
    setEditingProfile(false);
  };

  const closeEditProfileModal = () => {
    setShowEditProfileModal(false);
    setProfileForm({
      username: '',
      email: '',
      phoneNumber: '',
      role: ''
    });
  };

  const handleOpenPaymentMethods = () => {
    setShowPaymentMethodsModal(true);
  };

  const testLocationPermissions = async () => {
    try {
      Alert.alert('Testing Location', 'Checking location permissions and services...');
      
      // Test location permissions
      const permissions = await requestLocationPermissions();
      console.log('Location permissions:', permissions);
      
      // Test getting current location
      const location = await getCurrentLocation();
      console.log('Current location:', location);
      
      Alert.alert(
        'Location Test Success!',
        `Permissions: ${JSON.stringify(permissions)}\n\nLocation: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}\n\nAccuracy: ±${Math.round(location.accuracy)}m`,
        [{ text: 'OK' }]
      );
    } catch (error) {
      console.error('Location test failed:', error);
      Alert.alert(
        'Location Test Failed',
        `Error: ${error.message}\n\nPlease check your device settings and ensure location services are enabled.`,
        [{ text: 'OK' }]
      );
    }
  };

  const handleShowLocationTracker = (order) => {
    setTrackingOrderId(order.id);
    setShowLocationTracker(prev => ({ ...prev, [order.id]: true }));
  };

  const handleHideLocationTracker = (orderId) => {
    setShowLocationTracker(prev => ({ ...prev, [orderId]: false }));
    setTrackingOrderId(null);
  };

  const renderOrderItem = ({ item: order }) => (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <Text style={styles.priceText}>${order.bidPrice}</Text>
        <View style={styles.statusContainer}>
          <Ionicons 
            name={getStatusIcon(order.status)} 
            size={16} 
            color={getStatusColor(order.status)} 
          />
          <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
            {getStatusDisplayText(order.status)}
          </Text>
        </View>
      </View>

      {/* Pickup Time Section - Highlighted */}
      <View style={styles.pickupTimeSection}>
        <Text style={styles.pickupTimeLabel}>📅 Pickup Time:</Text>
        {order.actualPickupTime ? (
          <Text style={styles.pickupTimeText}>
            {new Date(order.actualPickupTime).toLocaleDateString()} at {new Date(order.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </Text>
        ) : (
          <Text style={styles.pickupTimeTBD}>TBD</Text>
        )}
      </View>

      {/* Pickup Location Section - Highlighted */}
      <View style={styles.pickupLocationSection}>
        <Text style={styles.pickupLocationLabel}>📍 Pickup Location:</Text>
        <Text style={styles.pickupLocationText}>{order.pickupAddress}</Text>
      </View>
      
      <View style={styles.addressSection}>
        <Text style={styles.addressLabel}>Destination:</Text>
        <Text style={styles.addressText}>{order.destinationAddress}</Text>
      </View>
      
      <View style={styles.packageInfo}>
        <Text style={styles.dimensionsText}>
          Package Dimensions: <Text style={styles.highlightedNumbers}>{order.length}" × {order.width}" × {order.height}" • {order.weight} lbs</Text>
        </Text>
      </View>

      {order.deadline && (
        <Text style={styles.deadlineText}>
          Deadline: {new Date(order.deadline).toLocaleDateString()} {new Date(order.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
        </Text>
      )}

     
      
      {order.acceptedBy && (
        <View style={styles.driverInfo}>
          <View style={styles.driverRow}>
            <Text style={styles.driverLabel}>Driver:</Text>
            <Text style={styles.driverText}>{order.acceptedBy.driverName}</Text>
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => handleOpenChat(order, false)}
            >
              <Ionicons name="chatbubble-outline" size={16} color="#007AFF" />
              <Text style={styles.chatButtonText}>Chat</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.acceptedDateText}>Accepted: {formatDate(order.acceptedAt)}</Text>
          
          {/* Live Location Tracking for Customer */}
          {order.status === 'on-the-way' && (
            <View style={styles.locationTrackingSection}>
              <View style={styles.locationTrackingHeader}>
                <Ionicons name="location" size={16} color="#007AFF" />
                <Text style={styles.locationTrackingTitle}>Live Tracking Available</Text>
              </View>
              
              {!showLocationTracker[order.id] ? (
                <TouchableOpacity
                  style={styles.trackLocationButton}
                  onPress={() => handleShowLocationTracker(order)}
                >
                  <Ionicons name="navigate-outline" size={20} color="#fff" />
                  <Text style={styles.trackLocationButtonText}>Track Driver Location</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.locationTrackerContainer}>
                  <TouchableOpacity
                    style={styles.hideLocationButton}
                    onPress={() => handleHideLocationTracker(order.id)}
                  >
                    <Ionicons name="eye-off-outline" size={16} color="#666" />
                    <Text style={styles.hideLocationButtonText}>Hide Tracker</Text>
                  </TouchableOpacity>
                  
                  <LiveLocationTracker 
                    orderId={order.id}
                    pickupCoords={order.pickupCoords}
                    destinationCoords={order.destinationCoords}
                    compact={true}
                  />
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );

  const renderDeliveryItem = ({ item: delivery }) => {
    const isMyAcceptedOrder = delivery.acceptedBy && delivery.acceptedBy.driverId === currentUser.id;
    const isPendingOrder = delivery.status === 'pending' && delivery.accepted === '';
    
    return (
      <View style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <Text style={styles.priceText}>${delivery.bidPrice}</Text>
          <View style={styles.statusContainer}>
            <Ionicons 
              name={getStatusIcon(delivery.status)} 
              size={16} 
              color={getStatusColor(delivery.status)} 
            />
            <Text style={[styles.statusText, { color: getStatusColor(delivery.status) }]}>
              {getStatusDisplayText(delivery.status)}
            </Text>
          </View>
        </View>

        {/* Pickup Time Section - Highlighted */}
        <View style={styles.pickupTimeSection}>
          <Text style={styles.pickupTimeLabel}>📅 Pickup Time:</Text>
          {delivery.actualPickupTime ? (
            <Text style={styles.pickupTimeText}>
              {new Date(delivery.actualPickupTime).toLocaleDateString()} at {new Date(delivery.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
            </Text>
          ) : (
            <Text style={styles.pickupTimeTBD}>TBD</Text>
          )}
        </View>

        {/* Pickup Location Section - Highlighted */}
        <View style={styles.pickupLocationSection}>
          <Text style={styles.pickupLocationLabel}>📍 Pickup Location:</Text>
          <Text style={styles.pickupLocationText}>{delivery.pickupAddress}</Text>
        </View>
        
        <View style={styles.addressSection}>
          <Text style={styles.addressLabel}>Destination:</Text>
          <Text style={styles.addressText}>{delivery.destinationAddress}</Text>
        </View>
        
        <View style={styles.packageInfo}>
          <Text style={styles.dimensionsText}>
            Package Dimensions: <Text style={styles.highlightedNumbers}>{delivery.length}" × {delivery.width}" × {delivery.height}" • {delivery.weight} lbs</Text>
          </Text>
        </View>

        {delivery.deadline && (
          <Text style={styles.deadlineText}>
            Deadline: {new Date(delivery.deadline).toLocaleDateString()} {new Date(delivery.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </Text>
        )}

        <View style={styles.customerInfo}>
          <Text style={styles.customerLabel}>Customer:</Text>
          <Text style={styles.customerText}>{delivery.userName}</Text>
          <TouchableOpacity
            style={styles.chatButton}
            onPress={() => handleOpenChat(delivery, true)}
          >
            <Ionicons name="chatbubble-outline" size={16} color="#007AFF" />
            <Text style={styles.chatButtonText}>Chat</Text>
          </TouchableOpacity>
        </View>

        {/* Show different buttons based on order status */}
        {isMyAcceptedOrder ? (
          <View style={styles.deliveryActions}>
            {delivery.status === 'accepted' && (
              <TouchableOpacity
                style={styles.pickupButton}
                onPress={() => handlePickupPackage(delivery)}
              >
                <Ionicons name="cube-outline" size={20} color="#fff" />
                <Text style={styles.actionButtonText}>Package Picked Up</Text>
              </TouchableOpacity>
            )}
            
            {delivery.status === 'picked-up' && (
              <TouchableOpacity
                style={[styles.routeButton, startingLocationShare[delivery.id] && styles.buttonDisabled]}
                onPress={() => handleStartRoute(delivery)}
                disabled={startingLocationShare[delivery.id]}
              >
                <Ionicons name="car-outline" size={20} color="#fff" />
                <Text style={styles.actionButtonText}>
                  {startingLocationShare[delivery.id] ? 'Starting Route...' : 'Start Route & Share Location'}
                </Text>
              </TouchableOpacity>
            )}
            
            {delivery.status === 'on-the-way' && (
              <View style={styles.onTheWayActions}>
                {/* Location sharing status */}
                <View style={styles.locationStatus}>
                  <Ionicons 
                    name={locationSharingActive[delivery.id] ? "location" : "location-outline"} 
                    size={16} 
                    color={locationSharingActive[delivery.id] ? "#28a745" : "#666"} 
                  />
                  <Text style={[styles.locationStatusText, locationSharingActive[delivery.id] && styles.locationActiveText]}>
                    {locationSharingPaused[delivery.id] 
                      ? 'Location sharing paused' 
                      : locationSharingActive[delivery.id] 
                        ? 'Live location sharing active' 
                        : 'Location sharing inactive'
                    }
                  </Text>
                </View>
                
                {/* Action buttons */}
                <View style={styles.onTheWayButtons}>
                  {locationSharingActive[delivery.id] && (
                    <TouchableOpacity
                      style={locationSharingPaused[delivery.id] ? styles.resumeLocationButton : styles.pauseLocationButton}
                      onPress={() => locationSharingPaused[delivery.id] 
                        ? handleResumeLocationSharing(delivery) 
                        : handlePauseLocationSharing(delivery)
                      }
                    >
                      <Ionicons 
                        name={locationSharingPaused[delivery.id] ? "play-outline" : "pause-outline"} 
                        size={16} 
                        color="#fff" 
                      />
                      <Text style={styles.locationActionButtonText}>
                        {locationSharingPaused[delivery.id] ? 'Resume' : 'Pause'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  
                  <TouchableOpacity
                    style={styles.deliveredButton}
                    onPress={() => handleMarkAsDelivered(delivery)}
                  >
                    <Ionicons name="checkmark-done-outline" size={20} color="#fff" />
                    <Text style={styles.actionButtonText}>Mark as Delivered</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        ) : isPendingOrder ? (
          /* Accept Order Button for pending orders */
          <TouchableOpacity
            style={styles.acceptButton}
            onPress={() => handleAcceptOrder(delivery)}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
            <Text style={styles.acceptButtonText}>Accept Order</Text>
          </TouchableOpacity>
        ) : null}

        {isMyAcceptedOrder && (
          <Text style={styles.dateText}>Accepted: {formatDate(delivery.acceptedAt)}</Text>
        )}
      </View>
    );
  };

  const renderPastOrderItem = (order) => (
    <View style={[styles.orderCard, styles.pastOrderCard]}>
      <View style={styles.orderHeader}>
        <Text style={styles.priceText}>${order.bidPrice}</Text>
        <View style={styles.statusContainer}>
          <Ionicons 
            name="checkmark-done-circle-outline" 
            size={16} 
            color="#28a745" 
          />
          <Text style={[styles.statusText, { color: '#28a745' }]}>
            FULFILLED
          </Text>
        </View>
      </View>

      {/* Order Type Badge */}
      <View style={styles.orderTypeBadge}>
        <Text style={styles.orderTypeText}>
          {order.type === 'package-request' ? '📦 Package Request' : '🚚 Delivery'}
        </Text>
      </View>

      {/* Pickup Time Section */}
      <View style={styles.pickupTimeSection}>
        <Text style={styles.pickupTimeLabel}>📅 Pickup Time:</Text>
        {order.actualPickupTime ? (
          <Text style={styles.pickupTimeText}>
            {new Date(order.actualPickupTime).toLocaleDateString()} at {new Date(order.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </Text>
        ) : (
          <Text style={styles.pickupTimeTBD}>TBD</Text>
        )}
      </View>

      {/* Pickup Location Section */}
      <View style={styles.pickupLocationSection}>
        <Text style={styles.pickupLocationLabel}>📍 Pickup Location:</Text>
        <Text style={styles.pickupLocationText}>{order.pickupAddress}</Text>
      </View>
      
      <View style={styles.addressSection}>
        <Text style={styles.addressLabel}>Destination:</Text>
        <Text style={styles.addressText}>{order.destinationAddress}</Text>
      </View>
      
      <View style={styles.packageInfo}>
        <Text style={styles.dimensionsText}>
          Package Dimensions: <Text style={styles.highlightedNumbers}>{order.length}" × {order.width}" × {order.height}" • {order.weight} lbs</Text>
        </Text>
      </View>

      {/* Show customer info for deliveries, driver info for package requests */}
      {order.type === 'delivery' ? (
        <View style={styles.customerInfo}>
          <Text style={styles.customerLabel}>Customer:</Text>
          <Text style={styles.customerText}>{order.userName}</Text>
          <TouchableOpacity
            style={styles.chatButton}
            onPress={() => handleOpenChat(order, true)}
          >
            <Ionicons name="chatbubble-outline" size={16} color="#007AFF" />
            <Text style={styles.chatButtonText}>Chat</Text>
          </TouchableOpacity>
        </View>
      ) : order.acceptedBy ? (
        <View style={styles.driverInfo}>
          <View style={styles.driverRow}>
            <Text style={styles.driverLabel}>Driver:</Text>
            <Text style={styles.driverText}>{order.acceptedBy.driverName}</Text>
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => handleOpenChat(order, false)}
            >
              <Ionicons name="chatbubble-outline" size={16} color="#007AFF" />
              <Text style={styles.chatButtonText}>Chat</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Fulfillment Date */}
      <View style={styles.fulfillmentDateSection}>
        <Ionicons name="checkmark-done-circle-outline" size={16} color="#28a745" />
        <Text style={styles.fulfillmentDateText}>
          Fulfilled: {order.fulfilledAt ? formatDate(order.fulfilledAt) : 'Recently'}
        </Text>
      </View>
    </View>
  );

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Profile Info */}
      <View style={styles.profileSection}>
        <Text style={styles.title}>Profile</Text>
        <Text style={styles.username}>{currentUser?.username || 'User'}</Text>
        <Text style={styles.email}>{currentUser?.email}</Text>
        {currentUser?.phoneNumber && (
          <Text style={styles.phone}>{currentUser.phoneNumber}</Text>
        )}
        <Text style={styles.role}>{currentUser?.role || 'Customer'}</Text>
      </View>

      {/* Order History Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'orders' && styles.activeTab]}
          onPress={() => setActiveTab('orders')}
        >
          <Text style={[styles.tabText, activeTab === 'orders' && styles.activeTabText]}>
            My Package Requests ({myOrders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'deliveries' && styles.activeTab]}
          onPress={() => setActiveTab('deliveries')}
        >
          <Text style={[styles.tabText, activeTab === 'deliveries' && styles.activeTabText]}>
            My Delivery{'\n'}Tasks ({myDeliveries.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Order History List */}
      <View style={styles.historyContainer}>
        {activeTab === 'orders' ? (
          myOrders.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="cube-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No orders yet</Text>
              <Text style={styles.emptySubtext}>Create your first package order</Text>
            </View>
          ) : (
            <FlatList
              data={myOrders}
              keyExtractor={(item) => item.id}
              renderItem={renderOrderItem}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
            />
          )
        ) : (
          myDeliveries.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="car-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No deliveries yet</Text>
              <Text style={styles.emptySubtext}>Accept your first delivery order</Text>
            </View>
          ) : (
            <FlatList
              data={myDeliveries}
              keyExtractor={(item) => item.id}
              renderItem={renderDeliveryItem}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
            />
          )
        )}
      </View>

      {/* Options Section */}
      <View style={styles.optionsSection}>
        <TouchableOpacity 
          style={styles.option}
          onPress={testLocationPermissions}
        >
          <Ionicons name="location-outline" size={20} color="#007AFF" />
          <Text style={[styles.optionText, { color: '#007AFF' }]}>Test Location Permissions</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.option}
          onPress={handleEditProfile}
        >
          <Ionicons name="person-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Edit Profile</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.option}
          onPress={() => setShowPastOrdersModal(true)}
        >
          <Ionicons name="archive-outline" size={20} color="#666" />
          <Text style={styles.optionText}>View Past Orders ({pastOrders.length})</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
       
        <TouchableOpacity style={styles.option} onPress={handleOpenPaymentMethods}>
          <Ionicons name="card-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Payment Methods</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.option}>
          <Ionicons name="help-circle-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Help & Support</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity style={[styles.option, styles.logoutOption]} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#FF3B30" />
          <Text style={[styles.optionText, styles.logoutText]}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Fulfillment Confirmation Modal */}
      <Modal
        visible={showFulfillmentModal}
        animationType="slide"
        transparent={true}
        onRequestClose={closeFulfillmentModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Mark as Delivered</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={closeFulfillmentModal}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalContent}>
              <Ionicons 
                name="checkmark-done-circle-outline" 
                size={64} 
                color="#28a745" 
                style={styles.modalIcon}
              />
              
              <Text style={styles.modalMessage}>
                Have you successfully delivered this package to the customer?
              </Text>
              
              {selectedDelivery && (
                <View style={styles.deliveryDetails}>
                  <Text style={styles.deliveryDetailText}>
                    <Text style={styles.bold}>Order:</Text> #{selectedDelivery.id.slice(-6)}
                  </Text>
                  <Text style={styles.deliveryDetailText}>
                    <Text style={styles.bold}>Customer:</Text> {selectedDelivery.userName}
                  </Text>
                  <Text style={styles.deliveryDetailText}>
                    <Text style={styles.bold}>Amount:</Text> ${selectedDelivery.bidPrice}
                  </Text>
                </View>
              )}
              
              <Text style={styles.warningText}>
                This action cannot be undone. Only mark as delivered after successful handoff to customer.
              </Text>
            </View>
            
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeFulfillmentModal}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.confirmButton, fulfillmentLoading && styles.confirmButtonDisabled]}
                onPress={confirmFulfillment}
                disabled={fulfillmentLoading}
              >
                <Text style={styles.confirmButtonText}>
                  {fulfillmentLoading ? 'Completing...' : 'Mark as Delivered'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Past Orders Modal */}
      <Modal
        visible={showPastOrdersModal}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowPastOrdersModal(false)}
      >
        <View style={styles.pastOrdersContainer}>
          <View style={styles.pastOrdersHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setShowPastOrdersModal(false)}
            >
              <Ionicons name="arrow-back" size={24} color="#007AFF" />
            </TouchableOpacity>
            <Text style={styles.pastOrdersTitle}>Past Orders</Text>
            <View style={styles.backButton} />
          </View>

          {/* Past Orders Tabs */}
          <View style={styles.pastOrdersTabContainer}>
            <TouchableOpacity
              style={[styles.pastOrdersTab, pastOrdersTab === 'requests' && styles.activePastOrdersTab]}
              onPress={() => setPastOrdersTab('requests')}
            >
              <Text style={[styles.pastOrdersTabText, pastOrdersTab === 'requests' && styles.activePastOrdersTabText]}>
                Package Requests ({pastOrders.filter(order => order.type === 'package-request').length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pastOrdersTab, pastOrdersTab === 'deliveries' && styles.activePastOrdersTab]}
              onPress={() => setPastOrdersTab('deliveries')}
            >
              <Text style={[styles.pastOrdersTabText, pastOrdersTab === 'deliveries' && styles.activePastOrdersTabText]}>
                Deliveries ({pastOrders.filter(order => order.type === 'delivery').length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Past Orders List */}
          <ScrollView 
            style={styles.pastOrdersList}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          >
            {pastOrdersTab === 'requests' ? (
              pastOrders.filter(order => order.type === 'package-request').length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Ionicons name="cube-outline" size={64} color="#ccc" />
                  <Text style={styles.emptyText}>No fulfilled package requests</Text>
                  <Text style={styles.emptySubtext}>Completed package requests will appear here</Text>
                </View>
              ) : (
                <FlatList
                  data={pastOrders.filter(order => order.type === 'package-request')}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => renderPastOrderItem(item)}
                  scrollEnabled={false}
                  showsVerticalScrollIndicator={false}
                />
              )
            ) : (
              pastOrders.filter(order => order.type === 'delivery').length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Ionicons name="car-outline" size={64} color="#ccc" />
                  <Text style={styles.emptyText}>No fulfilled deliveries</Text>
                  <Text style={styles.emptySubtext}>Completed deliveries will appear here</Text>
                </View>
              ) : (
                <FlatList
                  data={pastOrders.filter(order => order.type === 'delivery')}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => renderPastOrderItem(item)}
                  scrollEnabled={false}
                  showsVerticalScrollIndicator={false}
                />
              )
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditProfileModal}
        animationType="slide"
        transparent={false}
        onRequestClose={closeEditProfileModal}
      >
        <KeyboardAvoidingView 
          style={styles.editProfileContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.editProfileHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={closeEditProfileModal}
            >
              <Ionicons name="arrow-back" size={24} color="#007AFF" />
            </TouchableOpacity>
            <Text style={styles.editProfileTitle}>Edit Profile</Text>
            <View style={styles.backButton} />
          </View>

          <ScrollView style={styles.editProfileForm}>
            <View style={styles.formSection}>
              <Text style={styles.sectionTitle}>👤 Personal Information</Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Username</Text>
                <TextInput
                  style={styles.textInput}
                  value={profileForm.username}
                  onChangeText={(text) => setProfileForm({...profileForm, username: text})}
                  placeholder="Enter your username"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Email Address</Text>
                <TextInput
                  style={styles.textInput}
                  value={profileForm.email}
                  onChangeText={(text) => setProfileForm({...profileForm, email: text})}
                  placeholder="Enter your email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Phone Number</Text>
                <TextInput
                  style={styles.textInput}
                  value={profileForm.phoneNumber}
                  onChangeText={(text) => setProfileForm({...profileForm, phoneNumber: text})}
                  placeholder="Enter your phone number"
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Account Type</Text>
                <View style={styles.roleSelector}>
                  <TouchableOpacity
                    style={[
                      styles.roleOption,
                      profileForm.role === 'customer' && styles.roleOptionActive
                    ]}
                    onPress={() => setProfileForm({...profileForm, role: 'customer'})}
                  >
                    <Ionicons 
                      name="person-outline" 
                      size={20} 
                      color={profileForm.role === 'customer' ? '#fff' : '#666'} 
                    />
                    <Text style={[
                      styles.roleOptionText,
                      profileForm.role === 'customer' && styles.roleOptionTextActive
                    ]}>
                      Customer
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.roleOption,
                      profileForm.role === 'driver' && styles.roleOptionActive
                    ]}
                    onPress={() => setProfileForm({...profileForm, role: 'driver'})}
                  >
                    <Ionicons 
                      name="car-outline" 
                      size={20} 
                      color={profileForm.role === 'driver' ? '#fff' : '#666'} 
                    />
                    <Text style={[
                      styles.roleOptionText,
                      profileForm.role === 'driver' && styles.roleOptionTextActive
                    ]}>
                      Driver
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </ScrollView>

          <View style={styles.editProfileActions}>
            <TouchableOpacity
              style={styles.cancelEditButton}
              onPress={closeEditProfileModal}
            >
              <Text style={styles.cancelEditButtonText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.saveProfileButton, editingProfile && styles.saveProfileButtonDisabled]}
              onPress={handleSaveProfile}
              disabled={editingProfile}
            >
              <Text style={styles.saveProfileButtonText}>
                {editingProfile ? 'Saving...' : 'Save Changes'}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Payment Methods Modal */}
      <PaymentMethodsModal
        visible={showPaymentMethodsModal}
        onClose={() => setShowPaymentMethodsModal(false)}
        currentUser={currentUser}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  profileSection: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 10,
    marginBottom: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  username: {
    fontSize: 20,
    fontWeight: '600',
    color: '#007AFF',
    marginBottom: 5,
  },
  email: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  phone: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  role: {
    fontSize: 14,
    color: '#999',
    textTransform: 'capitalize',
    marginTop: 5,
  },
  optionsSection: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  optionText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
  },
  logoutOption: {
    borderBottomWidth: 0,
  },
  logoutText: {
    color: '#FF3B30',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  tab: {
    flex: 1,
    padding: 15,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#007AFF',
  },
  tabText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#666',
  },
  activeTabText: {
    color: '#007AFF',
  },
  historyContainer: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#666',
  },
  orderCard: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  priceText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 5,
  },
  addressSection: {
    marginBottom: 10,
  },
  addressLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  addressText: {
    fontSize: 16,
    color: '#666',
  },
  highlightedAddress: {
    fontWeight: 'bold',
  },
  packageInfo: {
    marginBottom: 10,
  },
  dimensionsText: {
    fontSize: 14,
    color: '#666',
  },
  highlightedNumbers: {
    fontSize: 14,
    color: '#666',
    backgroundColor: '#ffff99',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dateText: {
    fontSize: 14,
    color: '#999',
  },
  driverInfo: {
    marginTop: 5,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  driverLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 5,
  },
  driverText: {
    fontSize: 16,
    color: '#007AFF',
    flex: 1,
  },
  acceptedDateText: {
    fontSize: 14,
    color: '#999',
    marginTop: 2,
  },
  customerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
  },
  customerLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 5,
  },
  customerText: {
    fontSize: 16,
    color: '#666',
    flex: 1,
  },
  pickupTimeSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: '#f8f9ff',
    padding: 8,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  pickupTimeLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 8,
  },
  pickupTimeText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  pickupTimeTBD: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FF9500',
    fontStyle: 'italic',
  },
  pickupLocationSection: {
    marginBottom: 8,
    backgroundColor: '#f8f9ff',
    padding: 8,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  pickupLocationLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  pickupLocationText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    lineHeight: 22,
    flexWrap: 'wrap',
  },
  deadlineText: {
    fontSize: 14,
    color: '#999',
  },
  acceptButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
    marginBottom: 8,
  },
  acceptButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContainer: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 10,
    width: '80%',
    maxHeight: '80%',
    alignItems: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 5,
  },
  modalContent: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalIcon: {
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 16,
    color: '#333',
    textAlign: 'center',
    marginBottom: 10,
  },
  deliveryDetails: {
    marginBottom: 10,
  },
  deliveryDetailText: {
    fontSize: 16,
    color: '#666',
  },
  bold: {
    fontWeight: 'bold',
  },
  warningText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  cancelButton: {
    padding: 10,
    borderRadius: 5,
    backgroundColor: '#dc3545',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  confirmButton: {
    padding: 10,
    borderRadius: 5,
    backgroundColor: '#28a745',
  },
  confirmButtonDisabled: {
    backgroundColor: '#ccc',
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  pastOrdersContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  pastOrdersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  backButton: {
    padding: 5,
  },
  pastOrdersTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 10,
  },
  pastOrdersTabContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  pastOrdersTab: {
    flex: 1,
    padding: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activePastOrdersTab: {
    borderBottomColor: '#007AFF',
  },
  pastOrdersTabText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#666',
  },
  activePastOrdersTabText: {
    color: '#007AFF',
  },
  pastOrdersList: {
    flex: 1,
  },
  pastOrderCard: {
    backgroundColor: '#f8f9fa',
    borderLeftWidth: 4,
    borderLeftColor: '#28a745',
  },
  orderTypeBadge: {
    backgroundColor: '#28a745',
    padding: 4,
    borderRadius: 4,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  orderTypeText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fff',
  },
  fulfillmentDateSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    backgroundColor: '#e8f5e8',
    padding: 8,
    borderRadius: 6,
  },
  fulfillmentDateText: {
    fontSize: 14,
    color: '#28a745',
    fontWeight: '600',
    marginLeft: 4,
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 4,
    backgroundColor: '#f0f0f0',
  },
  chatButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#007AFF',
    marginLeft: 4,
  },
  editProfileContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  editProfileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  editProfileTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 10,
  },
  editProfileForm: {
    flex: 1,
  },
  formSection: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  textInput: {
    fontSize: 16,
    color: '#666',
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 10,
    borderRadius: 5,
  },
  roleSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  roleOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderWidth: 2,
    borderColor: '#e1e5e9',
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
  },
  roleOptionActive: {
    borderColor: '#007AFF',
    backgroundColor: '#007AFF',
  },
  roleOptionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginLeft: 8,
  },
  roleOptionTextActive: {
    color: '#fff',
  },
  editProfileActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
  },
  cancelEditButton: {
    padding: 10,
    borderRadius: 5,
    backgroundColor: '#dc3545',
  },
  cancelEditButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  saveProfileButton: {
    padding: 10,
    borderRadius: 5,
    backgroundColor: '#28a745',
  },
  saveProfileButtonDisabled: {
    backgroundColor: '#ccc',
  },
  saveProfileButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  deliveryActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  pickupButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
  },
  routeButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
  },
  deliveredButton: {
    backgroundColor: '#28a745',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    marginLeft: 8,
  },
  locationStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationStatusText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 4,
  },
  locationActiveText: {
    fontWeight: 'bold',
  },
  onTheWayActions: {
    flexDirection: 'column',
    marginTop: 8,
  },
  onTheWayButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  pauseLocationButton: {
    backgroundColor: '#FF3B30',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  resumeLocationButton: {
    backgroundColor: '#28a745',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  locationActionButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#fff',
    marginLeft: 4,
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  locationTrackingSection: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#f8f9ff',
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  locationTrackingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationTrackingTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#007AFF',
    marginLeft: 8,
  },
  trackLocationButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 6,
  },
  trackLocationButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#fff',
    marginLeft: 8,
  },
  locationTrackerContainer: {
    marginTop: 8,
  },
  hideLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    borderRadius: 4,
    backgroundColor: '#f0f0f0',
    alignSelf: 'flex-end',
    marginBottom: 8,
  },
  hideLocationButtonText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
}); 