import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { formatTime } from '../utils/dateUtils';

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
});

export default MessageItem; 