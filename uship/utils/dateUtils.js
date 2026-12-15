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
