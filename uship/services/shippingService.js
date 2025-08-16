// ⚠️ DEPRECATED: This file is a legacy fallback service
// All Shippo functionality has been removed

/**
 * Check if we have sufficient address and package data to fetch estimates
 * @param {Object} formData - Form data from RequestScreen
 * @returns {boolean} Whether we can fetch estimates
 */
export const canFetchEstimates = (formData) => {
  return !!(
    formData.pickupAddress && 
    formData.destinationAddress && 
    formData.weight && 
    parseFloat(formData.weight) > 0
  );
};

// Placeholder function for compatibility
export const getShippingEstimates = async (shipmentData) => {
  // Shipping estimates are no longer available
  console.log('Shipping estimates have been removed from this app');
  return [];
}; 