import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { getCustomerProfile } from '../services/firebase';
import { emailVerificationService } from '../services/emailVerificationService';
import { createStripeCustomer } from '../services/functionsService';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [emailVerificationPending, setEmailVerificationPending] = useState(false);
  const [pendingSignupData, setPendingSignupData] = useState(null);

  const login = async (email, password) => {
    try {
      setProfileLoading(true);
      console.log('🔐 Attempting login for:', email);
      
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      console.log('✅ Login successful for:', user.uid);
      
      // Check if customer profile exists in Firestore
      const profile = await getCustomerProfile(user.uid);
      if (!profile) {
        // User exists in Firebase Auth but no customer profile
        console.log('⚠️ User logged in but no customer profile found:', user.uid);
        throw new Error("Account not found. Please sign up to create an account.");
      }
      
      setCurrentUser(user);
      setCustomerProfile(profile);
      setProfileLoading(false);
      console.log('✅ User fully authenticated and profile loaded');
      return user;
    } catch (error) {
      console.error('❌ Login error:', error);
      setProfileLoading(false);
      throw error;
    }
  };

  const initiateSignup = async (email, password, userData) => {
    try {
      console.log('📧 Initiating signup with email verification for:', email);
      
      // Store the signup data for later use
      setPendingSignupData({ email, password, userData });
      
      // Send verification code
      await emailVerificationService.sendVerificationCode(email);
      
      // Set verification pending state
      setEmailVerificationPending(true);
      
      console.log('✅ Verification code sent, waiting for user verification');
      return { success: true, requiresVerification: true };
    } catch (error) {
      console.error('❌ Error initiating signup:', error);
      throw error;
    }
  };

  const completeSignup = async (email, code) => {
    try {
      console.log('🔐 Completing signup after email verification for:', email);
      
      // Code is already verified in EmailVerificationScreen, no need to verify again
      // Just proceed with creating the user account
      
      // Now create the actual user account
      const { password, userData } = pendingSignupData;
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      setCurrentUser(user);
      
      // Create the customer profile
      if (userData) {
        try {
          console.log('📝 Creating customer profile during signup...');
          const customerData = {
            id: user.uid,
            fullName: userData.fullName,
            email: user.email,
            firebaseUid: user.uid,
            emailVerified: true,
            createdAt: new Date(),
            updatedAt: new Date()
          };
          
          const customerRef = doc(db, 'customers', user.uid);
          await setDoc(customerRef, customerData);
          console.log('✅ Customer profile created during signup');
          
          // Create Stripe customer via Firebase Function
          try {
            console.log('💳 Creating Stripe customer via Firebase Function...');
            
            const stripeResult = await createStripeCustomer({
              email: user.email,
              fullName: userData.fullName,
              metadata: {
                firebaseUid: user.uid,
                fullName: userData.fullName
              }
            });
            
            console.log('🔍 Stripe customer response structure:', JSON.stringify(stripeResult, null, 2));
            
            // Update customer profile with Stripe customer ID
            const updatedCustomerData = {
              ...customerData,
              stripeCustomerId: stripeResult.customer.id,
              updatedAt: new Date()
            };
            
            await setDoc(customerRef, updatedCustomerData);
            console.log('✅ Stripe customer created and profile updated with ID:', stripeResult.customer.id);
            
            setCustomerProfile(updatedCustomerData);
          } catch (stripeError) {
            console.error('⚠️ Stripe customer creation failed during signup:', stripeError);
            // Don't fail the signup if Stripe creation fails
            // The user can still use the app and Stripe will be created later when needed
            setCustomerProfile(customerData);
          }
        } catch (profileError) {
          console.error('⚠️ Profile creation failed during signup:', profileError);
        }
      }
      
      // Also create a driver profile for dual-role user
      if (userData) {
        try {
          console.log('🚗 Creating driver profile for dual-role user...');
          const driverData = {
            id: user.uid,
            fullName: userData.fullName,
            email: user.email,
            role: '',
            isAvailable: false,
            currentOrderId: null,
            stripeAccountStatus: 'pending',
            stripeConnectAccountId: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          
          const driverRef = doc(db, 'drivers', user.uid);
          await setDoc(driverRef, driverData);
          console.log('✅ Driver profile created during signup');
        } catch (driverError) {
          console.error('⚠️ Driver profile creation failed during signup:', driverError);
          // Don't fail the signup if driver profile creation fails
          // The user can still use the customer app
        }
      }
      
      // Clear verification state
      setEmailVerificationPending(false);
      setPendingSignupData(null);
      
      console.log('✅ Signup completed successfully');
      return user;
    } catch (error) {
      console.error('❌ Error completing signup:', error);
      throw error;
    }
  };

  const signup = async (email, password, userData = null) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      setCurrentUser(user);
      
      // If userData is provided, create the customer profile immediately
      if (userData) {
        try {
          console.log('📝 Creating customer profile during signup...');
          const customerData = {
            id: user.uid, // Add the id field that the app expects
            fullName: userData.fullName,
            email: user.email,
            firebaseUid: user.uid,
            createdAt: new Date(),
            updatedAt: new Date()
          };
          
          // Create customer profile in Firestore
          const customerRef = doc(db, 'customers', user.uid);
          await setDoc(customerRef, customerData);
          console.log('✅ Customer profile created during signup');
          
          // Create Stripe customer via Firebase Function
          try {
            console.log('💳 Creating Stripe customer via Firebase Function...');
            
            const stripeResult = await createStripeCustomer({
              email: user.email,
              fullName: userData.fullName,
              metadata: {
                firebaseUid: user.uid,
                fullName: userData.fullName
              }
            });
            
            console.log('🔍 Stripe customer response structure:', JSON.stringify(stripeResult, null, 2));
            
            // Update customer profile with Stripe customer ID
            const updatedCustomerData = {
              ...customerData,
              stripeCustomerId: stripeResult.customer.id,
              updatedAt: new Date()
            };
            
            await setDoc(customerRef, updatedCustomerData);
            console.log('✅ Stripe customer created and profile updated with ID:', stripeResult.customer.id);
            
            setCustomerProfile(updatedCustomerData);
          } catch (stripeError) {
            console.error('⚠️ Stripe customer creation failed during signup:', stripeError);
            // Don't fail the signup if Stripe creation fails
            // The user can still use the app and Stripe will be created later when needed
            setCustomerProfile(customerData);
          }
        } catch (profileError) {
          console.error('⚠️ Profile creation failed during signup:', profileError);
          // Don't fail the signup if profile creation fails
          // The user can still use the app and create profile later
        }
      }
      
      return user;
    } catch (error) {
      console.error('❌ Signup error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setCurrentUser(null);
      setCustomerProfile(null);
      setEmailVerificationPending(false);
      setPendingSignupData(null);
      console.log('✅ User logged out successfully');
    } catch (error) {
      console.error('❌ Logout error:', error);
      throw error;
    }
  };

  const refreshProfile = async () => {
    if (!currentUser) return;
    
    try {
      setProfileLoading(true);
      const profile = await getCustomerProfile(currentUser.uid);
      setCustomerProfile(profile);
      console.log('✅ Profile refreshed successfully');
    } catch (error) {
      console.error('❌ Error refreshing profile:', error);
      setCustomerProfile(null);
    } finally {
      setProfileLoading(false);
    }
  };

  // Listen for auth state changes
  useEffect(() => {
    console.log('🔧 Setting up auth state listener...');
    
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log('🔄 Auth state changed:', user ? `User: ${user.uid}` : 'No user');
      
      if (user) {
        setCurrentUser(user);
        setProfileLoading(true);
        
        try {
          const profile = await getCustomerProfile(user.uid);
          setCustomerProfile(profile);
          console.log('✅ Profile loaded for authenticated user');
        } catch (error) {
          console.error('❌ Error fetching customer profile:', error);
          setCustomerProfile(null);
        } finally {
          setProfileLoading(false);
        }
      } else {
        setCurrentUser(null);
        setCustomerProfile(null);
        setProfileLoading(false);
      }
    });

    // Check if there's already a user (persistence working)
    const currentUser = auth.currentUser;
    if (currentUser) {
      console.log('✅ Found existing user from persistence:', currentUser.uid);
    } else {
      console.log('ℹ️ No existing user found - user will need to login');
    }

    setLoading(false);
    return unsubscribe;
  }, []);

  const value = {
    currentUser,
    customerProfile,
    loading,
    profileLoading,
    emailVerificationPending,
    pendingSignupData,
    login,
    signup,
    initiateSignup,
    completeSignup,
    logout,
    refreshProfile
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
}; 