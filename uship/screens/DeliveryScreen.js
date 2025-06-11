import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  Alert,
  RefreshControl,
  ScrollView,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createConversationForOrder } from './MessagingScreen';

export default function DeliveryScreen() {
  const [availableOrders, setAvailableOrders] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Negotiation modal states
  const [showNegotiationModal, setShowNegotiationModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [negotiationData, setNegotiationData] = useState({
    pickupAddress: '',
    pickupSuggestions: [],
    showPickupSuggestions: false,
    destinationAddress: '',
    destinationSuggestions: [],
    showDestinationSuggestions: false,
    proposedPrice: '',
    negotiationType: 'counter' // 'accept' or 'counter'
  });
  const [pickupSearchTimeout, setPickupSearchTimeout] = useState(null);
  const [destinationSearchTimeout, setDestinationSearchTimeout] = useState(null);
  
  // New state for start/destination-based ranking
  const [userStart, setUserStart] = useState('');
  const [userDestination, setUserDestination] = useState('');
  const [startSuggestions, setStartSuggestions] = useState([]);
  const [destinationSuggestions, setDestinationSuggestions] = useState([]);
  const [showStartSuggestions, setShowStartSuggestions] = useState(false);
  const [showDestinationSuggestions, setShowDestinationSuggestions] = useState(false);
  const [selectedStart, setSelectedStart] = useState(null);
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [ordersWithDistance, setOrdersWithDistance] = useState([]);
  const [loadingDistances, setLoadingDistances] = useState(false);
  
  // Cache for coordinates to avoid repeated API calls
  const [coordinateCache, setCoordinateCache] = useState({});
  const [startSearchTimeout, setStartSearchTimeout] = useState(null);
  const [routeDestinationSearchTimeout, setRouteDestinationSearchTimeout] = useState(null);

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
      calculateOrderDistances();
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
      // We'll filter out current user's orders and expired orders in JavaScript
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

  // Address search functionality - using Google Places API
  const searchAddress = async (query) => {
    if (query.length < 3) return [];
    
    // Google Places API key
    const GOOGLE_PLACES_API_KEY = 'REDACTED';
    
    try {
      // Use Google Places Autocomplete API
      const autocompleteUrl = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&components=country:us&types=address&key=${GOOGLE_PLACES_API_KEY}`;
      
      const autocompleteResponse = await fetch(autocompleteUrl);
      const autocompleteData = await autocompleteResponse.json();
      
      if (autocompleteData.status === 'OK' && autocompleteData.predictions) {
        // Get detailed information for each prediction to get coordinates
        const detailedSuggestions = await Promise.all(
          autocompleteData.predictions.slice(0, 5).map(async (prediction) => {
            try {
              const detailUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${prediction.place_id}&fields=geometry,formatted_address&key=${GOOGLE_PLACES_API_KEY}`;
              const detailResponse = await fetch(detailUrl);
              const detailData = await detailResponse.json();
              
              if (detailData.status === 'OK' && detailData.result && detailData.result.geometry) {
                return {
                  display_name: prediction.description,
                  lat: detailData.result.geometry.location.lat,
                  lon: detailData.result.geometry.location.lng,
                  place_id: prediction.place_id,
                  formatted_address: detailData.result.formatted_address
                };
              }
              return null;
            } catch (error) {
              console.error('Error getting place details for:', prediction.place_id, error);
              return null;
            }
          })
        );
        
        const validSuggestions = detailedSuggestions.filter(s => s !== null);
        return validSuggestions;
      } else if (autocompleteData.status === 'ZERO_RESULTS') {
        return [];
      } else {
        console.error('Google Places API error:', autocompleteData.status, autocompleteData.error_message);
        return [];
      }
    } catch (error) {
      console.error('Google Places API error:', error);
      return [];
    }
  };

  const handleStartChange = async (text) => {
    setUserStart(text);
    
    // Clear previous timeout
    if (startSearchTimeout) {
      clearTimeout(startSearchTimeout);
    }
    
    if (text.length >= 3) {
      // Debounce the search
      const timeout = setTimeout(async () => {
        const suggestions = await searchAddress(text);
        setStartSuggestions(suggestions);
        setShowStartSuggestions(true);
      }, 500); // Wait 500ms after user stops typing
      
      setStartSearchTimeout(timeout);
    } else {
      setShowStartSuggestions(false);
      setSelectedStart(null);
    }
  };

  const handleDestinationChange = async (text) => {
    setUserDestination(text);
    
    // Clear previous timeout
    if (routeDestinationSearchTimeout) {
      clearTimeout(routeDestinationSearchTimeout);
    }
    
    if (text.length >= 3) {
      // Debounce the search
      const timeout = setTimeout(async () => {
        const suggestions = await searchAddress(text);
        setDestinationSuggestions(suggestions);
        setShowDestinationSuggestions(true);
      }, 500); // Wait 500ms after user stops typing
      
      setRouteDestinationSearchTimeout(timeout);
    } else {
      setShowDestinationSuggestions(false);
      setSelectedDestination(null);
    }
  };

  const selectStartAddress = (suggestion) => {
    setUserStart(suggestion.display_name);
    setSelectedStart(suggestion);
    setShowStartSuggestions(false);
  };

  const selectDestinationAddress = (suggestion) => {
    setUserDestination(suggestion.display_name);
    setSelectedDestination(suggestion);
    setShowDestinationSuggestions(false);
  };

  // Negotiation functions
  const openNegotiationModal = (order) => {
    setSelectedOrder(order);
    setNegotiationData({
      pickupAddress: order.pickupAddress,
      pickupSuggestions: [],
      showPickupSuggestions: false,
      destinationAddress: order.destinationAddress,
      destinationSuggestions: [],
      showDestinationSuggestions: false,
      proposedPrice: order.bidPrice.toString(),
      negotiationType: 'counter'
    });
    setShowNegotiationModal(true);
  };

  const handleNegotiationPickupChange = async (text) => {
    setNegotiationData(prev => ({ ...prev, pickupAddress: text }));
    
    // Clear previous timeout
    if (pickupSearchTimeout) {
      clearTimeout(pickupSearchTimeout);
    }
    
    if (text.length >= 3) {
      const timeout = setTimeout(async () => {
        const suggestions = await searchAddress(text);
        setNegotiationData(prev => ({ 
          ...prev, 
          pickupSuggestions: suggestions,
          showPickupSuggestions: true 
        }));
      }, 500);
      
      setPickupSearchTimeout(timeout);
    } else {
      setNegotiationData(prev => ({ 
        ...prev, 
        showPickupSuggestions: false 
      }));
    }
  };

  const handleNegotiationDestinationChange = async (text) => {
    setNegotiationData(prev => ({ ...prev, destinationAddress: text }));
    
    // Clear previous timeout
    if (destinationSearchTimeout) {
      clearTimeout(destinationSearchTimeout);
    }
    
    if (text.length >= 3) {
      const timeout = setTimeout(async () => {
        const suggestions = await searchAddress(text);
        setNegotiationData(prev => ({ 
          ...prev, 
          destinationSuggestions: suggestions,
          showDestinationSuggestions: true 
        }));
      }, 500);
      
      setDestinationSearchTimeout(timeout);
    } else {
      setNegotiationData(prev => ({ 
        ...prev, 
        showDestinationSuggestions: false 
      }));
    }
  };

  const selectNegotiationPickupAddress = (suggestion) => {
    setNegotiationData(prev => ({
      ...prev,
      pickupAddress: suggestion.display_name,
      showPickupSuggestions: false
    }));
  };

  const selectNegotiationDestinationAddress = (suggestion) => {
    setNegotiationData(prev => ({
      ...prev,
      destinationAddress: suggestion.display_name,
      showDestinationSuggestions: false
    }));
  };

  const submitNegotiation = async () => {
    if (negotiationData.negotiationType === 'accept') {
      // Accept as-is
      await acceptOrder(selectedOrder);
      setShowNegotiationModal(false);
      return;
    }

    // Validate negotiation data
    if (!negotiationData.pickupAddress || !negotiationData.destinationAddress || !negotiationData.proposedPrice) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    const proposedPriceNum = parseFloat(negotiationData.proposedPrice);
    if (isNaN(proposedPriceNum) || proposedPriceNum <= 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return;
    }

    try {
      // Send negotiation message
      await sendNegotiationMessage(selectedOrder, {
        pickupAddress: negotiationData.pickupAddress,
        destinationAddress: negotiationData.destinationAddress,
        proposedPrice: proposedPriceNum,
        driverInfo: {
          driverId: currentUser.id,
          driverName: currentUser.username,
          driverEmail: currentUser.email,
          driverPhone: currentUser.phoneNumber
        }
      });

      Alert.alert('Success', 'Your negotiation proposal has been sent to the customer!');
      setShowNegotiationModal(false);
      
    } catch (error) {
      console.error('Error sending negotiation:', error);
      Alert.alert('Error', 'Failed to send negotiation proposal');
    }
  };

  const sendNegotiationMessage = async (order, proposalData) => {
    try {
      const { db } = await import('../config/firebase');
      const { collection, addDoc, query, where, getDocs, doc, updateDoc } = await import('firebase/firestore');

      // Check if conversation already exists between driver and customer
      const conversationsRef = collection(db, 'conversations');
      const existingConvoQuery = query(
        conversationsRef,
        where('participant1Id', 'in', [order.userId, currentUser.id]),
        where('participant2Id', 'in', [order.userId, currentUser.id])
      );
      
      const existingSnapshot = await getDocs(existingConvoQuery);
      
      let conversationId = null;
      existingSnapshot.forEach((doc) => {
        const data = doc.data();
        if ((data.participant1Id === order.userId && data.participant2Id === currentUser.id) ||
            (data.participant1Id === currentUser.id && data.participant2Id === order.userId)) {
          conversationId = doc.id;
        }
      });

      // Create conversation if it doesn't exist
      if (!conversationId) {
        const conversationData = {
          orderId: order.id,
          participant1Id: order.userId,
          participant1Name: order.userName,
          participant1Email: order.userEmail,
          participant2Id: currentUser.id,
          participant2Name: currentUser.username,
          participant2Email: currentUser.email,
          lastMessage: '',
          lastMessageAt: new Date(),
          lastMessageBy: currentUser.id,
          createdAt: new Date(),
        };

        const docRef = await addDoc(conversationsRef, conversationData);
        conversationId = docRef.id;
      }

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

      // Add negotiation message
      const messageData = {
        conversationId: conversationId,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: messageText,
        createdAt: new Date(),
        messageType: 'negotiation',
        negotiationData: {
          orderId: order.id,
          pickupAddress: proposalData.pickupAddress,
          destinationAddress: proposalData.destinationAddress,
          proposedPrice: proposalData.proposedPrice,
          driverInfo: proposalData.driverInfo,
          status: 'pending' // pending, accepted, declined
        }
      };

      await addDoc(collection(db, 'messages'), messageData);

      // Update conversation's last message info
      const conversationRef = doc(db, 'conversations', conversationId);
      await updateDoc(conversationRef, {
        lastMessage: messageText,
        lastMessageAt: new Date(),
        lastMessageBy: currentUser.id,
      });

    } catch (error) {
      console.error('Error sending negotiation message:', error);
      throw error;
    }
  };

  // Calculate distance between two points using Haversine formula
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 3959; // Earth's radius in miles
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in miles
  };

  // Get coordinates for an address with caching - using Google Places API
  const getCoordinates = async (address) => {
    // Check cache first
    if (coordinateCache[address]) {
      return coordinateCache[address];
    }
    
    // Google Places API key
    const GOOGLE_PLACES_API_KEY = 'REDACTED';
    
    try {
      // Use Google Places Autocomplete to find the place
      const autocompleteUrl = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(address)}&components=country:us&types=address&key=${GOOGLE_PLACES_API_KEY}`;
      const autocompleteResponse = await fetch(autocompleteUrl);
      const autocompleteData = await autocompleteResponse.json();
      
      if (autocompleteData.status === 'OK' && autocompleteData.predictions && autocompleteData.predictions.length > 0) {
        // Get the first (best) prediction
        const prediction = autocompleteData.predictions[0];
        
        // Get detailed place information including coordinates
        const detailUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${prediction.place_id}&fields=geometry&key=${GOOGLE_PLACES_API_KEY}`;
        const detailResponse = await fetch(detailUrl);
        const detailData = await detailResponse.json();
        
        if (detailData.status === 'OK' && detailData.result && detailData.result.geometry) {
          const coords = {
            lat: detailData.result.geometry.location.lat,
            lon: detailData.result.geometry.location.lng
          };
          
          // Cache the result
          setCoordinateCache(prev => ({
            ...prev,
            [address]: coords
          }));
          
          return coords;
        }
      }
      
      // If Google Places fails, return null
      console.log('No coordinates found for address:', address);
      return null;
    } catch (error) {
      console.error('Error getting coordinates from Google Places:', error);
      return null;
    }
  };

  const calculateOrderDistances = async () => {
    if (!selectedStart || !selectedDestination) return;
    
    setLoadingDistances(true);
    
    try {
      const ordersWithDistanceData = await Promise.all(
        availableOrders.map(async (order) => {
          try {
            // Get coordinates for pickup and dropoff addresses
            const pickupCoords = await getCoordinates(order.pickupAddress);
            const dropoffCoords = await getCoordinates(order.destinationAddress);
            
            if (!pickupCoords || !dropoffCoords) {
              return { ...order, extraDistance: 999999 }; // Put at end if can't calculate
            }

            // Calculate distances
            const directDistance = calculateDistance(
              selectedStart.lat, selectedStart.lon,
              selectedDestination.lat, selectedDestination.lon
            );
            
            const detourDistance = calculateDistance(
              selectedStart.lat, selectedStart.lon,
              pickupCoords.lat, pickupCoords.lon
            ) + calculateDistance(
              pickupCoords.lat, pickupCoords.lon,
              dropoffCoords.lat, dropoffCoords.lon
            ) + calculateDistance(
              dropoffCoords.lat, dropoffCoords.lon,
              selectedDestination.lat, selectedDestination.lon
            );

            const extraDistance = detourDistance - directDistance;

            return {
              ...order,
              extraDistance: extraDistance,
              directDistance: directDistance,
              detourDistance: detourDistance
            };
          } catch (error) {
            console.error('Error calculating distance for order:', order.id, error);
            return { ...order, extraDistance: 999999 };
          }
        })
      );

      // Sort by extra distance (least extra distance first)
      ordersWithDistanceData.sort((a, b) => a.extraDistance - b.extraDistance);
      
      setOrdersWithDistance(ordersWithDistanceData);
    } catch (error) {
      console.error('Error calculating order distances:', error);
      setOrdersWithDistance(availableOrders);
    }
    
    setLoadingDistances(false);
  };

  const handleAcceptOrder = (order) => {
    openNegotiationModal(order);
  };

  const acceptOrder = async (order) => {
    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc } = await import('firebase/firestore');

      // Create driver info object
      const driverInfo = {
        driverId: currentUser.id,
        driverName: currentUser.username,
        driverEmail: currentUser.email,
        driverPhone: currentUser.phoneNumber
      };

      // Update the order with acceptance info
      const orderRef = doc(db, 'orders', order.id);
      await updateDoc(orderRef, {
        accepted: 'yes',
        acceptedBy: driverInfo,
        acceptedAt: new Date(),
        status: 'accepted',
        updatedAt: new Date()
      });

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
            { text: 'View Messages', onPress: () => {
              // You could navigate to messages tab here if needed
              // For now, just close the alert
            }},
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

  const onRefresh = () => {
    setRefreshing(true);
    loadAvailableOrders();
  };

  const formatDate = (date) => {
    if (!date) return '';
    const d = date.toDate ? date.toDate() : new Date(date);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  };

  const renderOrderItem = ({ item: order }) => {
    const getDeadlineInfo = (deadline) => {
      if (!deadline) return null;
      
      const deadlineDate = new Date(deadline);
      const now = new Date();
      const hoursUntilDeadline = (deadlineDate - now) / (1000 * 60 * 60);
      
      let urgencyColor = '#28a745'; // Green for plenty of time
      let urgencyText = 'Plenty of time';
      
      if (hoursUntilDeadline <= 24) {
        urgencyColor = '#dc3545'; // Red for urgent
        urgencyText = 'URGENT';
      } else if (hoursUntilDeadline <= 48) {
        urgencyColor = '#FFA500'; // Orange for soon
        urgencyText = 'Soon';
      }
      
      return {
        color: urgencyColor,
        text: urgencyText,
        formatted: deadlineDate.toLocaleDateString() + ' ' + deadlineDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
      };
    };

    const deadlineInfo = getDeadlineInfo(order.deadline);

    return (
      <View style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <Text style={styles.priceText}>${order.bidPrice}</Text>
          <Text style={styles.dateText}>{formatDate(order.createdAt)}</Text>
        </View>

        {/* Distance Information */}
        {order.extraDistance !== undefined && order.extraDistance < 999999 && (
          <View style={styles.distanceSection}>
            <Text style={styles.distanceLabel}>Extra Distance:</Text>
            <Text style={[styles.distanceText, { color: order.extraDistance <= 10 ? '#28a745' : order.extraDistance <= 25 ? '#FFA500' : '#dc3545' }]}>
              +{order.extraDistance.toFixed(1)} miles
            </Text>
          </View>
        )}

        {/* Deadline Section */}
        {deadlineInfo && (
          <View style={styles.deadlineSection}>
            <Text style={styles.deadlineLabel}>Deadline:</Text>
            <Text style={[styles.deadlineText, { color: deadlineInfo.color }]}>
              {deadlineInfo.formatted} ({deadlineInfo.text})
            </Text>
          </View>
        )}
        
        <View style={styles.addressSection}>
          <Text style={styles.addressLabel}>Pickup:</Text>
          <Text style={styles.addressText}>{order.pickupAddress}</Text>
        </View>
        
        <View style={styles.addressSection}>
          <Text style={styles.addressLabel}>Destination:</Text>
          <Text style={styles.addressText}>{order.destinationAddress}</Text>
        </View>
        
        <View style={styles.packageInfo}>
          <Text style={styles.packageLabel}>Package:</Text>
          <Text style={styles.packageText}>{order.packageDescription}</Text>
          <Text style={styles.dimensionsText}>
            {order.length}" × {order.width}" × {order.height}" • {order.weight} lbs
          </Text>
        </View>

        <View style={styles.customerInfo}>
          <Text style={styles.customerLabel}>Customer:</Text>
          <Text style={styles.customerText}>{order.userName}</Text>
        </View>

        {order.notes && (
          <View style={styles.notesSection}>
            <Text style={styles.notesLabel}>Notes:</Text>
            <Text style={styles.notesText}>{order.notes}</Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.acceptButton}
          onPress={() => handleAcceptOrder(order)}
        >
          <Text style={styles.acceptButtonText}>Make Offer</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderSuggestion = ({ item, isStart }) => {
    return (
      <TouchableOpacity
        style={styles.suggestionItem}
        onPress={() => isStart ? selectStartAddress(item) : selectDestinationAddress(item)}
      >
        <Text style={styles.suggestionText}>{item.display_name}</Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading available orders...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Available Deliveries</Text>
      
      {/* Start and Destination Input Section */}
      <View style={styles.routeSection}>
        <Text style={styles.routeSectionTitle}>Your Route (Optional)</Text>
        <Text style={styles.routeSubtitle}>Enter your start and end locations to see orders ranked by convenience</Text>
        
        {/* Start Address */}
        <View style={styles.addressInputSection}>
          <Text style={styles.inputLabel}>From:</Text>
          <TextInput
            style={styles.routeInput}
            placeholder="Where are you starting from?"
            value={userStart}
            onChangeText={handleStartChange}
            onFocus={() => {
              if (startSuggestions.length > 0) {
                setShowStartSuggestions(true);
              }
            }}
          />
          {showStartSuggestions && startSuggestions.length > 0 && (
            <ScrollView style={styles.suggestionsContainer} nestedScrollEnabled={true}>
              {startSuggestions.map((item, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.suggestionItem}
                  onPress={() => selectStartAddress(item)}
                >
                  <Text style={styles.suggestionText}>{item.display_name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Destination Address */}
        <View style={styles.addressInputSection}>
          <Text style={styles.inputLabel}>To:</Text>
          <TextInput
            style={styles.routeInput}
            placeholder="Where are you going?"
            value={userDestination}
            onChangeText={handleDestinationChange}
            onFocus={() => {
              if (destinationSuggestions.length > 0) {
                setShowDestinationSuggestions(true);
              }
            }}
          />
          {showDestinationSuggestions && destinationSuggestions.length > 0 && (
            <ScrollView style={styles.suggestionsContainer} nestedScrollEnabled={true}>
              {destinationSuggestions.map((item, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.suggestionItem}
                  onPress={() => selectDestinationAddress(item)}
                >
                  <Text style={styles.suggestionText}>{item.display_name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {loadingDistances && (
          <Text style={styles.calculatingText}>📍 Calculating distances...</Text>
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
        />
      )}

      {/* Negotiation Modal */}
      <Modal
        visible={showNegotiationModal}
        animationType="slide"
        onRequestClose={() => setShowNegotiationModal(false)}
      >
        <KeyboardAvoidingView 
          style={styles.negotiationContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Modal Header */}
          <View style={styles.negotiationHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setShowNegotiationModal(false)}
            >
              <Text style={styles.backButtonText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.negotiationTitle}>Order Negotiation</Text>
            <View style={styles.headerSpacer} />
          </View>

          <ScrollView style={styles.negotiationContent} showsVerticalScrollIndicator={false}>
            {selectedOrder && (
              <View style={styles.orderSummary}>
                <Text style={styles.orderSummaryTitle}>Original Order</Text>
                <Text style={styles.orderSummaryText}>Pickup: {selectedOrder.pickupAddress}</Text>
                <Text style={styles.orderSummaryText}>Destination: {selectedOrder.destinationAddress}</Text>
                <Text style={styles.orderSummaryText}>Price: ${selectedOrder.bidPrice}</Text>
                <Text style={styles.orderSummaryText}>Package: {selectedOrder.packageDescription}</Text>
              </View>
            )}

            {/* Negotiation Type Selection */}
            <View style={styles.negotiationTypeSection}>
              <Text style={styles.sectionTitle}>Choose Your Response:</Text>
              
              <TouchableOpacity
                style={[
                  styles.negotiationTypeButton,
                  negotiationData.negotiationType === 'accept' && styles.negotiationTypeButtonSelected
                ]}
                onPress={() => setNegotiationData(prev => ({ ...prev, negotiationType: 'accept' }))}
              >
                <Text style={[
                  styles.negotiationTypeButtonText,
                  negotiationData.negotiationType === 'accept' && styles.negotiationTypeButtonTextSelected
                ]}>✅ Accept As-Is</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[
                  styles.negotiationTypeButton,
                  negotiationData.negotiationType === 'counter' && styles.negotiationTypeButtonSelected
                ]}
                onPress={() => setNegotiationData(prev => ({ ...prev, negotiationType: 'counter' }))}
              >
                <Text style={[
                  styles.negotiationTypeButtonText,
                  negotiationData.negotiationType === 'counter' && styles.negotiationTypeButtonTextSelected
                ]}>💼 Make Counter-Offer</Text>
              </TouchableOpacity>
            </View>

            {/* Counter-offer details (only show if counter is selected) */}
            {negotiationData.negotiationType === 'counter' && (
              <View style={styles.counterOfferSection}>
                <Text style={styles.sectionTitle}>Your Counter-Offer:</Text>
                
                {/* Pickup Address */}
                <View style={styles.addressInputSection}>
                  <Text style={styles.inputLabel}>Pickup Address:</Text>
                  <TextInput
                    style={styles.negotiationInput}
                    placeholder="Modify pickup address..."
                    value={negotiationData.pickupAddress}
                    onChangeText={handleNegotiationPickupChange}
                  />
                  {negotiationData.showPickupSuggestions && negotiationData.pickupSuggestions.length > 0 && (
                    <ScrollView style={styles.suggestionsList} nestedScrollEnabled={true}>
                      {negotiationData.pickupSuggestions.map((item, index) => (
                        <TouchableOpacity
                          key={index}
                          style={styles.suggestionItem}
                          onPress={() => selectNegotiationPickupAddress(item)}
                        >
                          <Text style={styles.suggestionText}>{item.display_name}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>

                {/* Destination Address */}
                <View style={styles.addressInputSection}>
                  <Text style={styles.inputLabel}>Destination Address:</Text>
                  <TextInput
                    style={styles.negotiationInput}
                    placeholder="Modify destination address..."
                    value={negotiationData.destinationAddress}
                    onChangeText={handleNegotiationDestinationChange}
                  />
                  {negotiationData.showDestinationSuggestions && negotiationData.destinationSuggestions.length > 0 && (
                    <ScrollView style={styles.suggestionsList} nestedScrollEnabled={true}>
                      {negotiationData.destinationSuggestions.map((item, index) => (
                        <TouchableOpacity
                          key={index}
                          style={styles.suggestionItem}
                          onPress={() => selectNegotiationDestinationAddress(item)}
                        >
                          <Text style={styles.suggestionText}>{item.display_name}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>

                {/* Price */}
                <View style={styles.priceInputSection}>
                  <Text style={styles.inputLabel}>Your Price ($):</Text>
                  <TextInput
                    style={styles.negotiationInput}
                    placeholder="Enter your proposed price"
                    value={negotiationData.proposedPrice}
                    onChangeText={(text) => setNegotiationData(prev => ({ ...prev, proposedPrice: text }))}
                    keyboardType="numeric"
                  />
                </View>
              </View>
            )}

            {/* Submit Button */}
            <TouchableOpacity
              style={styles.submitNegotiationButton}
              onPress={submitNegotiation}
            >
              <Text style={styles.submitNegotiationButtonText}>
                {negotiationData.negotiationType === 'accept' ? '✅ Accept Order' : '💼 Send Counter-Offer'}
              </Text>
            </TouchableOpacity>

            <View style={styles.bottomPadding} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: '#333',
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
  },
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
  packageText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  dimensionsText: {
    fontSize: 12,
    color: '#666',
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
  acceptButton: {
    backgroundColor: '#28a745',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  acceptButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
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
    color: '#333',
  },
  distanceSection: {
    marginBottom: 8,
  },
  distanceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 2,
  },
  distanceText: {
    fontSize: 14,
    color: '#333',
  },
  routeSection: {
    marginBottom: 20,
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
  addressInputSection: {
    marginBottom: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 2,
  },
  routeInput: {
    fontSize: 14,
    color: '#333',
    padding: 10,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
  },
  suggestionsContainer: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
    padding: 10,
    marginTop: 5,
    maxHeight: 200,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
  },
  suggestionText: {
    fontSize: 14,
    color: '#333',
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
  negotiationContainer: {
    flex: 1,
    backgroundColor: 'white',
  },
  negotiationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
  },
  backButton: {
    padding: 5,
  },
  backButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  negotiationTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  headerSpacer: {
    flex: 1,
  },
  negotiationContent: {
    flex: 1,
    padding: 10,
  },
  orderSummary: {
    marginBottom: 20,
  },
  orderSummaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  orderSummaryText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  negotiationTypeSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  negotiationTypeButton: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 5,
    marginBottom: 5,
  },
  negotiationTypeButtonSelected: {
    borderColor: '#28a745',
  },
  negotiationTypeButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  negotiationTypeButtonTextSelected: {
    color: '#28a745',
  },
  counterOfferSection: {
    marginBottom: 20,
  },
  priceInputSection: {
    marginBottom: 10,
  },
  negotiationInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  suggestionsList: {
    backgroundColor: '#fff',
    borderRadius: 8,
    marginTop: -10,
    marginBottom: 10,
    maxHeight: 150,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  submitNegotiationButton: {
    backgroundColor: '#28a745',
    padding: 12,
    borderRadius: 5,
    alignItems: 'center',
  },
  submitNegotiationButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  bottomPadding: {
    flex: 1,
  },
}); 