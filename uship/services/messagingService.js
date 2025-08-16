import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  query, 
  where,
  orderBy,
  onSnapshot
} from 'firebase/firestore';

/**
 * Get all conversations for a user with unread counts
 * @param {string} userId - User ID
 * @returns {Promise<Array>} Array of conversations with unread counts
 */
export const getUserConversations = async (userId) => {
  try {
    console.log('Fetching conversations for customer: [REDACTED]');
    const conversationsRef = collection(db, 'conversations');
    
    // Query conversations where user is either participant1 or participant2
    const q = query(
      conversationsRef,
      where('participant1Id', '==', userId)
    );
    
    const q2 = query(
      conversationsRef,
      where('participant2Id', '==', userId)
    );
    
    // Execute both queries
    const [snapshot1, snapshot2] = await Promise.all([
      getDocs(q),
      getDocs(q2)
    ]);
    
    // Combine results
    const conversations = [];
    snapshot1.forEach((doc) => {
      const data = doc.data();
      conversations.push({
        id: doc.id,
        ...data,
        participant1Name: data.participant1Name || 'Unknown',
        participant2Name: data.participant2Name || 'Unknown'
      });
    });
    
    snapshot2.forEach((doc) => {
      const data = doc.data();
      conversations.push({
        id: doc.id,
        ...data,
        participant1Name: data.participant1Name || 'Unknown',
        participant2Name: data.participant2Name || 'Unknown'
      });
    });

    console.log('Found conversations:', conversations.length);

    // Calculate unread counts for each conversation
    const conversationsWithUnread = await Promise.all(
      conversations.map(async (conversation) => {
        try {
          const unreadCount = await getUnreadMessageCount(conversation.id, userId);
          return {
            ...conversation,
            unreadCount
          };
        } catch (error) {
          console.error('Error getting unread count for conversation:', conversation.id, error);
          return {
            ...conversation,
            unreadCount: 0
          };
        }
      })
    );

    // Sort by last message time
    conversationsWithUnread.sort((a, b) => {
      const dateA = a.lastMessageAt?.toDate ? a.lastMessageAt.toDate() : new Date(a.lastMessageAt || 0);
      const dateB = b.lastMessageAt?.toDate ? b.lastMessageAt.toDate() : new Date(b.lastMessageAt || 0);
      return dateB - dateA;
    });

    // Keep only one conversation per unique user (most recent one)
    const uniqueConversations = [];
    const seenUsers = new Set();
    
    conversationsWithUnread.forEach((conversation) => {
      const otherUserId = conversation.participant1Id === userId 
        ? conversation.participant2Id 
        : conversation.participant1Id;
      
      if (!seenUsers.has(otherUserId)) {
        seenUsers.add(otherUserId);
        uniqueConversations.push(conversation);
      }
    });

    console.log('Returning unique conversations:', uniqueConversations.length);
    return uniqueConversations;
  } catch (error) {
    console.error('Error loading conversations:', error);
    throw error;
  }
};

/**
 * Get messages for a conversation
 * @param {string} conversationId - Conversation ID
 * @returns {Promise<Array>} Array of messages
 */
export const getConversationMessages = async (conversationId) => {
  try {
    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('conversationId', '==', conversationId)
    );

    const querySnapshot = await getDocs(q);
    const messages = [];
    
    querySnapshot.forEach((doc) => {
      messages.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    // Sort by creation date
    messages.sort((a, b) => {
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateA - dateB;
    });

    return messages;
  } catch (error) {
    console.error('Error loading messages:', error);
    throw error;
  }
};

/**
 * Get messages for an order
 * @param {string} orderId - Order ID
 * @returns {Promise<Array>} Array of messages
 */
export const getMessages = async (orderId) => {
  try {
    console.log('🔍 Getting messages for order:', orderId);
    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('orderId', '==', orderId)
    );

    const querySnapshot = await getDocs(q);
    console.log('🔍 Found', querySnapshot.size, 'messages for order');
    
    const messages = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      messages.push({
        id: doc.id,
        ...data,
      });
    });

    // Sort by creation date (oldest first for chat display)
    messages.sort((a, b) => {
      const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
      return dateA - dateB;
    });

    console.log('✅ Returning', messages.length, 'messages sorted by creation date');
    return messages;
  } catch (error) {
    console.error('Error loading messages for order:', error);
    throw error;
  }
};

/**
 * Mark messages as read for a user in an order
 * @param {string} orderId - Order ID
 * @param {string} userId - User ID who is reading the messages
 * @returns {Promise<void>}
 */
export const markMessagesAsRead = async (orderId, userId) => {
  try {
    console.log('📖 Marking messages as read for order: [REDACTED], user: [REDACTED]');
    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('orderId', '==', orderId),
      where('senderId', '!=', userId)
    );

    const querySnapshot = await getDocs(q);
    console.log('📖 Found', querySnapshot.size, 'messages to mark as read');
    
    const updatePromises = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      if (!data.readBy || !data.readBy.includes(userId)) {
        const readBy = data.readBy || [];
        readBy.push(userId);
        updatePromises.push(
          updateDoc(doc.ref, {
            readBy: readBy,
            readAt: new Date()
          })
        );
      }
    });

    await Promise.all(updatePromises);
    console.log('✅ Marked', updatePromises.length, 'messages as read');
  } catch (error) {
    console.error('Error marking messages as read:', error);
    // Don't throw error for read receipts - it's not critical
  }
};

/**
 * Send a message
 * @param {Object} messageData - Message data
 * @returns {Promise<string>} Message ID
 */
export const sendMessage = async (messageData) => {
  try {
    const messagesRef = collection(db, 'messages');
    const docRef = await addDoc(messagesRef, {
      ...messageData,
      createdAt: new Date(),
      readBy: { [messageData.senderId]: true } // Initialize with sender as having read it
    });

    // Update conversation last message if conversationId is provided
    if (messageData.conversationId) {
      await updateConversationLastMessage(
        messageData.conversationId, 
        messageData.message, 
        messageData.senderId
      );
    }

    return docRef.id;
  } catch (error) {
    console.error('Error sending message:', error);
    throw error;
  }
};

/**
 * Update conversation's last message info
 * @param {string} conversationId - Conversation ID
 * @param {string} lastMessage - Last message text
 * @param {string} senderId - Sender ID
 * @returns {Promise<void>}
 */
export const updateConversationLastMessage = async (conversationId, lastMessage, senderId) => {
  try {
    const conversationRef = doc(db, 'conversations', conversationId);
    await updateDoc(conversationRef, {
      lastMessage,
      lastMessageAt: new Date(),
      lastMessageBy: senderId,
    });
  } catch (error) {
    console.error('Error updating conversation:', error);
    throw error;
  }
};

/**
 * Create or find conversation between two users
 * @param {string} userId1 - First user ID
 * @param {string} userId2 - Second user ID
 * @param {Object} user1Info - First user info
 * @param {Object} user2Info - Second user info
 * @param {string} orderId - Order ID (optional)
 * @returns {Promise<string>} Conversation ID
 */
export const createOrFindConversation = async (userId1, userId2, user1Info, user2Info, orderId = null) => {
  try {
    // Check if conversation already exists between these two users
    const conversationsRef = collection(db, 'conversations');
    const existingConvoQuery = query(
      conversationsRef,
      where('participant1Id', 'in', [userId1, userId2]),
      where('participant2Id', 'in', [userId1, userId2])
    );
    
    const existingSnapshot = await getDocs(existingConvoQuery);
    
    // Filter to find conversation between these exact two users
    let existingConversation = null;
    existingSnapshot.forEach((doc) => {
      const data = doc.data();
      if ((data.participant1Id === userId1 && data.participant2Id === userId2) ||
          (data.participant1Id === userId2 && data.participant2Id === userId1)) {
        existingConversation = { id: doc.id, ...data };
      }
    });
    
    if (existingConversation) {
      return existingConversation.id;
    }

    // Create new conversation
    const conversationData = {
      ...(orderId && { orderId }),
      participant1Id: userId1,
      participant1Name: user1Info.name || user1Info.username,
      participant1Email: user1Info.email,
      participant2Id: userId2,
      participant2Name: user2Info.name || user2Info.username,
      participant2Email: user2Info.email,
      lastMessage: '',
      lastMessageAt: new Date(),
      lastMessageBy: '',
      createdAt: new Date(),
    };

    const docRef = await addDoc(conversationsRef, conversationData);
    return docRef.id;
  } catch (error) {
    console.error('Error creating/finding conversation:', error);
    throw error;
  }
};

/**
 * Update message status (for negotiations)
 * @param {string} messageId - Message ID
 * @param {string} status - New status
 * @returns {Promise<void>}
 */
export const updateMessageStatus = async (messageId, status) => {
  try {
    const messageRef = doc(db, 'messages', messageId);
    await updateDoc(messageRef, {
      'negotiationData.status': status
    });
  } catch (error) {
    console.error('Error updating message status:', error);
    throw error;
  }
};

/**
 * Send a complete message with conversation update
 * @param {Object} messageData - Message data
 * @param {string} conversationId - Conversation ID
 * @returns {Promise<string>} Message ID
 */
export const sendCompleteMessage = async (messageData, conversationId) => {
  try {
    // Send the message
    const messageId = await sendMessage(messageData);
    
    // Update conversation
    await updateConversationLastMessage(
      conversationId, 
      messageData.message, 
      messageData.senderId
    );
    
    return messageId;
  } catch (error) {
    console.error('Error sending complete message:', error);
    throw error;
  }
};

/**
 * Create conversation for an order between customer and driver
 * @param {string} orderId - Order ID
 * @param {Object} customer - Customer info
 * @param {Object} driver - Driver info
 * @returns {Promise<string>} Conversation ID
 */
export const createConversationForOrder = async (orderId, customer, driver) => {
  try {
    // Check if conversation already exists between these two users
    const existingConversationId = await createOrFindConversation(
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
      conversationId: existingConversationId,
      senderId: driver.driverId,
      senderName: driver.driverName,
      message: `Hi! I've accepted your delivery order and will handle the pickup from ${customer.pickupAddress} to ${customer.destinationAddress}. Let me know when you're ready!`,
    };

    await sendCompleteMessage(messageData, existingConversationId);

    return existingConversationId;
  } catch (error) {
    console.error('Error creating conversation:', error);
    throw error;
  }
};

/**
 * Get unread message count for a user in a conversation
 * @param {string} conversationId - Conversation ID
 * @param {string} currentUserId - User ID
 * @returns {Promise<number>} Number of unread messages
 */
export const getUnreadMessageCount = async (conversationId, currentUserId) => {
  try {
    // Get all messages for this conversation
    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('conversationId', '==', conversationId)
    );
    
    const snapshot = await getDocs(q);
    let unreadCount = 0;
    
    // Count messages that are not read by current user and not sent by current user
    snapshot.forEach((doc) => {
      const message = doc.data();
      const isReadByCurrentUser = message.readBy && message.readBy[currentUserId] === true;
      const isSentByCurrentUser = message.senderId === currentUserId;
      
      if (!isSentByCurrentUser && !isReadByCurrentUser) {
        unreadCount++;
      }
    });
    
    return unreadCount;
  } catch (error) {
    console.error('Error counting unread messages:', error);
    return 0;
  }
};

/**
 * Mark all messages in a conversation as read by a user
 * @param {string} conversationId - Conversation ID
 * @param {string} userId - User ID
 * @returns {Promise<void>}
 */
export const markConversationAsRead = async (conversationId, userId) => {
  try {
    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('conversationId', '==', conversationId)
    );

    const querySnapshot = await getDocs(q);
    
    const updatePromises = [];
    querySnapshot.forEach((docSnapshot) => {
      const messageData = docSnapshot.data();
      
      // Only mark messages not sent by this user
      if (messageData.senderId !== userId) {
        // If user hasn't read this message yet, mark it as read
        if (!messageData.readBy || messageData.readBy[userId] !== true) {
          updatePromises.push(
            updateDoc(doc(db, 'messages', docSnapshot.id), {
              [`readBy.${userId}`]: true
            })
          );
        }
      }
    });

    await Promise.all(updatePromises);
    console.log(`Marked ${updatePromises.length} messages as read for user [REDACTED] in conversation [REDACTED]`);
  } catch (error) {
    console.error('Error marking conversation as read:', error);
    throw error;
  }
};

/**
 * Subscribe to conversations for real-time updates with LIVE unread counts
 * Uses efficient real-time listeners for both conversations and message counts
 * 
 * @param {string} userId - User ID
 * @param {Function} callback - Callback function to handle updates
 * @returns {Function} Unsubscribe function
 */
export const subscribeToConversations = (userId, callback) => {
  try {
    console.log('🔴 Setting up LIVE unread count conversations listener for user:', userId);
    
    const conversationsRef = collection(db, 'conversations');
    const messagesRef = collection(db, 'messages');
    
    // Query conversations where user is either participant1 or participant2
    const q1 = query(
      conversationsRef,
      where('participant1Id', '==', userId)
    );
    
    const q2 = query(
      conversationsRef,
      where('participant2Id', '==', userId)
    );
    
    // 🆕 Set up real-time messages listener for user's conversations to track unread counts
    // First try to query by participantIds, fallback to broader query if that field doesn't exist
    let messagesUnsubscribe;
    
    try {
      // Try the more targeted query first
      const userMessagesQuery = query(
        messagesRef,
        where('participantIds', 'array-contains', userId)
      );
      
      messagesUnsubscribe = onSnapshot(
        userMessagesQuery,
        (messagesSnapshot) => {
          console.log('🎯 Using targeted messages query, found:', messagesSnapshot.docs.length, 'messages');
          processConversationsWithUnreadCounts(userId, q1, q2, messagesSnapshot, callback);
        }
      );
    } catch (error) {
      console.log('⚠️ Targeted query failed, falling back to broader query:', error.message);
      // Fallback to broader query if participantIds field doesn't exist
      messagesUnsubscribe = onSnapshot(
        query(messagesRef),
        (messagesSnapshot) => {
          console.log('🔄 Using broader messages query, found:', messagesSnapshot.docs.length, 'messages');
          processConversationsWithUnreadCounts(userId, q1, q2, messagesSnapshot, callback);
        }
      );
    }
    
    // Set up conversation listeners
    const unsubscribe1 = onSnapshot(q1, (snapshot1) => {
      processConversationsWithUnreadCounts(userId, q1, q2, null, callback);
    });
    
    const unsubscribe2 = onSnapshot(q2, (snapshot2) => {
      processConversationsWithUnreadCounts(userId, q1, q2, null, callback);
    });
    
    // Return unsubscribe function that cleans up all listeners
    return () => {
      unsubscribe1();
      unsubscribe2();
      messagesUnsubscribe();
    };
  } catch (error) {
    console.error('Error setting up conversations listener:', error);
    return () => {}; // Return empty function if setup fails
  }
};

// 🆕 Helper function to process conversations with real-time unread counts
const processConversationsWithUnreadCounts = async (userId, q1, q2, messagesSnapshot, callback) => {
  try {
    // Get conversations from both queries
    const [snapshot1, snapshot2] = await Promise.all([
      getDocs(q1),
      getDocs(q2)
    ]);
    
    const conversations1 = snapshot1.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    const conversations2 = snapshot2.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // Combine conversations
    const allConversations = [...conversations1, ...conversations2];
    
    // 🆕 Calculate unread counts efficiently using messages snapshot if available
    const conversationsWithUnreadPromises = allConversations.map(async (conversation) => {
      let unreadCount = 0;
      
      if (messagesSnapshot) {
        // Use the real-time messages snapshot to count unread messages
        console.log('🔍 Processing conversation:', conversation.id, 'with messages snapshot:', messagesSnapshot.docs.length);
        
        messagesSnapshot.docs.forEach(doc => {
          const message = doc.data();
          console.log('🔍 Message:', {
            id: doc.id,
            conversationId: message.conversationId,
            orderId: message.orderId,
            senderId: message.senderId,
            readBy: message.readBy,
            conversationMatch: message.conversationId === conversation.id,
            orderMatch: message.orderId === conversation.orderId
          });
          
          // Check if message belongs to this conversation
          if (message.conversationId === conversation.id || message.orderId === conversation.orderId) {
            const isReadByCurrentUser = message.readBy && message.readBy[userId] === true;
            const isSentByCurrentUser = message.senderId === userId;
            
            console.log('🔍 Message matches conversation:', {
              isReadByCurrentUser,
              isSentByCurrentUser,
              willCountAsUnread: !isSentByCurrentUser && !isReadByCurrentUser
            });
            
            if (!isSentByCurrentUser && !isReadByCurrentUser) {
              unreadCount++;
              console.log('🔍 Incremented unread count for message:', doc.id);
            }
          }
        });
        
        console.log('🔍 Final unread count for conversation:', conversation.id, ':', unreadCount);
      }
      
      // 🆕 FALLBACK: If real-time method fails, use the old working method
      if (unreadCount === 0) {
        try {
          console.log('🔄 Real-time unread count is 0, falling back to old method for conversation:', conversation.id);
          const fallbackUnreadCount = await getUnreadMessageCount(conversation.id, userId);
          console.log('🔄 Fallback unread count for conversation:', conversation.id, ':', fallbackUnreadCount);
          unreadCount = fallbackUnreadCount;
        } catch (error) {
          console.log('⚠️ Fallback method also failed for conversation:', conversation.id, error.message);
        }
      }
      
      return {
        ...conversation,
        unreadCount
      };
    });
    
    // Wait for all async operations to complete
    const conversationsWithUnread = await Promise.all(conversationsWithUnreadPromises);
    
    // Sort by last message time
    conversationsWithUnread.sort((a, b) => {
      const dateA = a.lastMessageAt?.toDate ? a.lastMessageAt.toDate() : new Date(a.lastMessageAt || 0);
      const dateB = b.lastMessageAt?.toDate ? b.lastMessageAt.toDate() : new Date(b.lastMessageAt || 0);
      return dateB - dateA;
    });
    
    // Keep only one conversation per unique user (most recent one)
    const uniqueConversations = [];
    const seenUsers = new Set();
    
    conversationsWithUnread.forEach((conversation) => {
      const otherUserId = conversation.participant1Id === userId 
        ? conversation.participant2Id 
        : conversation.participant1Id;
      
      if (!seenUsers.has(otherUserId)) {
        seenUsers.add(otherUserId);
        uniqueConversations.push(conversation);
      }
    });
    
    callback(uniqueConversations);
  } catch (error) {
    console.error('Error processing conversations with unread counts:', error);
    callback([]);
  }
};

/**
 * Subscribe to messages for a conversation in real-time with read status tracking
 * @param {string} conversationId - Conversation ID
 * @param {Function} callback - Callback function to handle updates
 * @returns {Function} Unsubscribe function
 */
export const subscribeToMessages = (conversationId, callback) => {
  try {
    console.log('🔴 Setting up real-time messages listener for conversation:', conversationId);
    
    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('conversationId', '==', conversationId)
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const messages = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      // Sort by creation date
      messages.sort((a, b) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateA - dateB;
      });
      
      callback(messages);
    });
    
    return unsubscribe;
  } catch (error) {
    console.error('Error setting up messages listener:', error);
    return () => {}; // Return empty function if setup fails
  }
}; 