import React, { useState, useEffect } from 'react';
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
import { 
  submitDriverReview, 
  checkReviewEligibility,
  getDriverReviews 
} from '../services/reviewService';

export default function ReviewSection({
  order,
  customerId,
}) {
  const [reviewEligible, setReviewEligible] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [submittedReviewData, setSubmittedReviewData] = useState(null);
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showNoteInput, setShowNoteInput] = useState(false);

  useEffect(() => {
    checkOrderReviewStatus();
  }, [order.id]);

  const checkOrderReviewStatus = async () => {
    try {
      console.log('🔍 Checking review status for order:', order.id);
      
      const eligibility = await checkReviewEligibility(order.id);
      console.log('📊 Review eligibility:', eligibility);
      
      if (eligibility.eligible) {
        if (eligibility.alreadyReviewed) {
          // Fetch the submitted review data
          await fetchSubmittedReview(order.driverId, order.id);
        } else {
          setReviewEligible(true);
          setReviewSubmitted(false);
        }
      }
    } catch (error) {
      console.error('❌ Error checking review status:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSubmittedReview = async (driverId, orderId) => {
    try {
      console.log('🔍 Fetching submitted review for order:', orderId);
      
      const response = await getDriverReviews(driverId, 50, 0);
      
      if (response.success && response.reviews) {
        const orderReview = response.reviews.find(review => review.orderId === orderId);
        
        if (orderReview) {
          console.log('✅ Found submitted review:', orderReview);
          setSubmittedReviewData({
            rating: orderReview.rating,
            note: orderReview.note || '',
          });
          setReviewSubmitted(true);
          setReviewEligible(false);
        }
      }
    } catch (error) {
      console.error('❌ Error fetching submitted review:', error);
    }
  };

  const handleStarPress = (starRating) => {
    setRating(starRating);
    if (starRating > 0 && !showNoteInput) {
      setShowNoteInput(true);
    }
  };

  const handleSubmitReview = async () => {
    if (rating === 0) {
      Alert.alert('Rating Required', 'Please select a star rating before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await submitDriverReview({
        rating,
        note: note.trim(),
        orderId: order.id,
        driverId: order.driverId,
      });
      
      // Update local state
      setSubmittedReviewData({
        rating,
        note: note.trim(),
      });
      setReviewSubmitted(true);
      setReviewEligible(false);
      
      console.log('✅ Review submitted successfully');
      Alert.alert('Success', 'Review submitted successfully!');
    } catch (error) {
      console.error('❌ Error submitting review:', error);
      Alert.alert('Error', 'Failed to submit review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="small" color="#007AFF" />
        <Text style={styles.loadingText}>Checking review status...</Text>
      </View>
    );
  }

  // Don't show anything if not eligible and not submitted
  if (!reviewEligible && !reviewSubmitted) {
    return null;
  }

  // Show submitted review
  if (reviewSubmitted && submittedReviewData) {
    return (
      <View style={styles.reviewContainer}>
        <View style={styles.ratingDisplay}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Ionicons
              key={star}
              name={star <= submittedReviewData.rating ? "star" : "star-outline"}
              size={20}
              color={star <= submittedReviewData.rating ? "#FFD700" : "#ccc"}
            />
          ))}
          <Text style={styles.ratingText}>{submittedReviewData.rating}/5</Text>
        </View>
        
        {submittedReviewData.note && (
          <Text style={styles.noteText}>"{submittedReviewData.note}"</Text>
        )}
      </View>
    );
  }

  // Show review form
  if (reviewEligible) {
    return (
      <View style={styles.reviewContainer}>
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
                size={28}
                color={star <= rating ? "#FFD700" : "#e0e0e0"}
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
            onPress={handleSubmitReview}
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

  return null;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    marginTop: 8,
  },
  loadingText: {
    marginLeft: 8,
    fontSize: 12,
    color: '#666',
  },
  reviewContainer: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    marginTop: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  reviewTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginLeft: 6,
  },
  reviewSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
    textAlign: 'center',
  },
  starsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 12,
  },
  starButton: {
    padding: 4,
    marginHorizontal: 4,
  },
  ratingLabel: {
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    color: '#434fa8',
    marginBottom: 16,
  },
  noteContainer: {
    marginBottom: 16,
  },
  noteInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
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
    backgroundColor: '#434fa8',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  ratingDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginLeft: 8,
  },
  noteText: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 4,
  },
});
