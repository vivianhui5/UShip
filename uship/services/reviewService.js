import { auth } from '../config/firebase';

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
    
    return data;
  } catch (error) {
    console.error('Error submitting driver review:', error);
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
    
    return data;
  } catch (error) {
    console.error('Error fetching driver reviews:', error);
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
    
    return data;
  } catch (error) {
    console.error('Error checking review eligibility:', error);
    throw error;
  }
};
