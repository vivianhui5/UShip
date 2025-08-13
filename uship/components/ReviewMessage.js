import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function ReviewMessage({
  driverName,
  orderId,
  driverId,
  onSubmitReview,
  onReviewSubmitted,
  isReviewSubmitted = false,
  submittedRating = 0,
  submittedNote = '',
}) {
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);

  const handleStarPress = (starRating) => {
    setRating(starRating);
    if (starRating > 0 && !showNoteInput) {
      setShowNoteInput(true);
    }
  };

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert('Rating Required', 'Please select a star rating before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitReview({
        rating,
        note: note.trim(),
        orderId,
        driverId,
      });
      
      // Call the callback to update parent state
      onReviewSubmitted({
        rating,
        note: note.trim(),
      });
      
      console.log('✅ Review submitted successfully');
    } catch (error) {
      console.error('❌ Error submitting review:', error);
      Alert.alert('Error', 'Failed to submit review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // If review already submitted, show the submitted review
  if (isReviewSubmitted) {
    return (
      <View style={styles.reviewMessageContainer}>
              <View style={styles.reviewHeader}>
        <Ionicons name="star" size={20} color="#FFD700" />
        <Text style={styles.reviewTitle}>Order Review Submitted</Text>
      </View>
        
        <View style={styles.ratingDisplay}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Ionicons
              key={star}
              name={star <= submittedRating ? "star" : "star-outline"}
              size={24}
              color={star <= submittedRating ? "#FFD700" : "#ccc"}
            />
          ))}
          <Text style={styles.ratingText}>{submittedRating}/5</Text>
        </View>
        
        {submittedNote && (
          <Text style={styles.noteText}>"{submittedNote}"</Text>
        )}
        
        <Text style={styles.reviewStatus}>Thank you for your feedback!</Text>
      </View>
    );
  }

  return (
    <View style={styles.reviewMessageContainer}>
      <View style={styles.reviewHeader}>
        <Ionicons name="star-outline" size={20} color="#007AFF" />
        <Text style={styles.reviewTitle}>Review this order</Text>
      </View>
      
      <Text style={styles.reviewSubtitle}>
        How was your experience with this delivery?
      </Text>
      
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            onPress={() => handleStarPress(star)}
            style={styles.starButton}
          >
            <Ionicons
              name={star <= rating ? "star" : "star-outline"}
              size={32}
              color={star <= rating ? "#FFD700" : "#ccc"}
            />
          </TouchableOpacity>
        ))}
      </View>
      
      {rating > 0 && (
        <Text style={styles.ratingLabel}>
          {rating === 1 && "Poor"}
          {rating === 2 && "Fair"}
          {rating === 3 && "Good"}
          {rating === 4 && "Very Good"}
          {rating === 5 && "Excellent"}
        </Text>
      )}
      
      {showNoteInput && (
        <View style={styles.noteContainer}>
          <TextInput
            style={styles.noteInput}
            placeholder="Add a note (optional)"
            value={note}
            onChangeText={setNote}
            multiline={true}
            maxLength={500}
            textAlignVertical="top"
          />
          <Text style={styles.noteCharCount}>{note.length}/500</Text>
        </View>
      )}
      
      {rating > 0 && (
        <TouchableOpacity
          style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>Submit Review</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  reviewMessageContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    padding: 16,
    marginVertical: 8,
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginLeft: 8,
  },
  reviewSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  starsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 12,
  },
  starButton: {
    padding: 4,
    marginHorizontal: 2,
  },
  ratingLabel: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '500',
    color: '#007AFF',
    marginBottom: 16,
  },
  noteContainer: {
    marginBottom: 16,
  },
  noteInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    minHeight: 80,
    backgroundColor: '#fff',
  },
  noteCharCount: {
    textAlign: 'right',
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  submitButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  ratingDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  ratingText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginLeft: 12,
  },
  noteText: {
    fontSize: 14,
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    marginBottom: 12,
    paddingHorizontal: 16,
  },
  reviewStatus: {
    fontSize: 14,
    color: '#28a745',
    textAlign: 'center',
    fontWeight: '500',
  },
});
