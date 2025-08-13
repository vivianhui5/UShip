import { auth } from '../config/firebase';
import * as FunctionsService from './functionsService';

/**
 * Submit a driver review
 * @param {Object} reviewData - Review data
 * @param {string} reviewData.driverId - Driver ID
 * @param {string} reviewData.orderId - Order ID
 * @param {number} reviewData.rating - Rating (1-5)
 * @param {string} reviewData.note - Optional review note
 * @returns {Promise<Object>} Review submission result
 */
export const submitDriverReview = async (reviewData) => {
  try {
    console.log('📝 Submitting driver review:', reviewData);
    
    const { driverId, orderId, rating, note } = reviewData;
    
    // Validation
    if (!driverId || !orderId || !rating) {
      throw new Error('Driver ID, order ID, and rating are required');
    }
    
    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      throw new Error('Rating must be a number between 1 and 5');
    }
    
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }
    
    const token = await user.getIdToken();
    
    const response = await fetch('https://us-central1-uship-4a210.cloudfunctions.net/submitDriverReview', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        driverId,
        orderId,
        rating,
        note: note || '',
      }),
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to submit review');
    }
    
    console.log('✅ Review submitted successfully:', data);
    return data;
  } catch (error) {
    console.error('❌ Error submitting driver review:', error);
    throw error;
  }
};

/**
 * Get reviews for a specific driver
 * @param {string} driverId - Driver ID
 * @param {number} limit - Maximum number of reviews to fetch
 * @param {number} offset - Offset for pagination
 * @returns {Promise<Object>} Driver reviews and stats
 */
export const getDriverReviews = async (driverId, limit = 10, offset = 0) => {
  try {
    console.log('📖 Fetching driver reviews for:', driverId);
    
    if (!driverId) {
      throw new Error('Driver ID is required');
    }
    
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }
    
    const token = await user.getIdToken();
    const params = new URLSearchParams({
      driverId,
      limit: limit.toString(),
      offset: offset.toString(),
    });
    
    const response = await fetch(`https://us-central1-uship-4a210.cloudfunctions.net/getDriverReviews?${params}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch reviews');
    }
    
    console.log('✅ Driver reviews fetched successfully:', data);
    return data;
  } catch (error) {
    console.error('❌ Error fetching driver reviews:', error);
    throw error;
  }
};

/**
 * Check if an order is eligible for review
 * @param {string} orderId - Order ID
 * @returns {Promise<Object>} Review eligibility information
 */
export const checkReviewEligibility = async (orderId) => {
  try {
    console.log('🔍 Checking review eligibility for order:', orderId);
    
    if (!orderId) {
      throw new Error('Order ID is required');
    }
    
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }
    
    const token = await user.getIdToken();
    const params = new URLSearchParams({ orderId });
    
    const response = await fetch(`https://us-central1-uship-4a210.cloudfunctions.net/checkReviewEligibility?${params}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Failed to check review eligibility');
    }
    
    console.log('✅ Review eligibility checked:', data);
    return data;
  } catch (error) {
    console.error('❌ Error checking review eligibility:', error);
    throw error;
  }
};

/**
 * Check if user can review a specific driver for an order
 * This is a convenience function that combines eligibility check with driver info
 * @param {string} orderId - Order ID
 * @param {string} driverId - Driver ID to verify
 * @returns {Promise<boolean>} Whether review can be submitted
 */
export const canReviewDriver = async (orderId, driverId) => {
  try {
    const eligibility = await checkReviewEligibility(orderId);
    
    return (
      eligibility.eligible && 
      eligibility.driverId === driverId &&
      !eligibility.alreadyReviewed
    );
  } catch (error) {
    console.warn('Error checking driver review eligibility:', error);
    return false;
  }
};

/**
 * Format review data for display
 * @param {Object} review - Raw review data
 * @returns {Object} Formatted review data
 */
export const formatReview = (review) => {
  return {
    id: review.id,
    rating: review.rating,
    note: review.note || '',
    customerName: review.customer?.name || 'Anonymous',
    createdAt: review.createdAt,
    // Format date for display
    dateString: review.createdAt ? new Date(review.createdAt.seconds * 1000).toLocaleDateString() : '',
  };
};

/**
 * Format driver stats for display
 * @param {Object} stats - Raw driver stats
 * @returns {Object} Formatted driver stats
 */
export const formatDriverStats = (stats) => {
  return {
    averageRating: stats.averageRating || 0,
    totalReviews: stats.totalReviews || 0,
    // Format rating for display (e.g., "4.5")
    ratingString: stats.averageRating ? stats.averageRating.toFixed(1) : '0.0',
    // Generate star display data
    stars: generateStarDisplay(stats.averageRating || 0),
  };
};

/**
 * Generate star display data for ratings
 * @param {number} rating - Average rating (0-5)
 * @returns {Array} Array of star objects for display
 */
export const generateStarDisplay = (rating) => {
  const stars = [];
  const fullStars = Math.floor(rating);
  const hasHalfStar = rating % 1 >= 0.5;
  
  // Full stars
  for (let i = 0; i < fullStars; i++) {
    stars.push({ type: 'full', key: i });
  }
  
  // Half star
  if (hasHalfStar) {
    stars.push({ type: 'half', key: fullStars });
  }
  
  // Empty stars
  const emptyStars = 5 - Math.ceil(rating);
  for (let i = 0; i < emptyStars; i++) {
    stars.push({ type: 'empty', key: fullStars + (hasHalfStar ? 1 : 0) + i });
  }
  
  return stars;
};

/**
 * Get cached review eligibility to avoid repeated API calls
 * Useful for checking multiple times in the same session
 */
const eligibilityCache = new Map();

export const getCachedReviewEligibility = async (orderId) => {
  if (eligibilityCache.has(orderId)) {
    const cached = eligibilityCache.get(orderId);
    const age = Date.now() - cached.timestamp;
    
    // Cache for 5 minutes
    if (age < 5 * 60 * 1000) {
      return cached.data;
    }
  }
  
  const eligibility = await checkReviewEligibility(orderId);
  eligibilityCache.set(orderId, {
    data: eligibility,
    timestamp: Date.now(),
  });
  
  return eligibility;
};

/**
 * Clear the eligibility cache for a specific order
 * Useful after submitting a review
 * @param {string} orderId - Order ID to clear from cache
 */
export const clearEligibilityCache = (orderId) => {
  if (orderId) {
    eligibilityCache.delete(orderId);
  } else {
    eligibilityCache.clear();
  }
};
