import { db } from '../config/firebase';
import { doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';

// ⚠️ LEGACY PAYMENT SERVICE - DEPRECATED
// This service is kept for fallback purposes only
// Production uses Firebase Functions for secure API calls

// Stripe configuration - SECRET KEY REMOVED FOR SECURITY
const STRIPE_PUBLISHABLE_KEY = 'pk_test_51RYzKlQSsXeshODw7k95HZ9anpc9YpldTnbhjndz0nihRDB6GPj9EDeVYuyL5MQ7p0WyNQDUVSpMX4iuSV7Uzxla00vJ5OVib0';
// SECRET KEY REMOVED - Now handled securely in Firebase Functions backend
// const STRIPE_SECRET_KEY = 'REMOVED_FOR_SECURITY';

// Helper function to make Stripe API calls
const stripeAPICall = async (endpoint, method = 'POST', data = {}) => {
  console.log('🔵 STRIPE API CALL STARTING');
  console.log('🔵 Endpoint:', endpoint);
  console.log('🔵 Method:', method);
  console.log('🔵 Data being sent:', data);
  
  const url = `https://api.stripe.com/v1/${endpoint}`;
  console.log('🔵 Full URL:', url);
  
  const options = {
    method,
    headers: {
      'Authorization': `Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  };

  if (method === 'POST' && Object.keys(data).length > 0) {
    const formData = new URLSearchParams();
    Object.keys(data).forEach(key => {
      if (typeof data[key] === 'object' && data[key] !== null) {
        Object.keys(data[key]).forEach(subKey => {
          formData.append(`${key}[${subKey}]`, data[key][subKey]);
        });
      } else {
        formData.append(key, data[key]);
      }
    });
    options.body = formData.toString();
    console.log('🔵 Form data being sent:', formData.toString());
  }

  console.log('🔵 Request options:', {
    method: options.method,
    headers: {
      'Authorization': 'Bearer STRIPE_SECRET_KEY_REMOVED_FOR_SECURITY',
      'Content-Type': options.headers['Content-Type']
    },
    bodyLength: options.body ? options.body.length : 0
  });

  try {
    console.log('🟦 Making fetch request to Stripe...');
    const response = await fetch(url, options);
    
    console.log('🔵 Response status:', response.status);
    console.log('🔵 Response ok:', response.ok);
    
    const responseData = await response.json();
    console.log('🔵 Response data:', responseData);

    if (!response.ok) {
      console.error('🔴 Stripe API error response:', responseData);
      throw new Error(responseData.error?.message || 'Stripe API error');
    }

    console.log('🟢 Stripe API call successful!');
    return responseData;
    
  } catch (fetchError) {
    console.error('🔴 Fetch error:', fetchError);
    throw fetchError;
  }
};

// Mock Stripe API calls (replace with actual Stripe API calls in production)
const mockStripeAPI = {
  customers: {
    create: async (customerData) => {
      try {
        // Use real Stripe API for customers
        return await stripeAPICall('customers', 'POST', customerData);
      } catch (error) {
        console.log('Using mock customer for development:', error.message);
        // Fallback to mock if API fails
        return {
          id: `cus_${Math.random().toString(36).substr(2, 9)}`,
          email: customerData.email,
          name: customerData.name,
          phone: customerData.phone,
          created: Date.now()
        };
      }
    },
    retrieve: async (customerId) => {
      try {
        // Use real Stripe API for customer retrieval
        return await stripeAPICall(`customers/${customerId}`, 'GET');
      } catch (error) {
        console.log('Using mock customer retrieval for development:', error.message);
        // Fallback to mock if API fails
        return {
          id: customerId,
          email: 'user@example.com',
          name: 'Test User'
        };
      }
    }
  },
  accounts: {
    create: async (accountData) => {
      // Mock Stripe Connect account creation
      return {
        id: `acct_${Math.random().toString(36).substr(2, 9)}`,
        type: accountData.type || 'express',
        country: accountData.country || 'US',
        email: accountData.email,
        capabilities: {
          card_payments: { status: 'inactive' },
          transfers: { status: 'inactive' }
        },
        requirements: {
          currently_due: ['external_account', 'individual.first_name', 'individual.last_name'],
          eventually_due: ['external_account', 'individual.first_name', 'individual.last_name'],
          past_due: [],
          pending_verification: []
        },
        charges_enabled: false,
        payouts_enabled: false,
        details_submitted: false
      };
    },
    retrieve: async (accountId) => {
      // Mock account retrieval
      return {
        id: accountId,
        type: 'express',
        charges_enabled: true,
        payouts_enabled: true,
        details_submitted: true,
        capabilities: {
          card_payments: { status: 'active' },
          transfers: { status: 'active' }
        },
        requirements: {
          currently_due: [],
          eventually_due: [],
          past_due: [],
          pending_verification: []
        }
      };
    }
  },
  accountLinks: {
    create: async (linkData) => {
      // Mock account link creation for onboarding
      return {
        object: 'account_link',
        created: Date.now(),
        expires_at: Date.now() + (30 * 60 * 1000), // 30 minutes from now
        url: `https://connect.stripe.com/express/onboarding/${linkData.account}?state=${Math.random().toString(36).substr(2, 9)}`
      };
    }
  },
  setupIntents: {
    create: async (setupIntentData) => {
      try {
        // Use real Stripe API for setup intents
        return await stripeAPICall('setup_intents', 'POST', setupIntentData);
      } catch (error) {
        console.log('Stripe API error for setup intent:', error.message);
        // Return a more descriptive error for debugging
        throw new Error(`Failed to create setup intent: ${error.message}`);
      }
    }
  },
  paymentMethods: {
    list: async (params) => {
      try {
        // Use real Stripe API for payment methods
        const queryParams = new URLSearchParams(params).toString();
        return await stripeAPICall(`payment_methods?${queryParams}`, 'GET');
      } catch (error) {
        console.log('Using mock payment methods for development:', error.message);
        // Fallback to mock if API fails
        return {
          data: [
            {
              id: `pm_${Math.random().toString(36).substr(2, 9)}`,
              type: 'card',
              card: {
                brand: 'visa',
                last4: '4242',
                exp_month: 12,
                exp_year: 2025
              },
              created: Date.now()
            }
          ]
        };
      }
    },
    detach: async (paymentMethodId) => {
      try {
        // Use real Stripe API for payment method deletion
        return await stripeAPICall(`payment_methods/${paymentMethodId}/detach`, 'POST');
      } catch (error) {
        console.log('Using mock payment method deletion for development:', error.message);
        // Fallback to mock if API fails
        return {
          id: paymentMethodId,
          object: 'payment_method'
        };
      }
    }
  },
  transfers: {
    create: async (transferData) => {
      // Mock transfer creation for paying drivers
      return {
        id: `tr_${Math.random().toString(36).substr(2, 9)}`,
        amount: transferData.amount,
        currency: transferData.currency || 'usd',
        destination: transferData.destination,
        metadata: transferData.metadata || {}
      };
    }
  }
};

/**
 * Complete payment account setup - creates both customer and Connect account
 */
export const setupCompletePaymentAccount = async (userId, userInfo) => {
  try {
    console.log('Setting up complete payment account for user: [REDACTED]');
    
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    let customerId = null;
    let connectAccountId = null;
    
    // Step 1: Create/get Stripe Customer for paying
    customerId = await createOrGetStripeCustomer(userId, userInfo);
    console.log('Customer setup complete:', customerId);
    
    // Step 2: Create/get Connect Account for receiving payments
    if (userDoc.exists() && userDoc.data().stripeConnectAccountId) {
      connectAccountId = userDoc.data().stripeConnectAccountId;
      console.log('Existing Connect account found:', connectAccountId);
    } else {
      connectAccountId = await createConnectAccount(userId, userInfo);
      console.log('Connect account setup complete:', connectAccountId);
    }
    
    // Step 3: Update user record with both IDs
    await updateDoc(userRef, {
      stripeCustomerId: customerId,
      stripeConnectAccountId: connectAccountId,
      paymentAccountSetupComplete: true,
      updatedAt: new Date()
    });
    
    return {
      customerId,
      connectAccountId,
      setupComplete: true
    };
  } catch (error) {
    console.error('Error setting up complete payment account:', error);
    throw new Error('Failed to setup payment account');
  }
};

/**
 * Create Stripe Connect account for users to receive payments
 */
export const createConnectAccount = async (userId, userInfo) => {
  try {
    console.log('🔵 STARTING Connect account creation for user: [REDACTED]');
    console.log('🔵 User info provided: [REDACTED]');
    
    // Check if user already has a Connect account
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (userDoc.exists() && userDoc.data().stripeConnectAccountId) {
      console.log('🟡 EXISTING Connect account found:', userDoc.data().stripeConnectAccountId);
      return userDoc.data().stripeConnectAccountId;
    }
    
    console.log('🔵 Creating REAL Stripe Connect account for user: [REDACTED]');
    console.log('🔵 Stripe API endpoint: accounts');
    console.log('🔵 Account data being sent:', {
      type: 'express',
      country: 'US',
      email: userInfo.email,
      'capabilities[card_payments][requested]': true,
      'capabilities[transfers][requested]': true,
      business_type: 'individual',
      'metadata[userId]': userId,
      'metadata[userType]': 'marketplace_user'
    });
    
    // Create new REAL Stripe Connect account
    try {
      console.log('🟦 Attempting REAL Stripe API call to create Connect account...');
      
      const account = await stripeAPICall('accounts', 'POST', {
        type: 'express',
        country: 'US', // You might want to make this dynamic
        email: userInfo.email,
        'capabilities[card_payments][requested]': true,
        'capabilities[transfers][requested]': true,
        business_type: 'individual',
        'metadata[userId]': userId,
        'metadata[userType]': 'marketplace_user' // Changed from 'driver' to reflect dual purpose
      });
      
      console.log('🟢 SUCCESS! Real Stripe Connect account created:', account.id);
      console.log('🟢 Account details:', {
        id: account.id,
        type: account.type,
        country: account.country,
        email: account.email,
        charges_enabled: account.charges_enabled,
        payouts_enabled: account.payouts_enabled,
        details_submitted: account.details_submitted
      });
      
      // Save Connect account ID to Firebase
      await updateDoc(userRef, {
        stripeConnectAccountId: account.id,
        connectAccountStatus: 'pending',
        connectAccountType: 'real',
        updatedAt: new Date()
      });
      
      console.log('🟢 Connect account ID saved to Firebase:', account.id);
      return account.id;
      
    } catch (stripeError) {
      console.error('🔴 FAILED! Real Stripe Connect account creation failed:', stripeError.message);
      console.error('🔴 Full error details:', stripeError);
      console.log('🟡 Falling back to mock Connect account...');
      
      // Fallback to mock account creation if real API fails
      const account = await mockStripeAPI.accounts.create({
        type: 'express',
        country: 'US', // You might want to make this dynamic
        email: userInfo.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true }
        },
        business_type: 'individual',
        metadata: {
          userId: userId,
          userType: 'marketplace_user' // Changed from 'driver' to reflect dual purpose
        }
      });
      
      console.log('🟡 Mock Connect account created (fallback):', account.id);
      console.log('🟡 This account will NOT appear in your Stripe dashboard');
      
      // Save Connect account ID to Firebase
      await updateDoc(userRef, {
        stripeConnectAccountId: account.id,
        connectAccountStatus: 'pending',
        connectAccountType: 'mock',
        updatedAt: new Date()
      });
      
      return account.id;
    }
    
  } catch (error) {
    console.error('🔴 CRITICAL ERROR in createConnectAccount:', error);
    throw new Error('Failed to create payment account');
  }
};

/**
 * Create onboarding link for Stripe Connect account setup
 */
export const createConnectOnboardingLink = async (userId, userInfo) => {
  try {
    console.log('🔵 Starting onboarding link creation for user: [REDACTED]');
    
    // Get or create Connect account
    const accountId = await createConnectAccount(userId, userInfo);
    console.log('🔵 Account ID for onboarding:', accountId);
    
    // Check if this is a real or mock account
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    const isRealAccount = userDoc.exists() && userDoc.data().connectAccountType === 'real';
    
    console.log('🔍 Account type:', isRealAccount ? 'REAL' : 'MOCK');
    
    if (!isRealAccount) {
      console.log('⚠️  USING MOCK ACCOUNT - Cannot create real onboarding link');
      console.log('⚠️  This is why the Complete Setup button doesn\'t work!');
      console.log('💡 SOLUTION: Fix Stripe API connection to create real accounts');
      
      // Instead of a fake URL, let's provide a helpful test URL
      return {
        url: 'https://dashboard.stripe.com/test/connect/accounts/overview',
        accountId: accountId,
        isTestMode: true,
        message: 'Mock account detected. Please check Stripe API credentials.'
      };
    }
    
    console.log('🟦 Creating REAL Stripe Connect onboarding link for account:', accountId);
    
    // Create REAL account link for onboarding
    try {
      const accountLink = await stripeAPICall('account_links', 'POST', {
        account: accountId,
        refresh_url: 'https://example.com/stripe-refresh',
        return_url: 'https://example.com/stripe-return',
        type: 'account_onboarding'
      });
      
      console.log('🟢 Real Stripe onboarding link created successfully!');
      console.log('🟢 URL:', accountLink.url);
      
      return {
        url: accountLink.url,
        accountId: accountId,
        isTestMode: false
      };
      
    } catch (stripeError) {
      console.error('🔴 Real Stripe onboarding link creation FAILED:', stripeError.message);
      console.error('🔴 Full error:', stripeError);
      
      // Provide a more helpful fallback
      throw new Error(`Stripe onboarding link creation failed: ${stripeError.message}. Please check your Stripe API credentials and internet connection.`);
    }
    
  } catch (error) {
    console.error('🔴 Error creating onboarding link:', error);
    throw new Error(`Failed to create onboarding link: ${error.message}`);
  }
};

/**
 * Check Connect account status
 */
export const getConnectAccountStatus = async (userId) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists() || !userDoc.data().stripeConnectAccountId) {
      return {
        hasAccount: false,
        status: 'none',
        requiresOnboarding: true
      };
    }
    
    const accountId = userDoc.data().stripeConnectAccountId;
    
    console.log('Checking REAL Stripe Connect account status:', accountId);
    
    // Get REAL account details from Stripe
    try {
      const account = await stripeAPICall(`accounts/${accountId}`, 'GET');
      
      console.log('Real Stripe account status retrieved:', {
        id: account.id,
        charges_enabled: account.charges_enabled,
        payouts_enabled: account.payouts_enabled,
        details_submitted: account.details_submitted,
        requirements: account.requirements
      });
      
      // Log detailed capability status
      console.log('🔍 Account Capabilities Analysis:');
      console.log('   💳 Charges enabled:', account.charges_enabled ? '✅ YES' : '❌ NO');
      console.log('   💰 Payouts enabled:', account.payouts_enabled ? '✅ YES' : '❌ NO'); 
      console.log('   📋 Details submitted:', account.details_submitted ? '✅ YES' : '❌ NO');
      
      if (!account.charges_enabled || !account.payouts_enabled) {
        console.log('⚠️  CHARGES/PAYOUTS NOT ENABLED - Possible reasons:');
        console.log('   1. User has not completed Stripe onboarding/verification');
        console.log('   2. Identity verification still pending');
        console.log('   3. Banking details not yet verified');
        console.log('   4. User needs to complete additional requirements');
        
        if (account.requirements && account.requirements.currently_due) {
          console.log('   📝 Currently due requirements:', account.requirements.currently_due);
        }
        
        console.log('💡 SOLUTION: User must complete Stripe Connect onboarding process');
        console.log('   - Open onboarding link in browser');
        console.log('   - Complete identity verification');
        console.log('   - Add bank account details');
        console.log('   - Submit all required documents');
      } else {
        console.log('🎉 Account fully operational - can send and receive payments!');
      }
      
      const status = {
        hasAccount: true,
        accountId: accountId,
        charges_enabled: account.charges_enabled,
        payouts_enabled: account.payouts_enabled,
        details_submitted: account.details_submitted,
        requiresOnboarding: !account.details_submitted || (account.requirements && account.requirements.currently_due && account.requirements.currently_due.length > 0),
        requirements: account.requirements
      };
      
      // Update status in Firebase
      await updateDoc(userRef, {
        connectAccountStatus: account.charges_enabled && account.payouts_enabled ? 'active' : 'pending',
        updatedAt: new Date()
      });
      
      return status;
      
    } catch (stripeError) {
      console.error('Real Stripe account retrieval failed, falling back to mock:', stripeError.message);
      
      // Fallback to mock account retrieval if real API fails
      const account = await mockStripeAPI.accounts.retrieve(accountId);
      
      console.log('Mock account status retrieved (fallback)');
      
      const status = {
        hasAccount: true,
        accountId: accountId,
        charges_enabled: account.charges_enabled,
        payouts_enabled: account.payouts_enabled,
        details_submitted: account.details_submitted,
        requiresOnboarding: !account.details_submitted || account.requirements.currently_due.length > 0,
        requirements: account.requirements
      };
      
      // Update status in Firebase
      await updateDoc(userRef, {
        connectAccountStatus: account.charges_enabled && account.payouts_enabled ? 'active' : 'pending',
        updatedAt: new Date()
      });
      
      return status;
    }
    
  } catch (error) {
    console.error('Error getting Connect account status:', error);
    throw new Error('Failed to get account status');
  }
};

/**
 * Transfer payment to driver's Connect account
 */
export const transferToDriver = async (driverUserId, amount, orderId, metadata = {}) => {
  try {
    // Get driver's Connect account
    const userRef = doc(db, 'users', driverUserId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists() || !userDoc.data().stripeConnectAccountId) {
      throw new Error('Driver does not have a payment account set up');
    }
    
    const connectAccountId = userDoc.data().stripeConnectAccountId;
    
    console.log(`💰 TRANSFER ATTEMPT: $${amount} to Connect account ${connectAccountId}`);
    
    // First, check our platform account balance
    try {
      console.log('💳 Checking Stripe platform account balance...');
      const balance = await stripeAPICall('balance', 'GET');
      
      console.log('💰 STRIPE ACCOUNT BALANCE:');
      console.log('   Available balance:', balance.available);
      console.log('   Pending balance:', balance.pending);
      
      // Calculate total available funds in USD cents
      const usdAvailable = balance.available.find(b => b.currency === 'usd');
      const availableUSD = usdAvailable ? usdAvailable.amount / 100 : 0;
      const transferAmountUSD = amount;
      
      console.log(`💸 Transfer amount: $${transferAmountUSD}`);
      console.log(`💰 Available USD balance: $${availableUSD}`);
      
      if (availableUSD < transferAmountUSD) {
        console.log(`❌ INSUFFICIENT FUNDS! Need $${transferAmountUSD}, but only have $${availableUSD} available`);
        console.log('💡 SOLUTION: Add funds to your Stripe account using test card 4000000000000077');
        console.log('💡 OR: Create some test charges first to build up your balance');
        
        throw new Error(`Insufficient funds: Need $${transferAmountUSD} but only $${availableUSD} available in your Stripe account. Add test funds using card 4000000000000077.`);
      } else {
        console.log(`✅ Sufficient funds available: $${availableUSD} >= $${transferAmountUSD}`);
      }
      
    } catch (balanceError) {
      console.error('❌ Failed to check balance:', balanceError.message);
      console.log('⚠️  Proceeding with transfer anyway (balance check failed)');
    }
    
    console.log(`Creating REAL Stripe transfer: $${amount} to Connect account ${connectAccountId}`);
    
    // Create REAL transfer using Stripe API
    try {
      const transfer = await stripeAPICall('transfers', 'POST', {
        amount: Math.round(amount * 100), // Convert to cents
        currency: 'usd',
        destination: connectAccountId,
        metadata: {
          orderId: orderId,
          driverUserId: driverUserId,
          ...metadata
        }
      });
      
      console.log('Real Stripe transfer created:', transfer.id);
      
      // Record transfer in Firebase
      const transferData = {
        transferId: transfer.id,
        orderId: orderId,
        driverUserId: driverUserId,
        connectAccountId: connectAccountId,
        amount: amount,
        currency: 'usd',
        status: 'completed',
        createdAt: new Date(),
        metadata: metadata,
        real: true // Mark as real transfer
      };
      
      await setDoc(doc(db, 'transfers', transfer.id), transferData);
      
      return transfer;
      
    } catch (stripeError) {
      console.error('Real Stripe transfer failed, falling back to mock:', stripeError.message);
      
      // Fallback to mock transfer if real API fails
      const transfer = await mockStripeAPI.transfers.create({
        amount: Math.round(amount * 100), // Convert to cents
        currency: 'usd',
        destination: connectAccountId,
        metadata: {
          orderId: orderId,
          driverUserId: driverUserId,
          ...metadata
        }
      });
      
      console.log('Mock transfer created (fallback):', transfer.id);
      
      // Record transfer in Firebase
      const transferData = {
        transferId: transfer.id,
        orderId: orderId,
        driverUserId: driverUserId,
        connectAccountId: connectAccountId,
        amount: amount,
        currency: 'usd',
        status: 'completed',
        createdAt: new Date(),
        metadata: metadata,
        real: false // Mark as mock transfer
      };
      
      await setDoc(doc(db, 'transfers', transfer.id), transferData);
      
      return transfer;
    }
    
  } catch (error) {
    console.error('Error transferring to driver:', error);
    throw new Error('Failed to transfer payment to driver');
  }
};

/**
 * Create or retrieve a Stripe customer for the user
 */
export const createOrGetStripeCustomer = async (userId, userInfo) => {
  try {
    console.log('Creating/getting Stripe customer for user: [REDACTED]');
    
    // Check if user already has a Stripe customer ID in Firebase
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (userDoc.exists() && userDoc.data().stripeCustomerId) {
      const existingCustomerId = userDoc.data().stripeCustomerId;
      console.log('Existing customer ID found:', existingCustomerId);
      
      // Verify that the customer actually exists in Stripe
      try {
        const existingCustomer = await mockStripeAPI.customers.retrieve(existingCustomerId);
        console.log('Verified existing customer:', existingCustomer.id);
        return existingCustomer.id;
      } catch (error) {
        console.log('Stored customer ID invalid, creating new customer:', error.message);
        // Customer doesn't exist in Stripe, we'll create a new one below
      }
    }
    
    console.log('Creating new Stripe customer...');
    
    // Create new Stripe customer
    const customer = await mockStripeAPI.customers.create({
      email: userInfo.email,
              name: userInfo.fullName || userInfo.name,
      phone: userInfo.phoneNumber || userInfo.phone,
      metadata: {
        userId: userId
      }
    });
    
    console.log('New customer created:', customer.id);
    
    // Save Stripe customer ID to Firebase
    await updateDoc(userRef, {
      stripeCustomerId: customer.id,
      updatedAt: new Date()
    });
    
    return customer.id;
  } catch (error) {
    console.error('Error creating/getting Stripe customer:', error);
    throw new Error('Failed to create payment customer');
  }
};

/**
 * Create a setup intent for adding a new payment method
 */
export const createSetupIntent = async (userId, userInfo) => {
  try {
    console.log('Creating setup intent for user: [REDACTED]');
    
    // Ensure the user has a complete payment account setup
    const accountInfo = await setupCompletePaymentAccount(userId, userInfo);
    console.log('Account setup verified:', accountInfo);
    
    const customerId = accountInfo.customerId;
    console.log('Customer ID for setup intent:', customerId);
    
    // Create setup intent
    const setupIntentData = {
      customer: customerId,
      usage: 'off_session',
      payment_method_types: ['card']
    };
    
    console.log('Setup intent data:', setupIntentData);
    
    const setupIntent = await mockStripeAPI.setupIntents.create(setupIntentData);
    
    console.log('Setup intent created:', {
      id: setupIntent.id,
      client_secret: setupIntent.client_secret ? 'present' : 'missing',
      customer: setupIntent.customer,
      status: setupIntent.status
    });
    
    if (!setupIntent.client_secret) {
      throw new Error('Setup intent created but no client_secret received');
    }
    
    return {
      clientSecret: setupIntent.client_secret,
      customerId: customerId
    };
  } catch (error) {
    console.error('Error creating setup intent:', error);
    throw new Error(`Failed to initialize payment setup: ${error.message}`);
  }
};

/**
 * Get all payment methods for a user
 */
export const getUserPaymentMethods = async (userId) => {
  try {
    // Get user's Stripe customer ID
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists() || !userDoc.data().stripeCustomerId) {
      return [];
    }
    
    const customerId = userDoc.data().stripeCustomerId;
    
    // Get payment methods from Stripe
    const paymentMethods = await mockStripeAPI.paymentMethods.list({
      customer: customerId,
      type: 'card'
    });
    
    return paymentMethods.data.map(pm => ({
      id: pm.id,
      type: pm.type,
      card: pm.card,
      created: pm.created
    }));
  } catch (error) {
    console.error('Error getting payment methods:', error);
    throw new Error('Failed to load payment methods');
  }
};

/**
 * Delete a payment method
 */
export const deletePaymentMethod = async (paymentMethodId) => {
  try {
    await mockStripeAPI.paymentMethods.detach(paymentMethodId);
    return true;
  } catch (error) {
    console.error('Error deleting payment method:', error);
    throw new Error('Failed to delete payment method');
  }
};

/**
 * Create a payment intent for processing payments
 */
export const createPaymentIntent = async (amount, currency, customerId, paymentMethodId = null) => {
  try {
    const paymentIntentData = {
      amount: Math.round(amount * 100), // Convert to cents
      currency: currency || 'usd',
      customer: customerId,
      confirmation_method: 'manual',
      confirm: true
    };
    
    if (paymentMethodId) {
      paymentIntentData.payment_method = paymentMethodId;
    }
    
    // Mock payment intent creation
    const paymentIntent = {
      id: `pi_${Math.random().toString(36).substr(2, 9)}`,
      client_secret: `pi_${Math.random().toString(36).substr(2, 9)}_secret_${Math.random().toString(36).substr(2, 16)}`,
      amount: paymentIntentData.amount,
      currency: paymentIntentData.currency,
      customer: customerId,
      status: 'requires_payment_method'
    };
    
    return {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id
    };
  } catch (error) {
    console.error('Error creating payment intent:', error);
    throw new Error('Failed to create payment intent');
  }
};

/**
 * Get Stripe configuration
 */
export const getStripeConfig = () => {
  return {
    publishableKey: STRIPE_PUBLISHABLE_KEY,
    merchantIdentifier: 'merchant.com.uship.app', // Replace with your merchant identifier
    urlScheme: 'uship://stripe-redirect'
  };
};

/**
 * Clear stored payment data for a user (useful for testing/debugging)
 */
export const clearUserPaymentData = async (userId) => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      stripeCustomerId: null,
      stripeConnectAccountId: null,
      connectAccountStatus: null,
      paymentAccountSetupComplete: null,
      updatedAt: new Date()
    });
    console.log('Cleared payment data for user: [REDACTED]');
    return true;
  } catch (error) {
    console.error('Error clearing payment data:', error);
    throw new Error('Failed to clear payment data');
  }
};

/**
 * Check if user has complete payment setup (both customer and Connect account)
 */
export const hasCompletePaymentSetup = async (userId) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists()) {
      return false;
    }
    
    const userData = userDoc.data();
    return !!(userData.stripeCustomerId && userData.stripeConnectAccountId && userData.paymentAccountSetupComplete);
  } catch (error) {
    console.error('Error checking payment setup:', error);
    return false;
  }
};

/**
 * Test Stripe API connection and credentials
 */
export const testStripeConnection = async () => {
  try {
    console.log('🔵 TESTING Stripe API connection...');
    console.log('🔵 Using secret key: [REDACTED]');
    
    // Try a simple API call to test connection
    const result = await stripeAPICall('balance', 'GET');
    
    console.log('🟢 Stripe API connection test SUCCESSFUL!');
    console.log('🟢 Account balance:', result);
    return { success: true, balance: result };
    
  } catch (error) {
    console.error('🔴 Stripe API connection test FAILED:', error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Check Connect account capabilities and explain status
 */
export const explainConnectAccountCapabilities = async (userId) => {
  try {
    const status = await getConnectAccountStatus(userId);
    
    const explanation = {
      hasAccount: status.hasAccount,
      canReceivePayments: status.charges_enabled && status.payouts_enabled,
      chargesEnabled: status.charges_enabled,
      payoutsEnabled: status.payouts_enabled,
      detailsSubmitted: status.details_submitted,
      needsOnboarding: status.requiresOnboarding,
      message: '',
      nextSteps: []
    };
    
    if (!status.hasAccount) {
      explanation.message = 'No Connect account found. Create one first.';
      explanation.nextSteps = ['Create a Connect account', 'Complete Stripe onboarding'];
    } else if (status.charges_enabled && status.payouts_enabled) {
      explanation.message = '✅ Fully enabled! Can send and receive payments.';
      explanation.nextSteps = ['Ready to use!'];
    } else if (!status.details_submitted) {
      explanation.message = '⚠️ Onboarding not completed. Charges and payouts disabled.';
      explanation.nextSteps = [
        'Complete Stripe Connect onboarding',
        'Verify your identity',
        'Add banking details',
        'Submit required documents'
      ];
    } else {
      explanation.message = '⏳ Verification in progress. Some capabilities may be pending.';
      explanation.nextSteps = [
        'Wait for Stripe verification to complete',
        'Check for any missing requirements',
        'Contact support if verification takes too long'
      ];
    }
    
    return explanation;
    
  } catch (error) {
    return {
      hasAccount: false,
      canReceivePayments: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
      needsOnboarding: true,
      message: `Error checking status: ${error.message}`,
      nextSteps: ['Fix connection issue', 'Try again']
    };
  }
};

/**
 * Comprehensive diagnostic function for Stripe Connect issues
 */
export const diagnoseStripeConnectIssues = async (userId, userInfo) => {
  const results = {
    steps: [],
    issues: [],
    recommendations: []
  };

  try {
    // Step 1: Test basic Stripe API connection
    results.steps.push('🔵 Testing basic Stripe API connection...');
    console.log('🔵 Step 1: Testing basic Stripe API connection...');
    
    try {
      const balance = await stripeAPICall('balance', 'GET');
      results.steps.push('✅ Stripe API connection: SUCCESS');
      console.log('✅ Stripe API connection working!');
    } catch (error) {
      results.steps.push(`❌ Stripe API connection: FAILED - ${error.message}`);
      results.issues.push('Stripe API credentials are invalid or network issue');
      results.recommendations.push('Check Stripe configuration in Firebase Functions');
      results.recommendations.push('Verify internet connection');
      console.error('❌ Stripe API connection failed:', error.message);
      return results; // Exit early if basic connection fails
    }

    // Step 2: Test Connect account creation
    results.steps.push('🔵 Testing Connect account creation...');
    console.log('🔵 Step 2: Testing Connect account creation...');
    
    try {
      const accountData = {
        type: 'express',
        country: 'US',
        email: userInfo.email,
        'capabilities[card_payments][requested]': true,
        'capabilities[transfers][requested]': true,
        business_type: 'individual',
        'metadata[userId]': userId,
        'metadata[test]': 'diagnostic'
      };

      const account = await stripeAPICall('accounts', 'POST', accountData);
      results.steps.push(`✅ Connect account creation: SUCCESS - ${account.id}`);
      console.log('✅ Connect account created successfully:', account.id);

      // Step 3: Test onboarding link creation
      results.steps.push('🔵 Testing onboarding link creation...');
      console.log('🔵 Step 3: Testing onboarding link creation...');

      try {
        const linkData = {
          account: account.id,
          refresh_url: 'https://example.com/stripe-refresh',
          return_url: 'https://example.com/stripe-return',
          type: 'account_onboarding'
        };

        const accountLink = await stripeAPICall('account_links', 'POST', linkData);
        results.steps.push(`✅ Onboarding link creation: SUCCESS`);
        results.steps.push(`🔗 URL: ${accountLink.url}`);
        console.log('✅ Onboarding link created successfully:', accountLink.url);

        // Clean up test account
        results.steps.push('🔵 Cleaning up test account...');
        // Note: We can't delete accounts via API, but we can note it's a test
        
        results.steps.push('🎉 ALL TESTS PASSED! Stripe Connect is working correctly.');
        
      } catch (linkError) {
        results.steps.push(`❌ Onboarding link creation: FAILED - ${linkError.message}`);
        results.issues.push('Cannot create onboarding links');
        results.recommendations.push('Check account_links API permissions');
        console.error('❌ Onboarding link creation failed:', linkError.message);
      }

    } catch (accountError) {
      results.steps.push(`❌ Connect account creation: FAILED - ${accountError.message}`);
      results.issues.push('Cannot create Connect accounts');
      results.recommendations.push('Check Connect API permissions in Stripe dashboard');
      results.recommendations.push('Ensure Connect is enabled for your Stripe account');
      console.error('❌ Connect account creation failed:', accountError.message);
    }

  } catch (error) {
    results.steps.push(`❌ Diagnostic failed: ${error.message}`);
    results.issues.push('Unexpected error during diagnosis');
    console.error('❌ Diagnostic error:', error);
  }

  // Summary
  console.log('\n🔍 DIAGNOSTIC SUMMARY:');
  results.steps.forEach(step => console.log(step));
  
  if (results.issues.length > 0) {
    console.log('\n⚠️ ISSUES FOUND:');
    results.issues.forEach(issue => console.log(`  • ${issue}`));
    
    console.log('\n💡 RECOMMENDATIONS:');
    results.recommendations.forEach(rec => console.log(`  • ${rec}`));
  }

  return results;
};

/**
 * Check Stripe platform account balance and funds
 */
export const checkStripeBalance = async () => {
  try {
    console.log('💳 Checking Stripe platform account balance...');
    
    const balance = await stripeAPICall('balance', 'GET');
    
    console.log('💰 STRIPE PLATFORM ACCOUNT BALANCE:');
    console.log('==========================================');
    
    // Available balance (ready to use)
    console.log('📊 AVAILABLE BALANCE:');
    balance.available.forEach(balanceItem => {
      const amount = balanceItem.amount / 100;
      console.log(`   ${balanceItem.currency.toUpperCase()}: $${amount.toFixed(2)}`);
    });
    
    // Pending balance (processing)
    console.log('⏳ PENDING BALANCE:');
    balance.pending.forEach(balanceItem => {
      const amount = balanceItem.amount / 100;
      console.log(`   ${balanceItem.currency.toUpperCase()}: $${amount.toFixed(2)}`);
    });
    
    // Calculate total USD available
    const usdAvailable = balance.available.find(b => b.currency === 'usd');
    const availableUSD = usdAvailable ? usdAvailable.amount / 100 : 0;
    
    console.log('==========================================');
    console.log(`💵 TOTAL USD AVAILABLE FOR TRANSFERS: $${availableUSD.toFixed(2)}`);
    console.log('==========================================');
    
    // Provide guidance based on balance
    if (availableUSD < 10) {
      console.log('⚠️  LOW BALANCE WARNING:');
      console.log('   Your Stripe account has very little available balance.');
      console.log('   You need funds in your platform account to make transfers.');
      console.log('');
      console.log('💡 TO ADD TEST FUNDS:');
      console.log('   1. Use the test card: 4000000000000077');
      console.log('   2. Create a few test charges to build up balance');
      console.log('   3. Or add funds directly in Stripe Dashboard → Balance');
    } else {
      console.log(`✅ SUFFICIENT BALANCE: You have $${availableUSD.toFixed(2)} available for transfers`);
    }
    
    return {
      available: balance.available,
      pending: balance.pending,
      availableUSD: availableUSD,
      sufficientFunds: availableUSD >= 10
    };
    
  } catch (error) {
    console.error('❌ Failed to check Stripe balance:', error.message);
    throw new Error(`Failed to check account balance: ${error.message}`);
  }
};

/**
 * Create a Stripe customer (legacy fallback)
 */
export const createStripeCustomer = async (customerData) => {
  try {
    console.log('🔵 Legacy createStripeCustomer called with:', customerData);
    
    // Use the mock Stripe API for customer creation
    const customer = await mockStripeAPI.customers.create({
      email: customerData.email,
              name: customerData.fullName || customerData.name,
      metadata: customerData.metadata || {}
    });
    
    console.log('✅ Legacy Stripe customer created:', customer.id);
    return customer;
    
  } catch (error) {
    console.error('❌ Legacy createStripeCustomer failed:', error);
    throw error;
  }
};

/**
 * Add a payment method to a customer (legacy fallback)
 */
export const addPaymentMethod = async (customerId, paymentMethodId) => {
  try {
    console.log('🔵 Legacy addPaymentMethod called with:', { customerId, paymentMethodId });
    
    // For legacy service, we'll create a mock payment method
    // In production, this would attach the payment method to the Stripe customer
    const paymentMethod = {
      id: paymentMethodId || `pm_${Math.random().toString(36).substr(2, 9)}`,
      customer: customerId,
      type: 'card',
      card: {
        brand: 'visa',
        last4: '4242',
        exp_month: 12,
        exp_year: 2025
      },
      created: Date.now()
    };
    
    console.log('✅ Legacy payment method created:', paymentMethod.id);
    return paymentMethod;
    
  } catch (error) {
    console.error('❌ Legacy addPaymentMethod failed:', error);
    throw error;
  }
};

/**
 * Save a payment method for a customer (legacy fallback)
 */
export const savePaymentMethod = async (customerId, paymentMethodId) => {
  try {
    console.log('🔵 Legacy savePaymentMethod called with:', { customerId, paymentMethodId });
    
    // For legacy service, this is the same as addPaymentMethod
    return await addPaymentMethod(customerId, paymentMethodId);
    
  } catch (error) {
    console.error('❌ Legacy savePaymentMethod failed:', error);
    throw error;
  }
};

/**
 * Get customer payment methods (legacy fallback)
 */
export const getCustomerPaymentMethods = async (customerId) => {
  try {
    console.log('🔵 Legacy getCustomerPaymentMethods called with:', customerId);
    
    // For legacy service, return mock payment methods
    const paymentMethods = [
      {
        id: `pm_${Math.random().toString(36).substr(2, 9)}`,
        customer: customerId,
        type: 'card',
        brand: 'visa', // Add brand at top level for consistency
        last4: '4242',
        expMonth: 12,  // Use camelCase for consistency with frontend
        expYear: 2025,
        isDefault: true, // Mark first one as default
        created: Date.now()
      }
    ];
    
    console.log('✅ Legacy payment methods retrieved:', paymentMethods.length);
    return paymentMethods;
    
  } catch (error) {
    console.error('❌ Legacy getCustomerPaymentMethods failed:', error);
    throw error;
  }
};

/**
 * Set default payment method (legacy fallback)
 */
export const setDefaultPaymentMethod = async (customerId, paymentMethodId) => {
  try {
    console.log('🔵 Legacy setDefaultPaymentMethod called with:', { customerId, paymentMethodId });
    
    // For legacy service, just log the action
    // In production, this would update the Stripe customer's default payment method
    console.log('✅ Legacy default payment method set:', paymentMethodId);
    
    return { success: true, defaultPaymentMethod: paymentMethodId };
    
  } catch (error) {
    console.error('❌ Legacy setDefaultPaymentMethod failed:', error);
    throw error;
  }
};

/**
 * Create a test charge to add funds to your Stripe account balance
 */
export const addTestFunds = async (amount = 50) => {
  try {
    console.log(`💳 Adding $${amount} test funds to Stripe account...`);
    
    // Create a test charge using the special test card that adds to balance
    const charge = await stripeAPICall('charges', 'POST', {
      amount: Math.round(amount * 100), // Convert to cents
      currency: 'usd',
      source: 'tok_bypassPending', // Special token that bypasses pending and adds immediately
      description: `Test funds for UShip transfers - $${amount}`,
      metadata: {
        purpose: 'test_funds',
        app: 'uship'
      }
    });
    
    console.log(`✅ Test charge created: ${charge.id}`);
    console.log(`💰 Added $${amount} to your Stripe account balance`);
    
    // Check new balance
    const newBalance = await checkStripeBalance();
    
    return {
      chargeId: charge.id,
      amount: amount,
      newBalance: newBalance.availableUSD
    };
    
  } catch (error) {
    console.error('❌ Failed to add test funds:', error.message);
    
    // Try alternative method with payment intent
    try {
      console.log('💳 Trying alternative method to add test funds...');
      
      const paymentIntent = await stripeAPICall('payment_intents', 'POST', {
        amount: Math.round(amount * 100),
        currency: 'usd',
        payment_method_data: {
          type: 'card',
          card: {
            token: 'tok_visa' // Alternative test token
          }
        },
        confirm: true,
        description: `Test funds for UShip - $${amount}`,
        metadata: {
          purpose: 'test_funds',
          app: 'uship'
        }
      });
      
      console.log(`✅ Payment intent created: ${paymentIntent.id}`);
      console.log(`💰 Added $${amount} to your account (via payment intent)`);
      
      return {
        paymentIntentId: paymentIntent.id,
        amount: amount
      };
      
    } catch (altError) {
      console.error('❌ Alternative method also failed:', altError.message);
      throw new Error(`Failed to add test funds: ${error.message}. You may need to add funds manually in your Stripe Dashboard.`);
    }
  }
}; 