import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  TextInput,
  Alert,
  RefreshControl,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';

export default function MessagingScreen() {
  const [conversations, setConversations] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [showChatModal, setShowChatModal] = useState(false);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [messagesLoading, setMessagesLoading] = useState(false);
  
  // Pickup time scheduling states
  const [showPickupTimeModal, setShowPickupTimeModal] = useState(false);
  const [ordersForConversation, setOrdersForConversation] = useState([]);
  const [selectedOrders, setSelectedOrders] = useState([]);
  const [pickupTime, setPickupTime] = useState('');
  const [loadingOrders, setLoadingOrders] = useState(false);
  
  // Date/time picker states
  const [pickupDate, setPickupDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Negotiation response states
  const [showNegotiationResponseModal, setShowNegotiationResponseModal] = useState(false);
  const [selectedNegotiation, setSelectedNegotiation] = useState(null);
  const [responseType, setResponseType] = useState('accept'); // accept, decline, counter
  const [showNegotiationResponseInChat, setShowNegotiationResponseInChat] = useState(false);
  const [counterNegotiationData, setCounterNegotiationData] = useState({
    pickupAddress: '',
    destinationAddress: '',
    proposedPrice: '',
    pickupSuggestions: [],
    destinationSuggestions: [],
    showPickupSuggestions: false,
    showDestinationSuggestions: false
  });
  const [negotiationPickupTimeout, setNegotiationPickupTimeout] = useState(null);
  const [negotiationDestinationTimeout, setNegotiationDestinationTimeout] = useState(null);

  useEffect(() => {
    loadCurrentUser();
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadConversations();
    }
  }, [currentUser]);

  useEffect(() => {
    console.log('Pickup time modal visibility changed:', showPickupTimeModal);
    if (showPickupTimeModal) {
      console.log('Modal is now visible');
    }
  }, [showPickupTimeModal]);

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

  const loadConversations = async () => {
    try {
      console.log('Loading conversations for user:', currentUser);
      console.log('Current user ID:', currentUser?.id);
      
      const { db } = await import('../config/firebase');
      const { collection, getDocs } = await import('firebase/firestore');

      // Get all conversations and filter in JavaScript to avoid composite index requirements
      const conversationsRef = collection(db, 'conversations');
      const querySnapshot = await getDocs(conversationsRef);
      const allConversations = [];
      
      querySnapshot.forEach((doc) => {
        allConversations.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log('All conversations from database:', allConversations);
      console.log('Number of total conversations:', allConversations.length);
      
      const convos = [];
      allConversations.forEach((data) => {
        console.log('Checking conversation:', {
          id: data.id,
          participant1Id: data.participant1Id,
          participant2Id: data.participant2Id,
          currentUserId: currentUser.id,
          participant1Match: data.participant1Id === currentUser.id,
          participant2Match: data.participant2Id === currentUser.id
        });
        
        // Filter for conversations involving current user
        if (data.participant1Id === currentUser.id || data.participant2Id === currentUser.id) {
          console.log('✅ Including conversation:', data.id);
          convos.push(data);
        } else {
          console.log('❌ Excluding conversation:', data.id);
        }
      });

      console.log('Filtered conversations for current user:', convos);
      console.log('Number of user conversations:', convos.length);

      // Sort by last message time in JavaScript
      convos.sort((a, b) => {
        const dateA = a.lastMessageAt?.toDate ? a.lastMessageAt.toDate() : new Date(a.lastMessageAt || 0);
        const dateB = b.lastMessageAt?.toDate ? b.lastMessageAt.toDate() : new Date(b.lastMessageAt || 0);
        return dateB - dateA;
      });

      // Only keep one conversation per unique user (most recent one)
      const uniqueConversations = [];
      const seenUsers = new Set();
      
      convos.forEach((conversation) => {
        const otherUserId = conversation.participant1Id === currentUser.id 
          ? conversation.participant2Id 
          : conversation.participant1Id;
        
        console.log('Processing conversation for unique check:', {
          conversationId: conversation.id,
          otherUserId: otherUserId,
          alreadySeen: seenUsers.has(otherUserId)
        });
        
        if (!seenUsers.has(otherUserId)) {
          seenUsers.add(otherUserId);
          uniqueConversations.push(conversation);
          console.log('✅ Added unique conversation:', conversation.id);
        } else {
          console.log('❌ Skipped duplicate conversation:', conversation.id);
        }
      });

      console.log('Unique conversations (one per user):', uniqueConversations);
      console.log('Final conversation count:', uniqueConversations.length);
      setConversations(uniqueConversations);
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
    setLoading(false);
    setRefreshing(false);
  };

  const loadConversationsSimple = async () => {
    // This function is no longer needed since we simplified the main function
    return loadConversations();
  };

  const openChat = async (conversation) => {
    setSelectedConversation(conversation);
    setShowChatModal(true);
    setMessagesLoading(true);
    await loadMessages(conversation.id);
  };

  const loadMessages = async (conversationId) => {
    try {
      console.log('Loading messages for conversation:', conversationId);
      
      const { db } = await import('../config/firebase');
      const { collection, query, where, getDocs } = await import('firebase/firestore');

      const messagesRef = collection(db, 'messages');
      const q = query(
        messagesRef,
        where('conversationId', '==', conversationId)
      );

      const querySnapshot = await getDocs(q);
      const msgs = [];
      
      querySnapshot.forEach((doc) => {
        msgs.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log('Raw messages from database:', msgs);

      // Sort by creation date in JavaScript instead of Firebase
      msgs.sort((a, b) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateA - dateB;
      });

      console.log('Sorted messages:', msgs);
      console.log('Current user ID for message rendering:', currentUser.id);
      setMessages(msgs);
    } catch (error) {
      console.error('Error loading messages:', error);
    }
    setMessagesLoading(false);
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation) return;

    try {
      const { db } = await import('../config/firebase');
      const { collection, addDoc, doc, updateDoc } = await import('firebase/firestore');

      // Add message to messages collection
      const messageData = {
        conversationId: selectedConversation.id,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: newMessage.trim(),
        createdAt: new Date(),
      };

      console.log('Sending message:', messageData);
      await addDoc(collection(db, 'messages'), messageData);

      // Update conversation's last message info
      const conversationRef = doc(db, 'conversations', selectedConversation.id);
      await updateDoc(conversationRef, {
        lastMessage: newMessage.trim(),
        lastMessageAt: new Date(),
        lastMessageBy: currentUser.id,
      });

      setNewMessage('');
      // Reload messages to show the new one
      await loadMessages(selectedConversation.id);
      // Reload conversations to update the preview
      loadConversations();

    } catch (error) {
      console.error('Error sending message:', error);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  const loadOrdersForConversation = async (conversation) => {
    setLoadingOrders(true);
    try {
      const { db } = await import('../config/firebase');
      const { collection, getDocs } = await import('firebase/firestore');

      const ordersRef = collection(db, 'orders');
      const querySnapshot = await getDocs(ordersRef);
      const orders = [];
      
      // Get the other participant's ID
      const otherParticipant = getOtherParticipant(conversation);
      const otherUserId = otherParticipant.id;
      
      querySnapshot.forEach((doc) => {
        const orderData = doc.data();
        
        // Include orders where:
        // 1. Current user created the order and other user accepted it, OR
        // 2. Other user created the order and current user accepted it
        const isMyOrderAcceptedByOther = orderData.userId === currentUser.id && 
                                        orderData.acceptedBy && 
                                        orderData.acceptedBy.driverId === otherUserId;
        
        const isOtherOrderAcceptedByMe = orderData.userId === otherUserId && 
                                        orderData.acceptedBy && 
                                        orderData.acceptedBy.driverId === currentUser.id;
        
        if (isMyOrderAcceptedByOther || isOtherOrderAcceptedByMe) {
          orders.push({
            id: doc.id,
            ...orderData,
          });
        }
      });

      // Sort by deadline then by creation date
      orders.sort((a, b) => {
        if (a.deadline && !b.deadline) return -1;
        if (!a.deadline && b.deadline) return 1;
        
        if (a.deadline && b.deadline) {
          const deadlineA = new Date(a.deadline);
          const deadlineB = new Date(b.deadline);
          return deadlineA - deadlineB;
        }
        
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateB - dateA;
      });

      setOrdersForConversation(orders);
    } catch (error) {
      console.error('Error loading orders for conversation:', error);
      Alert.alert('Error', 'Failed to load orders');
    }
    setLoadingOrders(false);
  };

  const openPickupTimeModal = () => {
    console.log('Opening pickup time scheduler...');
    console.log('Selected conversation:', selectedConversation);
    
    if (selectedConversation) {
      // Reset state when opening scheduler
      setSelectedOrders([]);
      setPickupTime('');
      setOrdersForConversation([]);
      setLoadingOrders(false);
      setPickupDate(new Date());
      setShowDatePicker(false);
      setShowTimePicker(false);
      
      // Close chat modal first, then show pickup modal
      setShowChatModal(false);
      
      // Show pickup modal after a brief delay to ensure chat modal is closed
      setTimeout(() => {
        setShowPickupTimeModal(true);
        loadOrdersForConversation(selectedConversation);
      }, 300);
    } else {
      Alert.alert('Error', 'No conversation selected');
    }
  };

  const toggleOrderSelection = (orderId) => {
    setSelectedOrders(prev => {
      if (prev.includes(orderId)) {
        return prev.filter(id => id !== orderId);
      } else {
        return [...prev, orderId];
      }
    });
  };

  const selectAllOrders = () => {
    if (selectedOrders.length === ordersForConversation.length) {
      setSelectedOrders([]);
    } else {
      setSelectedOrders(ordersForConversation.map(order => order.id));
    }
  };

  const schedulePickupTime = async () => {
    if (selectedOrders.length === 0) {
      Alert.alert('Error', 'Please select at least one order');
      return;
    }

    // Check if pickup time is in the future
    const now = new Date();
    if (pickupDate <= now) {
      Alert.alert('Error', 'Pickup time must be in the future');
      return;
    }

    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc, collection, addDoc } = await import('firebase/firestore');

      // Update selected orders with pickup time
      const updatePromises = selectedOrders.map(orderId => {
        const orderRef = doc(db, 'orders', orderId);
        return updateDoc(orderRef, {
          actualPickupTime: pickupDate.toISOString(),
          pickupTimeSetBy: currentUser.id,
          pickupTimeSetAt: new Date(),
          updatedAt: new Date()
        });
      });

      await Promise.all(updatePromises);

      // Send message about the scheduled pickup time
      const orderText = selectedOrders.length === 1 ? 'order' : 'orders';
      const messageText = `📅 Pickup time scheduled for ${selectedOrders.length} ${orderText}: ${pickupDate.toLocaleDateString()} at ${pickupDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
      
      const messageData = {
        conversationId: selectedConversation.id,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: messageText,
        createdAt: new Date(),
      };

      await addDoc(collection(db, 'messages'), messageData);

      // Update conversation's last message info
      const conversationRef = doc(db, 'conversations', selectedConversation.id);
      await updateDoc(conversationRef, {
        lastMessage: messageText,
        lastMessageAt: new Date(),
        lastMessageBy: currentUser.id,
      });

      Alert.alert('Success', 'Pickup time scheduled successfully!');
      
      // Reset and close modal
      setSelectedOrders([]);
      setPickupTime('');
      setPickupDate(new Date());
      setShowPickupTimeModal(false);
      
      // Reload messages and reopen chat
      await loadMessages(selectedConversation.id);
      loadConversations();
      
      // Reopen chat modal
      setTimeout(() => {
        setShowChatModal(true);
      }, 100);

    } catch (error) {
      console.error('Error scheduling pickup time:', error);
      Alert.alert('Error', 'Failed to schedule pickup time');
    }
  };

  const getOtherParticipant = (conversation) => {
    return conversation.participant1Id === currentUser.id 
      ? {
          id: conversation.participant2Id,
          name: conversation.participant2Name,
          email: conversation.participant2Email
        }
      : {
          id: conversation.participant1Id,
          name: conversation.participant1Name,
          email: conversation.participant1Email
        };
  };

  const formatTime = (date) => {
    if (!date) return '';
    const d = date.toDate ? date.toDate() : new Date(date);
    return d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  };

  const formatDate = (date) => {
    if (!date) return '';
    const d = date.toDate ? date.toDate() : new Date(date);
    const now = new Date();
    const today = now.toDateString();
    const messageDate = d.toDateString();
    
    if (messageDate === today) {
      return formatTime(date);
    } else {
      return d.toLocaleDateString();
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadConversations();
  };

  const renderConversationItem = ({ item: conversation }) => {
    const otherParticipant = getOtherParticipant(conversation);
    const isLastMessageMine = conversation.lastMessageBy === currentUser.id;
    
    return (
      <TouchableOpacity
        style={styles.conversationCard}
        onPress={() => openChat(conversation)}
      >
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {otherParticipant.name ? otherParticipant.name.charAt(0).toUpperCase() : '?'}
            </Text>
          </View>
        </View>
        
        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text style={styles.participantName}>{otherParticipant.name}</Text>
            <Text style={styles.timeText}>{formatDate(conversation.lastMessageAt)}</Text>
          </View>
          
          <Text style={styles.lastMessage} numberOfLines={1}>
            {conversation.lastMessage ? 
              `${isLastMessageMine ? 'You: ' : ''}${conversation.lastMessage}` : 
              'No messages yet'
            }
          </Text>
          
          {conversation.orderId && (
            <Text style={styles.orderInfo}>Order #{conversation.orderId.slice(-6)}</Text>
          )}
        </View>
        
        <Ionicons name="chevron-forward" size={20} color="#ccc" />
      </TouchableOpacity>
    );
  };

  const renderMessageItem = ({ item: message }) => {
    const isMyMessage = message.senderId === currentUser.id;
    const isSystemMessage = message.senderId === 'system';
    const isNegotiationMessage = message.messageType === 'negotiation';
    const isNegotiationResponse = message.messageType === 'negotiation_response';
    
    // System messages appear in the center
    if (isSystemMessage) {
      return (
        <View style={styles.systemMessageContainer}>
          <View style={styles.systemMessageBubble}>
            <Text style={styles.systemMessageText}>
              {message.message}
            </Text>
            <Text style={styles.systemMessageTime}>
              {formatTime(message.createdAt)}
            </Text>
          </View>
        </View>
      );
    }

    // Negotiation messages need special handling
    if (isNegotiationMessage) {
      // Only show response buttons for ORIGINAL negotiations (not responses) that are pending and not sent by current user
      const canRespond = !isMyMessage && 
                        message.messageType === 'negotiation' && // Only original negotiations, not responses
                        message.negotiationData && 
                        message.negotiationData.status === 'pending';
      
      return (
        <View style={[
          styles.messageContainer,
          isMyMessage ? styles.myMessageContainer : styles.theirMessageContainer
        ]}>
          <View style={[
            styles.messageBubble,
            styles.negotiationBubble,
            isMyMessage ? styles.myNegotiationBubble : styles.theirNegotiationBubble
          ]}>
            {!isMyMessage && (
              <Text style={styles.senderName}>{message.senderName}</Text>
            )}
            <Text style={[
              styles.messageText,
              isMyMessage ? styles.myMessageText : styles.theirMessageText
            ]}>
              {message.message}
            </Text>
            
            {/* Show response buttons ONLY for pending original negotiations received by current user */}
            {canRespond && (
              <View style={styles.negotiationActions}>
                <TouchableOpacity
                  style={styles.acceptNegotiationButton}
                  onPress={() => {
                    setSelectedNegotiation(message);
                    setResponseType('accept');
                    submitNegotiationResponse();
                  }}
                >
                  <Text style={styles.acceptNegotiationButtonText}>✅ Accept</Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={styles.rejectNegotiationButton}
                  onPress={() => {
                    setSelectedNegotiation(message);
                    setResponseType('reject');
                    submitNegotiationResponse();
                  }}
                >
                  <Text style={styles.rejectNegotiationButtonText}>❌ Reject</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Show status for completed negotiations */}
            {message.negotiationData && message.negotiationData.status !== 'pending' && (
              <View style={styles.negotiationStatus}>
                <Text style={[
                  styles.negotiationStatusText,
                  {
                    color: message.negotiationData.status === 'accept' ? '#28a745' :
                          message.negotiationData.status === 'reject' ? '#dc3545' : '#007AFF'
                  }
                ]}>
                  {message.negotiationData.status === 'accept' ? '✅ Accepted' :
                   message.negotiationData.status === 'reject' ? '❌ Rejected' : '💼 Countered'}
                </Text>
              </View>
            )}
            
            <Text style={[
              styles.messageTime,
              isMyMessage ? styles.myMessageTime : styles.theirMessageTime
            ]}>
              {formatTime(message.createdAt)}
            </Text>
          </View>
        </View>
      );
    }
    
    // Regular messages (existing code)
    return (
      <View style={[
        styles.messageContainer,
        isMyMessage ? styles.myMessageContainer : styles.theirMessageContainer
      ]}>
        <View style={[
          styles.messageBubble,
          isMyMessage ? styles.myMessageBubble : styles.theirMessageBubble
        ]}>
          {!isMyMessage && (
            <Text style={styles.senderName}>{message.senderName}</Text>
          )}
          <Text style={[
            styles.messageText,
            isMyMessage ? styles.myMessageText : styles.theirMessageText
          ]}>
            {message.message}
          </Text>
          <Text style={[
            styles.messageTime,
            isMyMessage ? styles.myMessageTime : styles.theirMessageTime
          ]}>
            {formatTime(message.createdAt)}
          </Text>
        </View>
      </View>
    );
  };

  // Address search functionality for negotiations - using Google Places API
  const searchAddressForNegotiation = async (query) => {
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

  const handleNegotiationPickupChange = async (text) => {
    setCounterNegotiationData(prev => ({ ...prev, pickupAddress: text }));
    
    // Clear previous timeout
    if (negotiationPickupTimeout) {
      clearTimeout(negotiationPickupTimeout);
    }
    
    if (text.length >= 3) {
      const timeout = setTimeout(async () => {
        const suggestions = await searchAddressForNegotiation(text);
        setCounterNegotiationData(prev => ({ 
          ...prev, 
          pickupSuggestions: suggestions,
          showPickupSuggestions: true 
        }));
      }, 500);
      
      setNegotiationPickupTimeout(timeout);
    } else {
      setCounterNegotiationData(prev => ({ 
        ...prev, 
        showPickupSuggestions: false 
      }));
    }
  };

  const handleNegotiationDestinationChange = async (text) => {
    setCounterNegotiationData(prev => ({ ...prev, destinationAddress: text }));
    
    // Clear previous timeout
    if (negotiationDestinationTimeout) {
      clearTimeout(negotiationDestinationTimeout);
    }
    
    if (text.length >= 3) {
      const timeout = setTimeout(async () => {
        const suggestions = await searchAddressForNegotiation(text);
        setCounterNegotiationData(prev => ({ 
          ...prev, 
          destinationSuggestions: suggestions,
          showDestinationSuggestions: true 
        }));
      }, 500);
      
      setNegotiationDestinationTimeout(timeout);
    } else {
      setCounterNegotiationData(prev => ({ 
        ...prev, 
        showDestinationSuggestions: false 
      }));
    }
  };

  const selectNegotiationPickupAddress = (suggestion) => {
    setCounterNegotiationData(prev => ({
      ...prev,
      pickupAddress: suggestion.display_name,
      showPickupSuggestions: false
    }));
  };

  const selectNegotiationDestinationAddress = (suggestion) => {
    setCounterNegotiationData(prev => ({
      ...prev,
      destinationAddress: suggestion.display_name,
      showDestinationSuggestions: false
    }));
  };

  const openNegotiationResponseModal = (message) => {
    setSelectedNegotiation(message);
    setResponseType('accept');
    setCounterNegotiationData({
      pickupAddress: message.negotiationData.pickupAddress,
      destinationAddress: message.negotiationData.destinationAddress,
      proposedPrice: message.negotiationData.proposedPrice.toString(),
      pickupSuggestions: [],
      destinationSuggestions: [],
      showPickupSuggestions: false,
      showDestinationSuggestions: false
    });
    
    // Show negotiation response interface within the chat
    setShowNegotiationResponseInChat(true);
  };

  const submitNegotiationResponse = async () => {
    if (!selectedNegotiation) return;

    try {
      const { db } = await import('../config/firebase');
      const { collection, addDoc, doc, updateDoc } = await import('firebase/firestore');

      let responseMessage = '';
      let updateOrder = false;

      if (responseType === 'accept') {
        // Accept the negotiation - update order
        updateOrder = true;
        responseMessage = `✅ I accept your offer for Order #${selectedNegotiation.negotiationData.orderId.slice(-6)}!`;
        
        // Update the order with the negotiated terms
        const orderRef = doc(db, 'orders', selectedNegotiation.negotiationData.orderId);
        await updateDoc(orderRef, {
          pickupAddress: selectedNegotiation.negotiationData.pickupAddress,
          destinationAddress: selectedNegotiation.negotiationData.destinationAddress,
          bidPrice: selectedNegotiation.negotiationData.proposedPrice,
          accepted: 'yes',
          acceptedBy: selectedNegotiation.negotiationData.driverInfo,
          acceptedAt: new Date(),
          status: 'accepted',
          updatedAt: new Date()
        });

      } else if (responseType === 'reject') {
        // Reject the negotiation - make order unfulfilled and available again
        responseMessage = `❌ I reject your offer for Order #${selectedNegotiation.negotiationData.orderId.slice(-6)}. The order is now available for other drivers.`;
        
        // Reset the order to unfulfilled state
        const orderRef = doc(db, 'orders', selectedNegotiation.negotiationData.orderId);
        await updateDoc(orderRef, {
          accepted: '', // Clear accepted status
          acceptedBy: null, // Clear driver info
          acceptedAt: null, // Clear acceptance time
          status: 'pending', // Back to pending
          updatedAt: new Date()
        });
      }

      // Send response message
      const messageData = {
        conversationId: selectedConversation.id,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: responseMessage,
        createdAt: new Date(),
        messageType: 'negotiation_response',
        negotiationData: {
          orderId: selectedNegotiation.negotiationData.orderId,
          originalNegotiation: selectedNegotiation.negotiationData,
          response: responseType,
          status: responseType
        }
      };

      await addDoc(collection(db, 'messages'), messageData);

      // Update conversation's last message info
      const conversationRef = doc(db, 'conversations', selectedConversation.id);
      await updateDoc(conversationRef, {
        lastMessage: responseMessage,
        lastMessageAt: new Date(),
        lastMessageBy: currentUser.id,
      });

      // Update the original negotiation message status
      const originalMessageRef = doc(db, 'messages', selectedNegotiation.id);
      await updateDoc(originalMessageRef, {
        'negotiationData.status': responseType
      });

      Alert.alert('Success', 'Your response has been sent!');
      setShowNegotiationResponseModal(false);
      
      // Hide negotiation interface and stay in chat
      setShowNegotiationResponseInChat(false);
      setSelectedNegotiation(null);
      
      // Reload messages and conversations
      await loadMessages(selectedConversation.id);
      loadConversations();

    } catch (error) {
      console.error('Error submitting negotiation response:', error);
      Alert.alert('Error', 'Failed to send response');
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading conversations...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Messages</Text>
      
      {conversations.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="chatbubbles-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No conversations yet</Text>
          <Text style={styles.emptySubtext}>Messages will appear here when you accept or create orders</Text>
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          renderItem={renderConversationItem}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Chat Modal */}
      <Modal
        visible={showChatModal}
        animationType="slide"
        onRequestClose={() => setShowChatModal(false)}
      >
        <KeyboardAvoidingView 
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Chat Header */}
          <View style={styles.chatHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                setShowChatModal(false);
              }}
            >
              <Ionicons name="arrow-back" size={24} color="#007AFF" />
            </TouchableOpacity>
            <Text style={styles.chatTitle}>
              {selectedConversation ? getOtherParticipant(selectedConversation).name : 'Chat'}
            </Text>
            <TouchableOpacity
              style={styles.pickupTimeButton}
              onPress={openPickupTimeModal}
            >
              <Ionicons name="time-outline" size={24} color="#007AFF" />
            </TouchableOpacity>
          </View>

          {/* Messages List */}
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessageItem}
            style={styles.messagesList}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
          />

          {/* Message Input */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.messageInput}
              placeholder="Type a message..."
              value={newMessage}
              onChangeText={setNewMessage}
              multiline={true}
              maxLength={500}
            />
            <TouchableOpacity
              style={[styles.sendButton, !newMessage.trim() && styles.sendButtonDisabled]}
              onPress={sendMessage}
              disabled={!newMessage.trim()}
            >
              <Ionicons name="send" size={20} color={newMessage.trim() ? "#007AFF" : "#ccc"} />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Pickup Time Scheduling Modal - MOVED OUTSIDE chat modal */}
      <Modal
        visible={showPickupTimeModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          console.log('Closing pickup time modal');
          setShowPickupTimeModal(false);
          // Reset state when closing
          setSelectedOrders([]);
          setPickupTime('');
          setOrdersForConversation([]);
          setPickupDate(new Date());
          setShowDatePicker(false);
          setShowTimePicker(false);
          // Reopen chat modal
          setTimeout(() => {
            setShowChatModal(true);
          }, 100);
        }}
      >
        <View style={styles.pickupTimeContainer}>
          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                console.log('Closing pickup time modal');
                setShowPickupTimeModal(false);
                // Reset state when closing
                setSelectedOrders([]);
                setPickupTime('');
                setOrdersForConversation([]);
                setPickupDate(new Date());
                setShowDatePicker(false);
                setShowTimePicker(false);
                // Reopen chat modal
                setTimeout(() => {
                  setShowChatModal(true);
                }, 100);
              }}
            >
              <Ionicons name="arrow-back" size={24} color="#007AFF" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Schedule Pickup Time</Text>
            <View style={styles.headerSpacer} />
          </View>

          {loadingOrders ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Loading orders...</Text>
            </View>
          ) : (
            <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
              {/* Orders Selection */}
              <View style={styles.ordersSection}>
                <View style={styles.ordersSectionHeader}>
                  <Text style={styles.sectionTitle}>Select Orders:</Text>
                  <TouchableOpacity
                    style={styles.selectAllButton}
                    onPress={selectAllOrders}
                  >
                    <Text style={styles.selectAllText}>
                      {selectedOrders.length === ordersForConversation.length ? 'Deselect All' : 'Select All'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {ordersForConversation.length === 0 ? (
                  <View style={styles.noOrdersContainer}>
                    <Text style={styles.noOrdersText}>No orders found between you and this user</Text>
                  </View>
                ) : (
                  <ScrollView
                    style={styles.ordersList}
                    nestedScrollEnabled={true}
                    showsVerticalScrollIndicator={false}
                  >
                    {ordersForConversation.map((order) => (
                      <TouchableOpacity
                        key={order.id}
                        style={styles.orderSelectionCard}
                        onPress={() => toggleOrderSelection(order.id)}
                      >
                        <View style={styles.orderCheckbox}>
                          <View style={[
                            styles.checkbox,
                            selectedOrders.includes(order.id) && styles.checkboxSelected
                          ]}>
                            {selectedOrders.includes(order.id) && (
                              <Ionicons name="checkmark" size={16} color="#fff" />
                            )}
                          </View>
                        </View>
                        <View style={styles.orderDetails}>
                          <Text style={styles.orderPrice}>${order.bidPrice}</Text>
                          <Text style={styles.orderRoute}>
                            From: {order.pickupAddress}
                          </Text>
                          <Text style={styles.orderRoute}>
                            To: {order.destinationAddress}
                          </Text>
                          <Text style={styles.orderPackage}>{order.packageDescription}</Text>
                          {order.deadline && (
                            <Text style={styles.orderDeadline}>
                              Deadline: {new Date(order.deadline).toLocaleDateString()} {new Date(order.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </Text>
                          )}
                          {order.actualPickupTime && (
                            <Text style={styles.existingPickupTime}>
                              ✅ Pickup scheduled: {new Date(order.actualPickupTime).toLocaleDateString()} {new Date(order.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>

              {/* Pickup Time Input */}
              <View style={styles.timeInputSection}>
                <Text style={styles.sectionTitle}>Pickup Time:</Text>
                
                {/* Date and Time Selection Buttons */}
                <View style={styles.dateTimeContainer}>
                  <TouchableOpacity
                    style={styles.dateTimeButton}
                    onPress={() => setShowDatePicker(true)}
                  >
                    <Ionicons name="calendar-outline" size={20} color="#007AFF" />
                    <Text style={styles.dateTimeButtonText}>
                      {pickupDate.toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={styles.dateTimeButton}
                    onPress={() => setShowTimePicker(true)}
                  >
                    <Ionicons name="time-outline" size={20} color="#007AFF" />
                    <Text style={styles.dateTimeButtonText}>
                      {pickupDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </Text>
                  </TouchableOpacity>
                </View>
                
                {/* Date Picker */}
                {showDatePicker && (
                  <DateTimePicker
                    value={pickupDate}
                    mode="date"
                    display="default"
                    minimumDate={new Date()}
                    onChange={(event, selectedDate) => {
                      setShowDatePicker(false); // Always dismiss on both platforms
                      if (selectedDate && event.type !== 'dismissed') {
                        // Keep the same time, just update the date
                        const newDate = new Date(selectedDate);
                        newDate.setHours(pickupDate.getHours());
                        newDate.setMinutes(pickupDate.getMinutes());
                        setPickupDate(newDate);
                      }
                    }}
                  />
                )}
                
                {/* Time Picker */}
                {showTimePicker && (
                  <DateTimePicker
                    value={pickupDate}
                    mode="time"
                    display="default"
                    onChange={(event, selectedTime) => {
                      setShowTimePicker(false); // Always dismiss on both platforms
                      if (selectedTime && event.type !== 'dismissed') {
                        // Keep the same date, just update the time
                        const newDate = new Date(pickupDate);
                        newDate.setHours(selectedTime.getHours());
                        newDate.setMinutes(selectedTime.getMinutes());
                        setPickupDate(newDate);
                      }
                    }}
                  />
                )}
                
                <Text style={styles.timeHelperText}>
                  Select when the pickup should happen
                </Text>
              </View>

              {/* Schedule Button */}
              <TouchableOpacity
                style={[
                  styles.scheduleButton,
                  (selectedOrders.length === 0 || !pickupDate) && styles.scheduleButtonDisabled
                ]}
                onPress={schedulePickupTime}
                disabled={selectedOrders.length === 0 || !pickupDate}
              >
                <Text style={styles.scheduleButtonText}>
                  📅 Schedule Pickup ({selectedOrders.length} order{selectedOrders.length !== 1 ? 's' : ''})
                </Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}

export const createConversationForOrder = async (orderId, customer, driver) => {
  try {
    console.log('Creating conversation for order:', orderId);
    console.log('Customer:', customer);
    console.log('Driver:', driver);
    
    const { db } = await import('../config/firebase');
    const { collection, addDoc, query, where, getDocs, doc, updateDoc } = await import('firebase/firestore');

    // Check if conversation already exists between these two users
    const conversationsRef = collection(db, 'conversations');
    const existingConvoQuery = query(
      conversationsRef,
      where('participant1Id', 'in', [customer.userId, driver.driverId]),
      where('participant2Id', 'in', [customer.userId, driver.driverId])
    );
    
    const existingSnapshot = await getDocs(existingConvoQuery);
    
    // Filter to find conversation between these exact two users
    let existingConversation = null;
    existingSnapshot.forEach((doc) => {
      const data = doc.data();
      if ((data.participant1Id === customer.userId && data.participant2Id === driver.driverId) ||
          (data.participant1Id === driver.driverId && data.participant2Id === customer.userId)) {
        existingConversation = { id: doc.id, ...data };
      }
    });
    
    if (existingConversation) {
      // Conversation already exists between these users, just add a new message
      console.log('Conversation already exists between these users:', existingConversation.id);
      
      // Add message about the new order acceptance
      const messageData = {
        conversationId: existingConversation.id,
        senderId: driver.driverId,
        senderName: driver.driverName,
        message: `Hi! I've accepted your new delivery order (Order #${orderId.slice(-6)}) from ${customer.pickupAddress} to ${customer.destinationAddress}. Let me know when you're ready!`,
        createdAt: new Date(),
      };

      console.log('Adding message to existing conversation:', messageData);
      await addDoc(collection(db, 'messages'), messageData);

      // Update conversation's last message info
      const conversationRef = doc(db, 'conversations', existingConversation.id);
      await updateDoc(conversationRef, {
        lastMessage: messageData.message,
        lastMessageAt: new Date(),
        lastMessageBy: driver.driverId,
      });

      return existingConversation.id;
    }

    // Create new conversation only if none exists between these users
    const conversationData = {
      orderId: orderId,
      participant1Id: customer.userId,
      participant1Name: customer.userName,
      participant1Email: customer.userEmail,
      participant2Id: driver.driverId,
      participant2Name: driver.driverName,
      participant2Email: driver.driverEmail,
      lastMessage: `Hi! I've accepted your delivery order and will handle the pickup from ${customer.pickupAddress} to ${customer.destinationAddress}. Let me know when you're ready!`,
      lastMessageAt: new Date(),
      lastMessageBy: driver.driverId,
      createdAt: new Date(),
    };

    console.log('Creating new conversation with data:', conversationData);
    const docRef = await addDoc(conversationsRef, conversationData);
    console.log('Conversation created with ID:', docRef.id);

    // Add initial message from the driver who accepted
    const messageData = {
      conversationId: docRef.id,
      senderId: driver.driverId,
      senderName: driver.driverName,
      message: `Hi! I've accepted your delivery order and will handle the pickup from ${customer.pickupAddress} to ${customer.destinationAddress}. Let me know when you're ready!`,
      createdAt: new Date(),
    };

    console.log('Creating initial message:', messageData);
    await addDoc(collection(db, 'messages'), messageData);
    console.log('Initial message created successfully');

    return docRef.id;
  } catch (error) {
    console.error('Error creating conversation:', error);
    throw error;
  }
};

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
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  listContainer: {
    paddingBottom: 20,
  },
  conversationCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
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
  avatarContainer: {
    marginRight: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  conversationContent: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  participantName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  timeText: {
    fontSize: 12,
    color: '#666',
  },
  lastMessage: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  orderInfo: {
    fontSize: 12,
    color: '#007AFF',
    fontWeight: '600',
  },
  // Chat Modal Styles
  chatContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'ios' ? 60 : 16,
  },
  backButton: {
    padding: 8,
  },
  chatTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#333',
  },
  pickupTimeButton: {
    padding: 8,
  },
  messagesList: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  messagesContent: {
    padding: 16,
  },
  messageContainer: {
    marginBottom: 12,
  },
  myMessageContainer: {
    alignItems: 'flex-end',
  },
  theirMessageContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    padding: 12,
    borderRadius: 18,
  },
  myMessageBubble: {
    backgroundColor: '#007AFF',
    borderBottomRightRadius: 4,
  },
  theirMessageBubble: {
    backgroundColor: '#e9ecef',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 16,
    marginBottom: 4,
  },
  myMessageText: {
    color: '#fff',
  },
  theirMessageText: {
    color: '#333',
  },
  messageTime: {
    fontSize: 11,
  },
  myMessageTime: {
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'right',
  },
  theirMessageTime: {
    color: '#666',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    backgroundColor: '#fff',
  },
  messageInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    maxHeight: 100,
    fontSize: 16,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  systemMessageContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  systemMessageBubble: {
    backgroundColor: '#e9ecef',
    padding: 12,
    borderRadius: 18,
    maxWidth: '80%',
  },
  systemMessageText: {
    fontSize: 16,
    marginBottom: 4,
  },
  systemMessageTime: {
    fontSize: 11,
    color: '#666',
  },
  senderName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333',
  },
  pickupTimeContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'ios' ? 60 : 16,
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#333',
  },
  headerSpacer: {
    flex: 1,
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
  responseMessage: {
    fontSize: 16,
    color: '#333',
    padding: 16,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    marginBottom: 16,
    lineHeight: 22,
  },
  ordersSection: {
    marginBottom: 20,
  },
  ordersSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#333',
  },
  selectAllButton: {
    padding: 8,
  },
  selectAllText: {
    fontSize: 14,
    color: '#007AFF',
    fontWeight: 'bold',
  },
  noOrdersContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noOrdersText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  ordersList: {
    marginBottom: 16,
    maxHeight: 300,
  },
  orderSelectionCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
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
  orderCheckbox: {
    marginRight: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#007AFF',
  },
  orderDetails: {
    flex: 1,
  },
  orderPrice: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  orderRoute: {
    fontSize: 12,
    color: '#666',
  },
  orderPackage: {
    fontSize: 12,
    color: '#666',
  },
  orderDeadline: {
    fontSize: 12,
    color: '#666',
  },
  existingPickupTime: {
    fontSize: 12,
    color: '#007AFF',
  },
  timeInputSection: {
    marginBottom: 20,
  },
  timeInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    padding: 12,
    fontSize: 16,
  },
  timeHelperText: {
    fontSize: 12,
    color: '#666',
  },
  scheduleButton: {
    backgroundColor: '#28a745',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
  scheduleButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
    elevation: 0,
  },
  scheduleButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  dateTimeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  dateTimeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#007AFF',
    borderRadius: 8,
    backgroundColor: '#f8f9ff',
    gap: 8,
  },
  dateTimeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  negotiationBubble: {
    borderWidth: 2,
    borderColor: '#FFA500',
  },
  myNegotiationBubble: {
    backgroundColor: '#E6F3FF',
    borderColor: '#007AFF',
  },
  theirNegotiationBubble: {
    backgroundColor: '#FFF9E6',
    borderColor: '#FFA500',
  },
  negotiationActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  acceptNegotiationButton: {
    backgroundColor: '#28a745',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    flex: 1,
    marginHorizontal: 2,
    alignItems: 'center',
  },
  acceptNegotiationButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  rejectNegotiationButton: {
    backgroundColor: '#dc3545',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    flex: 1,
    marginHorizontal: 2,
    alignItems: 'center',
  },
  rejectNegotiationButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  negotiationStatus: {
    marginTop: 8,
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    alignItems: 'center',
  },
  negotiationStatusText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  negotiationResponseContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  originalNegotiationSection: {
    marginBottom: 20,
  },
  responseTypeSection: {
    marginBottom: 20,
  },
  responseTypeButton: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    flex: 1,
    marginBottom: 8,
  },
  responseTypeButtonSelected: {
    backgroundColor: '#007AFF',
  },
  responseTypeButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  responseTypeButtonTextSelected: {
    color: '#fff',
  },
  counterOfferSection: {
    marginBottom: 20,
  },
  addressInputSection: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  negotiationInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    padding: 12,
    fontSize: 16,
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
    fontSize: 16,
    color: '#333',
  },
  priceInputSection: {
    marginBottom: 16,
  },
  submitNegotiationResponseButton: {
    backgroundColor: '#28a745',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitNegotiationResponseButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  bottomPadding: {
    height: 20,
  },
}); 