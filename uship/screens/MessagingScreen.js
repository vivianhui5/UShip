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
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MessageItem from '../components/MessageItem';
import { 
  sendMessage, 
  getMessages, 
  markMessagesAsRead,
  getUserConversations,
  getConversationMessages,
  markConversationAsRead,
  subscribeToConversations,
  subscribeToMessages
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
  
  // 🆕 Add state to track last refresh times for optimization
  const [lastRefreshTime, setLastRefreshTime] = useState({
    conversations: 0,
    messages: 0
  });
  
  // 🆕 Add app state tracking for background optimization
  const [appState, setAppState] = useState(AppState.currentState);

  const flatListRef = useRef(null);
  const { customerProfile } = useAuth();
  
  // Add refs for real-time listeners
  const conversationsUnsubscribeRef = useRef(null);
  const messagesUnsubscribeRef = useRef(null);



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
      // 🚫 REMOVED: No need to load conversations manually - real-time listener handles this
    } else {
      console.log('📋 Conversations list will be loaded by real-time listener');
      // 🚫 REMOVED: No need to load conversations manually - real-time listener handles this
    }
  }, [customerProfile, selectedConversationId, selectedOrderId]);

  // 🆕 REAL-TIME LISTENERS - Replace polling with efficient listeners
  useEffect(() => {
    console.log('🔴 Real-time listeners useEffect triggered:', {
      customerProfileId: customerProfile?.id,
      selectedConversationId,
      selectedOrderId
    });
    
    if (!customerProfile?.id) return;

    // Clean up existing listeners
    if (conversationsUnsubscribeRef.current) {
      conversationsUnsubscribeRef.current();
    }
    if (messagesUnsubscribeRef.current) {
      messagesUnsubscribeRef.current();
    }

    // Set up real-time conversation listener
    if (!selectedConversationId && !selectedOrderId) {
      console.log('🔴 Setting up real-time conversations listener for user:', customerProfile.id);
      conversationsUnsubscribeRef.current = subscribeToConversations(
        customerProfile.id,
        (updatedConversations) => {
          console.log('🔄 Real-time conversations update:', updatedConversations.length);
          console.log('📊 Unread counts:', updatedConversations.map(c => ({ id: c.id, unread: c.unreadCount })));
          setConversations(updatedConversations);
          setLoading(false);
          setLastRefreshTime(prev => ({ ...prev, conversations: Date.now() }));
          
          // 🆕 Update navbar unread count in real-time
          if (onUnreadCountChange) {
            const totalUnread = updatedConversations.reduce((total, conv) => total + (conv.unreadCount || 0), 0);
            console.log('🔢 Total unread count:', totalUnread);
            onUnreadCountChange(totalUnread);
          }
        }
      );
    }

    // Set up real-time messages listener for selected conversation
    if (selectedConversationId) {
      console.log('🔴 Setting up real-time messages listener for conversation:', selectedConversationId);
      messagesUnsubscribeRef.current = subscribeToMessages(
        selectedConversationId,
        (updatedMessages) => {
          console.log('🔄 Real-time messages update:', updatedMessages.length);
          setMessages([...updatedMessages].reverse());
          setLastRefreshTime(prev => ({ ...prev, messages: Date.now() }));
          
          // Auto-mark as read when new messages arrive
          if (updatedMessages.length > 0) {
            const lastMessage = updatedMessages[updatedMessages.length - 1];
            if (lastMessage.senderId !== customerProfile.id) {
              markConversationAsRead(selectedConversationId, customerProfile.id);
            }
          }
        }
      );
    }

    // Cleanup function
    return () => {
      if (conversationsUnsubscribeRef.current) {
        conversationsUnsubscribeRef.current();
        conversationsUnsubscribeRef.current = null;
      }
      if (messagesUnsubscribeRef.current) {
        messagesUnsubscribeRef.current();
        messagesUnsubscribeRef.current = null;
      }
    };
  }, [customerProfile?.id, selectedConversationId, selectedOrderId]);

  // 🆕 APP STATE LISTENER - Pause listeners when app is backgrounded
  useEffect(() => {
    const handleAppStateChange = (nextAppState) => {
      if (appState.match(/inactive|background/) && nextAppState === 'active') {
        // App came to foreground - refresh data if needed
        console.log('📱 App came to foreground, checking if refresh needed');
        const now = Date.now();
        const refreshThreshold = 10 * 60 * 1000; // 10 minutes
        
        // 🚫 REMOVED: No need to manually refresh conversations - real-time listener handles this
        console.log('✅ Conversations refresh handled by real-time listener');
      }
      setAppState(nextAppState);
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription?.remove();
  }, [appState, lastRefreshTime.conversations]);

  const loadConversations = async () => {
    try {
      if (!customerProfile?.id) {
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

  // 🆕 Manual refresh function for pull-to-refresh (already exists as onRefresh)
  // This is now handled by the existing onRefresh function

  const loadMessages = async () => {
    try {
      if (!customerProfile?.id) {
        console.log('No customer profile available');
        return;
      }

      let fetchedMessages = [];
      
      if (selectedConversationId) {
        // Load messages by conversation ID
        console.log('Loading messages for conversation:', selectedConversationId);
        fetchedMessages = await getConversationMessages(selectedConversationId);
        // Mark conversation as read
        if (customerProfile?.id) {
          await markConversationAsRead(selectedConversationId, customerProfile.id);
        }
      } else if (selectedOrderId) {
        // Load messages by order ID (legacy support)
        console.log('Loading messages for order:', selectedOrderId);
        fetchedMessages = await getMessages(selectedOrderId);
        // Mark messages as read
        if (customerProfile?.id) {
          await markMessagesAsRead(selectedOrderId, customerProfile.id);
        }
      }
      
      setMessages([...fetchedMessages].reverse());
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const sendMessageToConversation = async () => {
    if (!newMessage.trim()) return;
    
    if (!customerProfile?.id) {
      Alert.alert('Error', 'No customer profile available');
      return;
    }

    try {
      let messageData;
      
      if (selectedConversationId) {
        messageData = {
          conversationId: selectedConversationId,
          senderId: customerProfile.id,
          senderName: customerProfile.username,
          message: newMessage.trim(),
          messageType: 'text',
        };
      } else if (selectedOrderId) {
        messageData = {
          orderId: selectedOrderId,
          senderId: customerProfile.id,
          senderName: customerProfile.username,
          message: newMessage.trim(),
          messageType: 'text',
        };
      }

      if (!messageData) {
        Alert.alert('Error', 'No conversation or order selected');
        return;
      }

      await sendMessage(messageData);
      setNewMessage('');
      
      loadMessages(); // Reload messages after sending
    } catch (error) {
      console.error('Error sending message:', error);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const now = Date.now();
      const refreshThreshold = 5 * 60 * 1000; // 5 minutes
      
      if (selectedConversationId || selectedOrderId) {
        // Only refresh messages if they're older than 5 minutes
        if (now - lastRefreshTime.messages > refreshThreshold) {
          console.log('🔄 Refreshing messages (stale data)');
          await loadMessages();
        } else {
          console.log('✅ Messages are fresh, skipping refresh');
        }
      } else {
        // 🚫 REMOVED: No need to manually refresh conversations - real-time listener handles this
        console.log('✅ Conversations refresh handled by real-time listener');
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
    if (!customerProfile?.id) {
      return null; // Don't render if no customer profile
    }
    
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
    if (!customerProfile?.id) {
      return null; // Don't render if no customer profile
    }
    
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
            <Text style={[styles.timeText, hasUnread && styles.unreadTimeText]}>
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
    if (!customerProfile?.id) {
      return 'Driver'; // Fallback if no customer profile
    }
    
    if (selectedConversationId) {
      // Find the conversation to get participant info
      const conversation = conversations.find(c => c.id === selectedConversationId);
      if (conversation) {
        console.log('🔍 Customer profile ID:', customerProfile.id);
        console.log('🔍 Participant 1 ID:', conversation.participant1Id);
        console.log('🔍 Participant 2 ID:', conversation.participant2Id);
        
        const otherParticipant = conversation.participant1Id === customerProfile.id 
          ? {
              name: conversation.participant2Name,
              email: conversation.participant2Email
            }
          : {
              name: conversation.participant1Name,
              email: conversation.participant1Email
            };
        
        console.log('🔍 Other participant:', otherParticipant);
        const conversationName = `${otherParticipant.name || 'Driver'}`;
        console.log('🔍 Final conversation name:', conversationName);
        return conversationName;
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

  const getConversationName = () => {
    if (!customerProfile?.id) {
      return 'Driver'; // Fallback if no customer profile
    }
    
    // Debug: log what we have
    console.log('🔍 Getting conversation name:', {
      selectedConversationId,
      conversationsCount: conversations.length,
      routeParams: route?.params
    });
    
    if (selectedConversationId) {
      const conversation = conversations.find(c => c.id === selectedConversationId);
      console.log('🔍 Found conversation:', conversation);
      
      if (conversation) {
        console.log('🔍 Customer profile ID:', customerProfile.id);
        console.log('🔍 Participant 1 ID:', conversation.participant1Id);
        console.log('🔍 Participant 2 ID:', conversation.participant2Id);
        
        const otherParticipant = conversation.participant1Id === customerProfile.id 
          ? {
              name: conversation.participant2Name,
              email: conversation.participant2Email
            }
          : {
              name: conversation.participant1Name,
              email: conversation.participant1Email
            };
        
        console.log('🔍 Other participant:', otherParticipant);
        const conversationName = `${otherParticipant.name || 'Driver'}`;
        console.log('🔍 Final conversation name:', conversationName);
        return conversationName;
      }
    }
    
    // Fallback to route params
    const driverName = route?.params?.driverName;
    if (driverName) {
      return `${driverName}`;
    }
    
    return 'Driver';
  };

  // Show individual conversation messages
  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {console.log('🎯 Rendering conversation view with:', { selectedConversationId, selectedOrderId, messagesLength: messages.length })}
      {/* Conversation Header */}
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
          <Text style={styles.pageTitle}>
            {getConversationName() || `Chat with ${route?.params?.driverName || 'Driver'}` || 'Loading conversation...'}
          </Text>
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
          <FlatList
            key={`${selectedConversationId || selectedOrderId}-${messages.length}`}
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessageItem}
            style={styles.messagesList}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            inverted={true}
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

      {/* Message Input - only show if we have a selectedConversationId or selectedOrderId */}
      {(selectedConversationId || selectedOrderId) && (
        <View style={styles.inputContainer}>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.messageInput}
              placeholder="Type a message..."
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
    </KeyboardAvoidingView>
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
    color: '#666',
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
    backgroundColor: '#fff',
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16, // Account for safe area
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#f8f9fa',
    borderRadius: 24,
    marginHorizontal: 8,
  },
  messageInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    maxHeight: 100,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: 'transparent',
    borderRadius: 20,
    marginRight: 8,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#434fa8',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  sendButtonDisabled: {
    backgroundColor: '#ccc',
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
    borderColor: '#434fa8',
    backgroundColor: '#f0f2ff',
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
  unreadParticipantName: {
    color: '#434fa8',
    fontWeight: '700',
  },
  unreadLastMessage: {
    color: '#666',
    fontWeight: '500',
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
    backgroundColor: 'transparent',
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
    fontSize: 16,
    color: '#666',
    lineHeight: 18,
  },
  pageHeader: {
    paddingHorizontal: 26,
    paddingTop: Platform.OS === 'ios' ? 60 : 16,
    paddingBottom: 20,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    padding: 8,
    marginRight: 12,
    borderRadius: 20,
    backgroundColor: 'transparent',
  },
  headerInfo: {
    flex: 1,
  },

  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  messageInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    maxHeight: 100,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 20,
    marginRight: 12,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#434fa8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#ccc',
  },

}); 