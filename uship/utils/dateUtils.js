/**
 * Format time for display
 * @param {Date|Object} date - Date object or Firebase timestamp
 * @returns {string} Formatted time string
 */
export const formatTime = (date) => {
  if (!date) return '';
  
  try {
    let d;
    
    // Handle Firebase Timestamp objects
    if (date && typeof date === 'object' && date.toDate && typeof date.toDate === 'function') {
      d = date.toDate();
    } 
    // Handle Firebase Timestamp with seconds property (including underscore variants)
    else if (date && typeof date === 'object' && (date.seconds || date._seconds)) {
      const seconds = date.seconds || date._seconds;
      const nanoseconds = date.nanoseconds || date._nanoseconds || 0;
      d = new Date(seconds * 1000 + nanoseconds / 1000000);
    }
    // Handle regular Date objects or date strings/numbers
    else {
      d = new Date(date);
    }
    
    // Check if the resulting date is valid
    if (isNaN(d.getTime())) {
      console.warn('Invalid time encountered:', date);
      return '';
    }
    
    return d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  } catch (error) {
    console.error('Error formatting time:', error, 'Original date:', date);
    return '';
  }
};

/**
 * Format date for display - shows time if today, date if not today
 * @param {Date|Object} date - Date object or Firebase timestamp
 * @returns {string} Formatted date string
 */
export const formatDate = (date) => {
  if (!date) return 'No date';
  
  try {
    let d;
    
    // Handle Firebase Timestamp objects
    if (date && typeof date === 'object' && date.toDate && typeof date.toDate === 'function') {
      d = date.toDate();
    } 
    // Handle Firebase Timestamp with seconds property (including underscore variants)
    else if (date && typeof date === 'object' && (date.seconds || date._seconds)) {
      const seconds = date.seconds || date._seconds;
      const nanoseconds = date.nanoseconds || date._nanoseconds || 0;
      d = new Date(seconds * 1000 + nanoseconds / 1000000);
    }
    // Handle regular Date objects or date strings/numbers
    else {
      d = new Date(date);
    }
    
    // Check if the resulting date is valid
    if (isNaN(d.getTime())) {
      console.warn('Invalid date encountered:', date);
      return 'Invalid date';
    }
    
    const now = new Date();
    const today = now.toDateString();
    const messageDate = d.toDateString();
    
    if (messageDate === today) {
      return formatTime(d);
    } else {
      return d.toLocaleDateString();
    }
  } catch (error) {
    console.error('Error formatting date:', error, 'Original date:', date);
    return 'Invalid date';
  }
};

/**
 * Format deadline for display
 * @param {string|Date|Object} deadline - Deadline string, Date object, or Firebase timestamp
 * @returns {string} Formatted deadline string
 */
export const formatDeadline = (deadline) => {
  if (!deadline) return '';
  
  try {
    let d;
    
    // Handle Firebase Timestamp objects
    if (deadline && typeof deadline === 'object' && deadline.toDate && typeof deadline.toDate === 'function') {
      d = deadline.toDate();
    } 
    // Handle Firebase Timestamp with seconds property
    else if (deadline && typeof deadline === 'object' && deadline.seconds) {
      d = new Date(deadline.seconds * 1000 + (deadline.nanoseconds || 0) / 1000000);
    }
    // Handle regular Date objects or date strings/numbers
    else {
      d = new Date(deadline);
    }
    
    // Check if the resulting date is valid
    if (isNaN(d.getTime())) {
      console.warn('Invalid deadline encountered:', deadline);
      return 'Invalid deadline';
    }
    
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
  } catch (error) {
    console.error('Error formatting deadline:', error, 'Original deadline:', deadline);
    return 'Invalid deadline';
  }
};

/**
 * Check if a date is in the future
 * @param {Date|string} date - Date to check
 * @returns {boolean} True if date is in the future
 */
export const isFutureDate = (date) => {
  const checkDate = new Date(date);
  const now = new Date();
  return checkDate > now;
};

/**
 * Get relative time string (e.g., "2 hours ago", "in 3 days")
 * @param {Date|Object} date - Date object or Firebase timestamp
 * @returns {string} Relative time string
 */
export const getRelativeTime = (date) => {
  if (!date) return '';
  
  try {
    let d;
    
    // Handle Firebase Timestamp objects
    if (date && typeof date === 'object' && date.toDate && typeof date.toDate === 'function') {
      d = date.toDate();
    } 
    // Handle Firebase Timestamp with seconds property
    else if (date && typeof date === 'object' && date.seconds) {
      d = new Date(date.seconds * 1000 + (date.nanoseconds || 0) / 1000000);
    }
    // Handle regular Date objects or date strings/numbers
    else {
      d = new Date(date);
    }
    
    // Check if the resulting date is valid
    if (isNaN(d.getTime())) {
      console.warn('Invalid date for relative time:', date);
      return '';
    }
    
    const now = new Date();
    const diffInMs = now - d;
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60));
    const diffInHours = Math.floor(diffInMinutes / 60);
    const diffInDays = Math.floor(diffInHours / 24);

    if (diffInMinutes < 1) {
      return 'Just now';
    } else if (diffInMinutes < 60) {
      return `${diffInMinutes}m ago`;
    } else if (diffInHours < 24) {
      return `${diffInHours}h ago`;
    } else if (diffInDays < 7) {
      return `${diffInDays}d ago`;
    } else {
      return d.toLocaleDateString();
    }
  } catch (error) {
    console.error('Error calculating relative time:', error, 'Original date:', date);
    return '';
  }
}; 