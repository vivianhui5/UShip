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

// Import new utilities and components
import { formatTime, formatDate, isFutureDate } from '../utils/dateUtils';
import MessageItem from '../components/MessageItem';
import PickupTimeModal from '../components/PickupTimeModal';
import { 
  getUserConversations, 
  getConversationMessages,
  sendCompleteMessage,
  updateMessageStatus,
  markConversationAsRead
} from '../services/messagingService';
import { 
  getOrdersBetweenUsers, 
  updateOrdersPickupTime,
  updateOrder,
  resetOrderToUnfulfilled 
} from '../services/orderService';

export default function MessagingScreen({ onUnreadCountChange, route, navigation }) {
  const [conversations, setConversations] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [showChatModal, setShowChatModal] = useState(false);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  
  // Pickup time scheduling states
  const [showPickupTimeModal, setShowPickupTimeModal] = useState(false);
  const [ordersForConversation, setOrdersForConversation] = useState([]);
  const [selectedOrders, setSelectedOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  
  // Pickup date/time state
  const [pickupDateTime, setPickupDateTime] = useState(new Date());

  // Negotiation response states
  const [selectedNegotiation, setSelectedNegotiation] = useState(null);
  const [responseType, setResponseType] = useState('accept');

  useEffect(() => {
    loadCurrentUser();
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadConversations();
    }
  }, [currentUser]);

  // Handle navigation to specific conversation
  useEffect(() => {
    if (route?.params?.conversationId && conversations.length > 0 && !showChatModal) {
      const targetConversation = conversations.find(conv => conv.id === route.params.conversationId);
      if (targetConversation) {
        openChat(targetConversation);
        // Clear the navigation params after opening to prevent auto-opening on future Messages tab access
        if (navigation && navigation.setParams) {
          navigation.setParams({ conversationId: undefined, fromProfile: undefined });
        }
      }
    }
  }, [route?.params?.conversationId, conversations, showChatModal]);

  const loadCurrentUser = async () => {
    try {
      console.log('Loading current user...');
      const userDataString = await AsyncStorage.getItem('currentCustomer');
      if (userDataString) {
        const user = JSON.parse(userDataString);
        console.log('Current user loaded from AsyncStorage:', user.id);
        setCurrentUser(user);
      } else {
        console.log('No current user found in AsyncStorage');
        Alert.alert('Error', 'Please log in again');
        // You might want to navigate to login screen here
      }
    } catch (error) {
      console.error('Error loading user:', error);
      Alert.alert('Error', 'Failed to load user data');
    }
  };

  const loadConversations = async () => {
    console.log('Starting to load conversations...');
    if (!currentUser) {
      console.log('No current user, skipping conversation load');
      return;
    }
    
    try {
      console.log('Fetching conversations for user:', currentUser.id);
      const conversations = await getUserConversations(currentUser.id);
      console.log('Fetched conversations:', conversations.length);
      
      // Calculate total unread count
      const unreadCount = conversations.reduce((total, conv) => {
        return total + (conv.unreadCount || 0);
      }, 0);
      console.log('Total unread count:', unreadCount);
      
      setConversations(conversations);
      setTotalUnreadCount(unreadCount);
      
      // Notify parent component about unread count change
      if (onUnreadCountChange) {
        onUnreadCountChange(unreadCount);
      }
      
    } catch (error) {
      console.error('Error loading conversations:', error);
      Alert.alert('Error', 'Failed to load conversations. Please try again.');
    }
    setLoading(false);
    setRefreshing(false);
  };

  const openChat = async (conversation) => {
    setSelectedConversation(conversation);
    setShowChatModal(true);
    setMessagesLoading(true);
    
    // Mark conversation as read if there are unread messages
    if (conversation.unreadCount > 0) {
      try {
        // Update the conversation's unread count to 0
        await markConversationAsRead(conversation.id, currentUser.id);
        
        // Update local state to reflect read status
        setConversations(prev => 
          prev.map(conv => 
            conv.id === conversation.id 
              ? { ...conv, unreadCount: 0 }
              : conv
          )
        );
        
        // Update total unread count
        setTotalUnreadCount(prev => Math.max(0, prev - conversation.unreadCount));
        
        // Notify parent component about unread count change
        if (onUnreadCountChange) {
          onUnreadCountChange(Math.max(0, totalUnreadCount - conversation.unreadCount));
        }
        
      } catch (error) {
        console.error('Error marking messages as read:', error);
      }
    }
    
    await loadMessages(conversation.id);
  };

  const loadMessages = async (conversationId) => {
    console.log('Loading messages for conversation:', conversationId);
    setMessagesLoading(true);
    try {
      const messages = await getConversationMessages(conversationId);
      console.log('Loaded messages:', messages.length);
      setMessages(messages);
    } catch (error) {
      console.error('Error loading messages:', error);
      Alert.alert('Error', 'Failed to load messages. Please try again.');
    }
    setMessagesLoading(false);
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation) return;

    console.log('Sending message in conversation:', selectedConversation.id);
    try {
      const messageData = {
        conversationId: selectedConversation.id,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: newMessage.trim(),
      };

      console.log('Sending message data:', messageData);
      await sendCompleteMessage(messageData, selectedConversation.id);
      console.log('Message sent successfully');

      setNewMessage('');
      // Reload messages and conversations
      await loadMessages(selectedConversation.id);
      loadConversations();

    } catch (error) {
      console.error('Error sending message:', error);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  const loadOrdersForConversation = async (conversation) => {
    setLoadingOrders(true);
    try {
      const otherParticipant = getOtherParticipant(conversation);
      const orders = await getOrdersBetweenUsers(currentUser.id, otherParticipant.id);
      setOrdersForConversation(orders);
    } catch (error) {
      console.error('Error loading orders for conversation:', error);
      Alert.alert('Error', 'Failed to load orders');
    }
    setLoadingOrders(false);
  };

  const openPickupTimeModal = () => {
    if (selectedConversation) {
      // Reset state when opening scheduler
      setSelectedOrders([]);
      setOrdersForConversation([]);
      setLoadingOrders(false);
      setPickupDateTime(new Date());
      
      // Close chat modal first, then show pickup modal
      setShowChatModal(false);
      
      // Show pickup modal after a brief delay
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

    if (!isFutureDate(pickupDateTime)) {
      Alert.alert('Error', 'Pickup time must be in the future');
      return;
    }

    try {
      // Update orders with pickup time
      await updateOrdersPickupTime(selectedOrders, pickupDateTime, currentUser.id);

      // Send message about the scheduled pickup time
      const orderText = selectedOrders.length === 1 ? 'order' : 'orders';
      const messageText = `📅 Pickup time scheduled for ${selectedOrders.length} ${orderText}: ${pickupDateTime.toLocaleDateString()} at ${pickupDateTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
      
      const messageData = {
        conversationId: selectedConversation.id,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: messageText,
      };

      await sendCompleteMessage(messageData, selectedConversation.id);

      Alert.alert('Success', 'Pickup time scheduled successfully!');
      
      // Reset and close modal
      setSelectedOrders([]);
      setPickupDateTime(new Date());
      setShowPickupTimeModal(false);
      
      // Reload messages and reopen chat
      await loadMessages(selectedConversation.id);
      loadConversations();
      
      setTimeout(() => {
        setShowChatModal(true);
      }, 100);

    } catch (error) {
      console.error('Error scheduling pickup time:', error);
      Alert.alert('Error', 'Failed to schedule pickup time');
    }
  };

  const handleAcceptNegotiation = (message) => {
    setSelectedNegotiation(message);
    setResponseType('accept');
    submitNegotiationResponse();
  };

  const handleRejectNegotiation = (message) => {
    setSelectedNegotiation(message);
    setResponseType('reject');
    submitNegotiationResponse();
  };

  const submitNegotiationResponse = async () => {
    if (!selectedNegotiation) return;

    try {
      let responseMessage = '';

      if (responseType === 'accept') {
        // Accept the negotiation - update order
        responseMessage = `✅ I accept your offer for Order #${selectedNegotiation.negotiationData.orderId.slice(-6)}!`;
        
        // Update the order with the negotiated terms
        await updateOrder(selectedNegotiation.negotiationData.orderId, {
          pickupAddress: selectedNegotiation.negotiationData.pickupAddress,
          destinationAddress: selectedNegotiation.negotiationData.destinationAddress,
          bidPrice: selectedNegotiation.negotiationData.proposedPrice,
          accepted: 'yes',
          // Store driver info directly in order like direct acceptance
          driverId: selectedNegotiation.negotiationData.driverInfo.driverId,
          driverName: selectedNegotiation.negotiationData.driverInfo.driverName,
          driverEmail: selectedNegotiation.negotiationData.driverInfo.driverEmail,
          driverPhone: selectedNegotiation.negotiationData.driverInfo.driverPhone,
          acceptedAt: new Date(),
          status: 'accepted'
        });

      } else if (responseType === 'reject') {
        // Reject the negotiation - make order unfulfilled and available again
        responseMessage = `❌ I reject your offer for Order #${selectedNegotiation.negotiationData.orderId.slice(-6)}. The order is now available for other drivers.`;
        
        // Reset the order to unfulfilled state
        await resetOrderToUnfulfilled(selectedNegotiation.negotiationData.orderId);
      }

      // Send response message
      const messageData = {
        conversationId: selectedConversation.id,
        senderId: currentUser.id,
        senderName: currentUser.username,
        message: responseMessage,
        messageType: 'negotiation_response',
        negotiationData: {
          orderId: selectedNegotiation.negotiationData.orderId,
          originalNegotiation: selectedNegotiation.negotiationData,
          response: responseType,
          status: responseType
        }
      };

      await sendCompleteMessage(messageData, selectedConversation.id);

      // Update the original negotiation message status
      await updateMessageStatus(selectedNegotiation.id, responseType);

      Alert.alert('Success', 'Your response has been sent!');
      
      setSelectedNegotiation(null);
      
      // Reload messages and conversations
      await loadMessages(selectedConversation.id);
      loadConversations();

    } catch (error) {
      console.error('Error submitting negotiation response:', error);
      Alert.alert('Error', 'Failed to send response');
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

  const onRefresh = () => {
    setRefreshing(true);
    loadConversations();
  };

  const renderConversationItem = ({ item: conversation }) => {
    const otherParticipant = getOtherParticipant(conversation);
    const isLastMessageMine = conversation.lastMessageBy === currentUser.id;
    const hasUnread = conversation.unreadCount > 0;
    
    return (
      <TouchableOpacity
        style={[
          styles.conversationCard,
          hasUnread && styles.unreadConversationCard
        ]}
        onPress={() => openChat(conversation)}
      >
        <View style={styles.avatarContainer}>
          <View style={[styles.avatar, hasUnread && styles.unreadAvatar]}>
            <Text style={styles.avatarText}>
              {otherParticipant.name ? otherParticipant.name.charAt(0).toUpperCase() : '?'}
            </Text>
          </View>
          {hasUnread && (
            <View style={styles.unreadDot}>
              <Text style={styles.unreadCount}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Text>
            </View>
          )}
        </View>
        
        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text style={[
              styles.participantName,
              hasUnread && styles.unreadParticipantName
            ]}>
              {otherParticipant.name}
            </Text>
            <Text style={styles.timeText}>{formatDate(conversation.lastMessageAt)}</Text>
          </View>
          
          <Text style={[
            styles.lastMessage,
            hasUnread && styles.unreadLastMessage
          ]} numberOfLines={1}>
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
    
    return (
      <MessageItem
        message={message}
        isMyMessage={isMyMessage}
        currentUser={currentUser}
        onAcceptNegotiation={handleAcceptNegotiation}
        onRejectNegotiation={handleRejectNegotiation}
      />
    );
  };

  if (loading) {
    console.log('Rendering loading state...');
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading conversations...</Text>
        <Text style={[styles.loadingText, { marginTop: 10, fontSize: 14 }]}>
          {currentUser ? `User ID: ${currentUser.id}` : 'No user loaded'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.titleContainer}>
        <Text style={styles.title}>Messages</Text>
        {totalUnreadCount > 0 && (
          <View style={styles.notificationBadge}>
            <Text style={styles.badgeText}>
              {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
            </Text>
          </View>
        )}
      </View>
      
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
              onPress={() => setShowChatModal(false)}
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
              <Ionicons name="time-outline" size={20} color="#007AFF" />
              <Text style={styles.pickupTimeLabel}>Schedule</Text>
              <Text style={styles.pickupTimeLabel}>Pickup Time</Text>
            </TouchableOpacity>
          </View>

          {/* Messages List */}
          {messagesLoading ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Loading messages...</Text>
            </View>
          ) : (
            <FlatList
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={renderMessageItem}
              style={styles.messagesList}
              contentContainerStyle={styles.messagesContent}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={() => (
                <View style={styles.emptyMessagesContainer}>
                  <Text style={styles.emptyMessagesText}>No messages yet</Text>
                  <Text style={styles.emptyMessagesSubtext}>Start the conversation!</Text>
                </View>
              )}
            />
          )}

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

      {/* Pickup Time Scheduling Modal */}
      <PickupTimeModal
        visible={showPickupTimeModal}
        onClose={() => {
          setShowPickupTimeModal(false);
          setSelectedOrders([]);
          setOrdersForConversation([]);
          setPickupDateTime(new Date());
          setTimeout(() => {
            setShowChatModal(true);
          }, 100);
        }}
        ordersForConversation={ordersForConversation}
        selectedOrders={selectedOrders}
        onToggleOrderSelection={toggleOrderSelection}
        onSelectAllOrders={selectAllOrders}
        loadingOrders={loadingOrders}
        onSchedulePickup={schedulePickupTime}
        pickupDateTime={pickupDateTime}
        onPickupDateTimeChange={setPickupDateTime}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  notificationBadge: {
    backgroundColor: '#dc3545',
    borderRadius: 12,
    padding: 4,
    marginLeft: 8,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupTimeLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#007AFF',
    textAlign: 'center',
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
  negotiationBubble: {
    borderWidth: 2,
    borderColor: '#FFA500',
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
  unreadConversationCard: {
    backgroundColor: '#f8f9fa',
  },
  unreadAvatar: {
    backgroundColor: '#007AFF',
  },
  unreadDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#dc3545',
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadCount: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  unreadParticipantName: {
    color: '#007AFF',
  },
  unreadLastMessage: {
    color: '#007AFF',
  },
  emptyMessagesContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyMessagesText: {
    fontSize: 18,
    color: '#666',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptyMessagesSubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
}); 