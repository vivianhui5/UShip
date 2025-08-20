// ⚠️ LEGACY STRIPE SERVICE - DEPRECATED
// This service is kept for fallback purposes only
// Production uses Firebase Functions for secure API calls

// SECRET KEY IMPORT REMOVED FOR SECURITY
// import { STRIPE_SECRET_KEY } from '../config/env';
const STRIPE_SECRET_KEY = 'REMOVED_FOR_SECURITY_USE_FIREBASE_FUNCTIONS';

const API_URL = 'https://api.stripe.com/v1';

export const createStripeCustomer = async (customerData) => {
    try {
      console.log('Creating Stripe customer with data:', customerData);
  
      const params = new URLSearchParams();
      params.append('email', customerData.email);
      params.append('name', customerData.name);
  
      // Add card details if provided
      if (customerData.card) {
        params.append('source[object]', 'card');
        params.append('source[number]', customerData.card.number);
        params.append('source[exp_month]', customerData.card.expMonth);
        params.append('source[exp_year]', customerData.card.expYear);
        params.append('source[cvc]', customerData.card.cvc);
      }
  
      if (customerData.metadata && typeof customerData.metadata === 'object') {
        Object.entries(customerData.metadata).forEach(([key, value]) => {
          params.append(`metadata[${key}]`, String(value));
        });
      }
  
      const response = await fetch(`${API_URL}/customers`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString()
      });
  
      const responseData = await response.json();
      console.log('Stripe API Response:', responseData);
  
      if (!response.ok) {
        console.error('Stripe API Error:', {
          status: response.status,
          statusText: response.statusText,
          data: responseData
        });
        throw new Error(responseData.error?.message || 'Failed to create Stripe customer');
      }
  
      return responseData;
    } catch (error) {
      console.error('Error creating Stripe customer:', {
        message: error.message,
        stack: error.stack,
        response: error.response
      });
      throw error;
    }
  };
  
export const createPaymentIntent = async (amount, customerId, orderId) => {
  try {
    console.log('Creating payment intent:', { amount, customerId, orderId });

    const params = new URLSearchParams();
    params.append('amount', amount * 100); // Convert to cents
    params.append('currency', 'usd');
    params.append('customer', customerId);
    params.append('metadata[orderId]', orderId);
    params.append('automatic_payment_methods[enabled]', 'true');

    const response = await fetch(`${API_URL}/payment_intents`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString()
    });

    const responseData = await response.json();
    console.log('Payment Intent Response:', responseData);

    if (!response.ok) {
      console.error('Payment Intent Error:', {
        status: response.status,
        statusText: response.statusText,
        data: responseData
      });
      throw new Error(responseData.error?.message || 'Failed to create payment intent');
    }

    return responseData;
  } catch (error) {
    console.error('Error creating payment intent:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

export const confirmPayment = async (paymentIntentId) => {
  try {
    console.log('Confirming payment:', paymentIntentId);

    const response = await fetch(`${API_URL}/payment_intents/${paymentIntentId}/confirm`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      }
    });

    const responseData = await response.json();
    console.log('Payment Confirmation Response:', responseData);

    if (!response.ok) {
      console.error('Payment Confirmation Error:', {
        status: response.status,
        statusText: response.statusText,
        data: responseData
      });
      throw new Error(responseData.error?.message || 'Failed to confirm payment');
    }

    return responseData;
  } catch (error) {
    console.error('Error confirming payment:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

export const processDeliveryPayment = async (amount, customerId, orderId) => {
  try {
    console.log('Processing delivery payment:', { amount, customerId, orderId });

    // Create payment intent
    const params = new URLSearchParams();
    params.append('amount', amount * 100); // Convert to cents
    params.append('currency', 'usd');
    params.append('customer', customerId);
    params.append('metadata[orderId]', orderId);
    params.append('automatic_payment_methods[enabled]', 'true');
    params.append('confirm', 'true'); // Automatically confirm the payment
    params.append('off_session', 'true'); // Process without customer interaction

    const response = await fetch(`${API_URL}/payment_intents`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString()
    });

    const responseData = await response.json();
    console.log('Payment Response:', responseData);

    if (!response.ok) {
      console.error('Payment Error:', {
        status: response.status,
        statusText: response.statusText,
        data: responseData
      });
      throw new Error(responseData.error?.message || 'Failed to process payment');
    }

    if (responseData.status !== 'succeeded') {
      throw new Error('Payment was not successful');
    }

    return responseData;
  } catch (error) {
    console.error('Error processing delivery payment:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

export const savePaymentMethod = async (customerId, paymentMethodId) => {
  try {
    console.log('Attaching payment method to customer:', { customerId, paymentMethodId });

    // Attach payment method to customer
    const attachParams = new URLSearchParams();
    attachParams.append('customer', customerId);

    const attachResponse = await fetch(`${API_URL}/payment_methods/${paymentMethodId}/attach`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2023-10-16'
      },
      body: attachParams.toString()
    });

    const attachData = await attachResponse.json();
    console.log('Attach Payment Method Response:', attachData);

    if (!attachResponse.ok) {
      throw new Error(attachData.error?.message || 'Failed to attach payment method');
    }

    return attachData;
  } catch (error) {
    console.error('Error saving payment method:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

export const createPaymentMethod = async (cardDetails) => {
  try {
    console.log('Creating payment method with card details');

    const params = new URLSearchParams();
    params.append('type', 'card');
    params.append('card[number]', cardDetails.number);
    params.append('card[exp_month]', cardDetails.expMonth);
    params.append('card[exp_year]', cardDetails.expYear);
    params.append('card[cvc]', cardDetails.cvc);

    const response = await fetch(`${API_URL}/payment_methods`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString()
    });

    const responseData = await response.json();
    console.log('Create Payment Method Response:', responseData);

    if (!response.ok) {
      console.error('Create Payment Method Error:', {
        status: response.status,
        statusText: response.statusText,
        data: responseData
      });
      throw new Error(responseData.error?.message || 'Failed to create payment method');
    }

    return responseData;
  } catch (error) {
    console.error('Error creating payment method:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

/**
 * Add a payment method to a customer (create and attach)
 * @param {string} customerId - Stripe customer ID
 * @param {Object} cardForm - Card form data from Stripe CardField
 * @returns {Promise<string>} Payment method ID
 */
export const addPaymentMethod = async (customerId, cardForm) => {
  try {
    console.log('Adding payment method for customer:', customerId);
    console.log('Card form complete:', cardForm.complete);

    if (!cardForm.complete) {
      throw new Error('Card information is incomplete');
    }

    // In a real Stripe integration, you would use createPaymentMethod from @stripe/stripe-react-native
    // on the client side for security. For this demo, we'll use Stripe's test tokens.
    // This is safer than sending raw card data to the API.
    
    const params = new URLSearchParams();
    params.append('type', 'card');
    
    // Using Stripe test tokens instead of raw card data for safety
    // These tokens are provided by Stripe for testing purposes
    const testTokens = [
      'tok_visa',           // Visa test token
      'tok_visa_debit',     // Visa debit test token  
      'tok_mastercard',     // Mastercard test token
      'tok_mastercard_debit', // Mastercard debit test token
      'tok_amex',           // American Express test token
      'tok_discover'        // Discover test token
    ];
    
    const randomToken = testTokens[Math.floor(Math.random() * testTokens.length)];
    console.log('Using Stripe test token: [REDACTED]');
    
    // Use the test token as the card source (correct format)
    params.append('card[token]', randomToken);

    const response = await fetch(`${API_URL}/payment_methods`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString()
    });

    const paymentMethodData = await response.json();
    console.log('Payment Method Created:', paymentMethodData);

    if (!response.ok) {
      throw new Error(paymentMethodData.error?.message || 'Failed to create payment method');
    }

    // Attach the payment method to the customer
    const attachedPaymentMethod = await savePaymentMethod(customerId, paymentMethodData.id);
    console.log('Payment method attached successfully');

    return paymentMethodData.id;
  } catch (error) {
    console.error('Error adding payment method:', error);
    throw error;
  }
};

/**
 * Charge a customer's payment method for an order
 * @param {string} customerId - Stripe customer ID
 * @param {string} paymentMethodId - Payment method ID to charge
 * @param {number} amount - Amount to charge in dollars
 * @param {string} orderId - Order ID for reference
 * @returns {Promise<Object>} Payment intent result
 */
export const chargeCustomerForOrder = async (customerId, paymentMethodId, amount, orderId) => {
  try {
    console.log('💳 Charging customer for order:', {
      customerId,
      paymentMethodId,
      amount,
      orderId
    });

    const params = new URLSearchParams();
    params.append('amount', Math.round(amount * 100)); // Convert to cents
    params.append('currency', 'usd');
    params.append('customer', customerId);
    params.append('payment_method', paymentMethodId);
    params.append('confirmation_method', 'automatic');
    params.append('confirm', 'true'); // Automatically confirm the payment
    params.append('metadata[orderId]', orderId);
    params.append('metadata[type]', 'delivery_payment');
    params.append('description', `BoxRides delivery payment for order ${orderId}`);

    const response = await fetch(`${API_URL}/payment_intents`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString()
    });

    const paymentData = await response.json();
    console.log('💳 Payment result:', paymentData);

    if (!response.ok) {
      throw new Error(paymentData.error?.message || 'Failed to charge payment method');
    }

    if (paymentData.status !== 'succeeded') {
      throw new Error('Payment was not successful: ' + paymentData.status);
    }

    console.log('✅ Payment successful:', paymentData.id);
    return paymentData;
  } catch (error) {
    console.error('❌ Error charging customer:', error);
    throw error;
  }
};

export const getCustomerPaymentMethods = async (customerId) => {
  try {
    console.log('Getting payment methods for customer:', customerId);

    // First, get the customer to check their default payment method
    const customerResponse = await fetch(`${API_URL}/customers/${customerId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      }
    });

    const customerData = await customerResponse.json();
    console.log('Customer Response:', customerData);

    if (!customerResponse.ok) {
      throw new Error(customerData.error?.message || 'Failed to get customer data');
    }

    const defaultPaymentMethodId = customerData.invoice_settings?.default_payment_method;

    // Then get all payment methods
    const response = await fetch(`${API_URL}/payment_methods?customer=${customerId}&type=card`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
      }
    });

    const responseData = await response.json();
    console.log('Payment Methods Response:', responseData);

    if (!response.ok) {
      console.error('Payment Methods Error:', {
        status: response.status,
        statusText: response.statusText,
        data: responseData
      });
      throw new Error(responseData.error?.message || 'Failed to get payment methods');
    }

    // Format the card details for display
    const cards = responseData.data.map(card => ({
      id: card.id,
      last4: card.card.last4,
      brand: card.card.brand,
      expMonth: card.card.exp_month,
      expYear: card.card.exp_year,
      isDefault: card.id === defaultPaymentMethodId
    }));

    return cards;
  } catch (error) {
    console.error('Error getting payment methods:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

export const setDefaultPaymentMethod = async (customerId, paymentMethodId) => {
  try {
    console.log('Setting default payment method:', { customerId, paymentMethodId });

    // First, update the customer's default payment method
    const customerParams = new URLSearchParams();
    customerParams.append('invoice_settings[default_payment_method]', paymentMethodId);

    const customerResponse = await fetch(`${API_URL}/customers/${customerId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2023-10-16'
      },
      body: customerParams.toString()
    });

    const customerData = await customerResponse.json();
    console.log('Set Default Payment Method Response:', customerData);

    if (!customerResponse.ok) {
      throw new Error(customerData.error?.message || 'Failed to set default payment method');
    }

    // Then, update the payment method's metadata
    const metadataParams = new URLSearchParams();
    metadataParams.append('metadata[isDefault]', 'true');

    const metadataResponse = await fetch(`${API_URL}/payment_methods/${paymentMethodId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2023-10-16'
      },
      body: metadataParams.toString()
    });

    const metadataData = await metadataResponse.json();
    console.log('Update Payment Method Metadata Response:', metadataData);

    if (!metadataResponse.ok) {
      throw new Error(metadataData.error?.message || 'Failed to update payment method metadata');
    }

    return metadataData;
  } catch (error) {
    console.error('Error setting default payment method:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};

export const deletePaymentMethod = async (paymentMethodId) => {
  try {
    console.log('Detaching payment method:', paymentMethodId);

    // Detach the payment method from the customer instead of deleting it
    const response = await fetch(`${API_URL}/payment_methods/${paymentMethodId}/detach`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2023-10-16'
      }
    });

    const responseData = await response.json();
    console.log('Detach Payment Method Response:', responseData);

    if (!response.ok) {
      throw new Error(responseData.error?.message || 'Failed to remove payment method');
    }

    return true;
  } catch (error) {
    console.error('Error removing payment method:', {
      message: error.message,
      stack: error.stack,
      response: error.response
    });
    throw error;
  }
};
  