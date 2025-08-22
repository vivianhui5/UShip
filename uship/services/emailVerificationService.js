const BASE_URL = 'https://us-central1-uship-4a210.cloudfunctions.net';

export const emailVerificationService = {
  /**
   * Send verification code to email
   * @param {string} email - User's email address
   * @returns {Promise<Object>} - Response from the API
   */
  sendVerificationCode: async (email) => {
    try {
      const response = await fetch(`${BASE_URL}/sendVerificationCode`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to send verification code');
      }
      
      return data;
    } catch (error) {
      console.error('Error sending verification code:', error);
      throw error;
    }
  },

  /**
   * Verify the code entered by user
   * @param {string} email - User's email address
   * @param {string} code - 6-digit verification code
   * @returns {Promise<Object>} - Response from the API
   */
  verifyEmailCode: async (email, code) => {
    try {
      const response = await fetch(`${BASE_URL}/verifyEmailCode`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, code }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to verify code');
      }
      
      return data;
    } catch (error) {
      console.error('Error verifying email code:', error);
      throw error;
    }
  }
};
