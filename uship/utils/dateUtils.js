/**
 * Format time for display
 * @param {Date|Object} date - Date object or Firebase timestamp
 * @returns {string} Formatted time string
 */
export const formatTime = (date) => {
  if (!date) return '';
  const d = date.toDate ? date.toDate() : new Date(date);
  return d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
};

/**
 * Format date for display - shows time if today, date if not today
 * @param {Date|Object} date - Date object or Firebase timestamp
 * @returns {string} Formatted date string
 */
export const formatDate = (date) => {
  if (!date) return '';
  const d = date.toDate ? date.toDate() : new Date(date);
  const now = new Date();
  const today = now.toDateString();
  const messageDate = d.toDateString();
  
  if (messageDate === today) {
    return formatTime(date);
  } else {
    return d.toLocaleDateString();
  }
};

/**
 * Format deadline for display
 * @param {string|Date} deadline - Deadline string or Date object
 * @returns {string} Formatted deadline string
 */
export const formatDeadline = (deadline) => {
  if (!deadline) return '';
  const date = new Date(deadline);
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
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
  const d = date.toDate ? date.toDate() : new Date(date);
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
}; 