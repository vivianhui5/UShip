import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MessageItem from '../components/MessageItem';
import { 
  sendMessage, 
  getMessages, 
  markMessagesAsRead,
  getUserConversations,
  getConversationMessages,
  markConversationAsRead
} from '../services/messagingService';
import { useAuth } from '../context/AuthContext';

export default function MessagingScreen({ navigation, route, onUnreadCountChange }) {
  // Handle the case where route might not have params (when called from tab navigator)
  const orderId = route?.params?.orderId;
  const conversationId = route?.params?.conversationId;
  // Get the selected states from navigation params if provided
  const initialSelectedConversationId = route?.params?.selectedConversationId || conversationId;
  const initialSelectedOrderId = route?.params?.selectedOrderId || orderId;
  
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedConversationId, setSelectedConversationId] = useState(initialSelectedConversationId);
  const [selectedOrderId, setSelectedOrderId] = useState(initialSelectedOrderId);

  const flatListRef = useRef(null);
  const { customerProfile } = useAuth();



  useEffect(() => {
    // Update internal state when route params change
    const newConversationId = route?.params?.selectedConversationId || route?.params?.conversationId;
    const newOrderId = route?.params?.selectedOrderId || route?.params?.orderId;
    
    console.log('🔄 Route params changed:', {
      newConversationId,
      newOrderId,
      allParams: route?.params
    });
    
    setSelectedConversationId(newConversationId);
    setSelectedOrderId(newOrderId);
  }, [route?.params]);

  useEffect(() => {
    console.log('🎯 Main useEffect triggered:', {
      selectedConversationId,
      selectedOrderId,
      customerProfile: !!customerProfile
    });
    
    if (selectedConversationId || selectedOrderId) {
      console.log('📨 Loading individual conversation messages');
      loadMessages();
      const interval = setInterval(loadMessages, 3000); // Poll every 3 seconds
      return () => clearInterval(interval);
    } else {
      console.log('📋 Loading conversations list');
      loadConversations();
      const interval = setInterval(loadConversations, 5000); // Poll every 5 seconds
      return () => clearInterval(interval);
    }
  }, [customerProfile, selectedConversationId, selectedOrderId]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (messages.length > 0 && flatListRef.current) {
      console.log('📱 Auto-scrolling to bottom, messages count:', messages.length);
      
      // Use requestAnimationFrame for smoother scrolling
      requestAnimationFrame(() => {
        if (flatListRef.current) {
          try {
            flatListRef.current.scrollToEnd({ animated: true });
            console.log('✅ Scrolled to bottom');
          } catch (error) {
            console.error('❌ Error scrolling to bottom:', error);
          }
        }
      });
    }
  }, [messages]);

  // Auto-scroll to bottom when conversation opens
  useEffect(() => {
    if (selectedConversationId || selectedOrderId) {
      // Wait for messages to load and then scroll to bottom
      const timer = setTimeout(() => {
        if (flatListRef.current && messages.length > 0) {
          try {
            flatListRef.current.scrollToEnd({ animated: false });
            console.log('✅ Scrolled to bottom when opening conversation');
          } catch (error) {
            console.error('❌ Error scrolling when opening conversation:', error);
          }
        }
      }, 500); // Wait for messages to load
      
      return () => clearTimeout(timer);
    }
  }, [selectedConversationId, selectedOrderId, messages.length]);

  const loadConversations = async () => {
    try {
      if (!customerProfile) {
        console.log('No customer profile available');
        return;
      }

      console.log('📱 Loading conversations for customer:', customerProfile.id);
      const userConversations = await getUserConversations(customerProfile.id);
      console.log('📱 Found conversations:', userConversations.length);
      setConversations(userConversations);
      setLoading(false);
    } catch (error) {
      console.error('❌ Error loading conversations:', error);
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    try {
      if (!customerProfile) {
        console.log('No customer profile available');
        return;
      }

      let fetchedMessages = [];
      
      if (selectedConversationId) {
        // Load messages by conversation ID
        console.log('Loading messages for conversation:', selectedConversationId);
        fetchedMessages = await getConversationMessages(selectedConversationId);
        // Mark conversation as read
        await markConversationAsRead(selectedConversationId, customerProfile.id);
      } else if (selectedOrderId) {
        // Load messages by order ID (legacy support)
        console.log('Loading messages for order:', selectedOrderId);
        fetchedMessages = await getMessages(selectedOrderId);
        // Mark messages as read
        await markMessagesAsRead(selectedOrderId, customerProfile.id);
      }
      
      setMessages(fetchedMessages);
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const sendMessageToConversation = async () => {
    if (!newMessage.trim()) return;

    try {
      let messageData;
      
      if (selectedConversationId) {
        // Send message to conversation
        messageData = {
          conversationId: selectedConversationId,
          senderId: customerProfile.id,
          senderName: customerProfile.username,
          message: newMessage.trim(),
        };
      } else if (selectedOrderId) {
        // Send message to order (legacy support)
        messageData = {
          orderId: selectedOrderId,
          senderId: customerProfile.id,
          senderName: customerProfile.username,
          message: newMessage.trim(),
        };
      } else {
        Alert.alert('Error', 'No conversation or order selected');
        return;
      }

      await sendMessage(messageData);
      setNewMessage('');
      
      // Auto-scroll to bottom after sending message
      setTimeout(() => {
        if (flatListRef.current) {
          try {
            flatListRef.current.scrollToEnd({ animated: true });
            console.log('✅ Scrolled to bottom after sending message');
          } catch (error) {
            console.error('❌ Error scrolling after sending message:', error);
          }
        }
      }, 300);
      
      loadMessages(); // Reload messages after sending
    } catch (error) {
      console.error('Error sending message:', error);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (selectedConversationId || selectedOrderId) {
        await loadMessages();
      } else {
        await loadConversations();
      }
    } catch (error) {
      console.error('Error refreshing:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleConversationPress = (conversation) => {
    console.log('🎯 Conversation pressed:', conversation.id);
    
    // Update the selected conversation state
    setSelectedConversationId(conversation.id);
    setSelectedOrderId(conversation.orderId);
    setMessages([]); // Clear current messages while loading
    setLoading(true);
    
    // Auto-scroll to bottom will be handled by the useEffect above
    // No need for manual scrolling here
  };

  const renderMessageItem = ({ item: message }) => {
    const isMyMessage = message.senderId === customerProfile.id;
    
    return (
      <MessageItem
        message={message}
        isMyMessage={isMyMessage}
        currentUser={customerProfile}
      />
    );
  };



  const renderConversationItem = ({ item: conversation }) => {
    const otherParticipant = conversation.participant1Id === customerProfile.id 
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

    const hasUnread = conversation.unreadCount > 0;
    
    return (
      <TouchableOpacity 
        style={[styles.conversationCard, hasUnread && styles.unreadConversationCard]}
        onPress={() => handleConversationPress(conversation)}
        activeOpacity={0.7}
      >
        <View style={styles.avatarContainer}>
          <View style={[styles.avatar, hasUnread && styles.unreadAvatar]}>
            <Text style={styles.avatarText}>
              {otherParticipant.name ? otherParticipant.name.charAt(0).toUpperCase() : '?'}
            </Text>
          </View>
          {hasUnread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadCount}>
                {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
              </Text>
            </View>
          )}
        </View>
        
        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text style={[styles.participantName, hasUnread && styles.unreadParticipantName]}>
              {otherParticipant.name || 'Unknown User'}
            </Text>
            <Text style={styles.timeText}>
              {conversation.lastMessageAt ? 
                new Date(conversation.lastMessageAt.toDate ? conversation.lastMessageAt.toDate() : conversation.lastMessageAt)
                  .toLocaleDateString() : 'No date'}
            </Text>
          </View>
          
          <Text style={[styles.lastMessage, hasUnread && styles.unreadLastMessage]} numberOfLines={1}>
            {conversation.lastMessage || 'No messages yet'}
          </Text>
          
          {conversation.orderId && (
            <Text style={styles.orderInfo}>Order #{conversation.orderId.slice(-6)}</Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    console.log('Rendering loading state...');
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  // If no selectedConversationId or selectedOrderId, show conversation list
  if (!selectedConversationId && !selectedOrderId) {
    return (
      <View style={styles.container}>
        {/* Simple page title */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Messages</Text>
          <Text style={styles.pageSubtitle}>
            {conversations.filter(c => c.unreadCount > 0).length > 0 
              ? `${conversations.filter(c => c.unreadCount > 0).length} unread conversation${conversations.filter(c => c.unreadCount > 0).length === 1 ? '' : 's'}`
              : 'All caught up'
            }
          </Text>
        </View>
        <View style={styles.contentContainer}>
          {conversations.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="chatbubbles-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No active conversations</Text>
              <Text style={styles.emptySubtext}>Start a delivery request to begin messaging with drivers</Text>
            </View>
          ) : (
            <FlatList
              data={conversations}
              keyExtractor={(item) => item.id}
              renderItem={renderConversationItem}
              style={styles.conversationsList}
              contentContainerStyle={styles.listContainer}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor="#434fa8"
                  colors={["#434fa8"]}
                />
              }
            />
          )}
        </View>
      </View>
    );
  }

  // Get conversation details for header
  const getConversationHeader = () => {
    if (selectedConversationId) {
      // Find the conversation to get participant info
      const conversation = conversations.find(c => c.id === selectedConversationId);
      if (conversation) {
        const otherParticipant = conversation.participant1Id === customerProfile.id 
          ? {
              name: conversation.participant2Name,
              email: conversation.participant2Email
            }
          : {
              name: conversation.participant1Name,
              email: conversation.participant1Email
            };
        return otherParticipant.name || 'Unknown User';
      }
    }
    
    // Fallback to route params
    const driverName = route?.params?.driverName;
    if (driverName) {
      return driverName;
    }
    
    return 'Driver';
  };

  const getConversationSubtitle = () => {
    const orderId = selectedOrderId || route?.params?.orderId;
    if (orderId) {
      return `Order #${orderId.slice(-6)}`;
    }
    return 'Delivery conversation';
  };

  // Show individual conversation messages
  return (
    <View style={styles.container}>
      {/* Simple page title with back button */}
      <View style={styles.pageHeader}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => {
            setSelectedConversationId(null);
            setSelectedOrderId(null);
            setMessages([]);
            setLoading(true);
          }}
        >
          <Ionicons name="chevron-back" size={24} color="#434fa8" />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.pageTitle}>{getConversationHeader()}</Text>
          <Text style={styles.pageSubtitle}>{getConversationSubtitle()}</Text>
        </View>
      </View>

      <View style={styles.contentContainer}>
        {messages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="chatbubbles-outline" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No messages yet</Text>
            <Text style={styles.emptySubtext}>Start chatting with {getConversationHeader()}</Text>
          </View>
        ) : (
          <>
            <FlatList
              ref={flatListRef}
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={renderMessageItem}
              style={styles.messagesList}
              contentContainerStyle={styles.messagesContent}
              showsVerticalScrollIndicator={false}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor="#434fa8"
                  colors={["#434fa8"]}
                />
              }
            />
          </>
        )}
      </View>

      {/* Message Input - only show if we have a selectedConversationId or selectedOrderId */}
      {(selectedConversationId || selectedOrderId) && (
        <View style={styles.inputContainer}>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.messageInput}
              placeholder="Message"
              placeholderTextColor="#999"
              value={newMessage}
              onChangeText={setNewMessage}
              multiline={true}
              maxLength={500}
              textAlignVertical="center"
            />
            <TouchableOpacity
              style={[styles.sendButton, !newMessage.trim() && styles.sendButtonDisabled]}
              onPress={sendMessageToConversation}
              disabled={!newMessage.trim()}
            >
              <Ionicons name="arrow-up" size={20} color={newMessage.trim() ? "#fff" : "#ccc"} />
            </TouchableOpacity>
          </View>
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
  headerWrapper: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  headerStyle: {
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 0,
  },
  contentContainer: {
    flex: 1,
    paddingTop: 0,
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
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  unreadConversationCard: {
    backgroundColor: '#f8f9fa',
    borderLeftWidth: 4,
    borderLeftColor: '#434fa8',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f0f2ff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#e0e0e0',
  },
  unreadAvatar: {
    borderColor: '#434fa8',
    backgroundColor: '#f0f2ff',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#434fa8',
  },
  unreadBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#434fa8',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  unreadCount: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  conversationContent: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  participantName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    flex: 1,
  },
  unreadParticipantName: {
    color: '#434fa8',
    fontWeight: '700',
  },
  timeText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 8,
  },
  lastMessage: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
    lineHeight: 20,
  },
  unreadLastMessage: {
    color: '#1a1a1a',
    fontWeight: '500',
  },
  orderInfo: {
    fontSize: 12,
    color: '#434fa8',
    fontWeight: '500',
  },
  // Chat Modal Styles
  chatContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingTop: Platform.OS === 'ios' ? 60 : 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  closeButton: {
    padding: 8,
    position: 'absolute',
    left: 16,
    zIndex: 1,
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    paddingVertical: 16,
    paddingBottom: 100, // Add bottom padding to prevent cutoff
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
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16, // Account for safe area
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flex: 1,
  },
  messageInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginRight: 12,
    maxHeight: 100,
    fontSize: 16,
    backgroundColor: '#f8f9fa',
    color: '#1a1a1a',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#434fa8',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  sendButtonDisabled: {
    backgroundColor: '#e0e0e0',
    shadowOpacity: 0,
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
  unreadBadge: {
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
  iosChatHeader: {
    paddingTop: 60,
  },
  iosInputContainer: {
    paddingBottom: 20,
  },
  iosMessageInput: {
    paddingTop: 8,
    paddingBottom: 8,
  },
  conversationsList: {
    flex: 1,
  },
  simpleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 60 : 16,
    paddingBottom: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  backButton: {
    padding: 8,
    marginRight: 12,
    borderRadius: 20,
    backgroundColor: '#f8f9fa',
  },
  headerInfo: {
    flex: 1,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  pageSubtitle: {
    fontSize: 14,
    color: '#666',
    lineHeight: 18,
  },
  pageHeader: {
    paddingHorizontal: 26,
    paddingTop: Platform.OS === 'ios' ? 60 : 16,
    paddingBottom: 16,
    backgroundColor: '#f8f9fa',
  },

}); 