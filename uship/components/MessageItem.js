import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, Dimensions } from 'react-native';
import { formatTime } from '../utils/dateUtils';

const { width: screenWidth } = Dimensions.get('window');

const MessageItem = ({ 
  message, 
  isMyMessage, 
  currentUser, 
  onAcceptNegotiation, 
  onRejectNegotiation 
}) => {
  const isSystemMessage = message.senderId === 'system';
  const isNegotiationMessage = message.messageType === 'negotiation';
  const isNegotiationResponse = message.messageType === 'negotiation_response';
  const isPhotoMessage = message.messageType === 'photo' || message.messageType === 'delivery_completion';
  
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

  // Photo messages (including delivery completion)
  if (isPhotoMessage && (message.photoDownloadURL || message.photoUrl)) {
    const photoUrl = message.photoDownloadURL || message.photoUrl;
    const isDeliveryCompletion = message.messageType === 'delivery_completion';
    
    return (
      <View style={[
        styles.messageContainer,
        isMyMessage ? styles.myMessageContainer : styles.theirMessageContainer
      ]}>
        <View style={[
          styles.messageBubble,
          isMyMessage ? styles.myMessageBubble : styles.theirMessageBubble,
          isDeliveryCompletion && styles.deliveryCompletionBubble
        ]}>
          {!isMyMessage && (
            <Text style={styles.senderName}>{message.senderName}</Text>
          )}
          
          {isDeliveryCompletion && (
            <View style={styles.deliveryBadge}>
              <Text style={styles.deliveryBadgeText}>📦 Delivery Complete</Text>
            </View>
          )}
          
          <Image 
            source={{ uri: photoUrl }}
            style={styles.photoMessage}
            resizeMode="cover"
            onError={() => console.log('❌ Failed to load photo:', photoUrl)}
          />
          
          {message.message && (
            <Text style={[
              styles.messageText,
              isMyMessage ? styles.myMessageText : styles.theirMessageText
            ]}>
              {message.message}
            </Text>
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

  // Negotiation messages need special handling
  if (isNegotiationMessage || isNegotiationResponse) {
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
                onPress={() => onAcceptNegotiation(message)}
              >
                <Text style={styles.acceptNegotiationButtonText}>✅ Accept</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.rejectNegotiationButton}
                onPress={() => onRejectNegotiation(message)}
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
  
  // Regular messages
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

const styles = StyleSheet.create({
  messageContainer: {
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  myMessageContainer: {
    alignItems: 'flex-end',
  },
  theirMessageContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  myMessageBubble: {
    backgroundColor: '#434fa8',
    borderBottomRightRadius: 6,
  },
  theirMessageBubble: {
    backgroundColor: '#f0f0f0',
    borderBottomLeftRadius: 6,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 2,
  },
  myMessageText: {
    color: '#fff',
  },
  theirMessageText: {
    color: '#1a1a1a',
  },
  messageTime: {
    fontSize: 11,
    marginTop: 2,
  },
  myMessageTime: {
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'right',
  },
  theirMessageTime: {
    color: '#999',
  },
  systemMessageContainer: {
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  systemMessageBubble: {
    backgroundColor: '#f8f9fa',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
    maxWidth: '80%',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  systemMessageText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  systemMessageTime: {
    fontSize: 11,
    color: '#999',
    textAlign: 'center',
    marginTop: 4,
  },
  senderName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#434fa8',
    marginBottom: 4,
  },
  negotiationBubble: {
    borderWidth: 2,
    borderColor: '#FFA500',
  },
  myNegotiationBubble: {
    backgroundColor: '#f0f2ff',
    borderColor: '#434fa8',
  },
  theirNegotiationBubble: {
    backgroundColor: '#fff9e6',
    borderColor: '#FFA500',
  },
  negotiationActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  acceptNegotiationButton: {
    backgroundColor: '#28a745',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
    flex: 1,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  acceptNegotiationButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  rejectNegotiationButton: {
    backgroundColor: '#dc3545',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
    flex: 1,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  rejectNegotiationButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  negotiationStatus: {
    marginTop: 10,
    padding: 8,
    borderRadius: 12,
    backgroundColor: '#f8f9fa',
    alignItems: 'center',
  },
  negotiationStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  photoMessage: {
    width: Math.min(screenWidth * 0.6, 300), // Responsive width with max limit
    height: Math.min(screenWidth * 0.6, 300), // Square aspect ratio
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#f0f0f0', // Light background while loading
  },
  deliveryCompletionBubble: {
    backgroundColor: '#e0f7fa', // Light blue background for delivery completion
    borderColor: '#4fb3d4', // Darker blue border
    borderWidth: 2,
  },
  deliveryBadge: {
    backgroundColor: '#4fb3d4',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  deliveryBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});

export default MessageItem; 