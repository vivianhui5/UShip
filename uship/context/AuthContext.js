import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { getCustomerProfile } from '../services/profileService';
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
      
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      // Check if customer profile exists in Firestore
      const profile = await getCustomerProfile(user.uid);
      if (!profile) {
        // User exists in Firebase Auth but no customer profile
        throw new Error("Account not found. Please sign up to create an account.");
      }
      
      setCurrentUser(user);
      setCustomerProfile(profile);
      setProfileLoading(false);
      return user;
    } catch (error) {
      console.error('Login error:', error);
      setProfileLoading(false);
      throw error;
    }
  };

  const initiateSignup = async (email, password, userData) => {
    try {
      // Store the signup data for later use
      setPendingSignupData({ email, password, userData });
      
      // Send verification code
      await emailVerificationService.sendVerificationCode(email);
      
      // Set verification pending state
      setEmailVerificationPending(true);
      
      return { success: true, requiresVerification: true };
    } catch (error) {
      console.error('Error initiating signup:', error);
      throw error;
    }
  };

  const completeSignup = async (email, code) => {
    try {
      // Code is already verified in ProfileCreationScreen, no need to verify again
      // Just proceed with creating the user account
      
      // Now create the actual user account
      const { password, userData } = pendingSignupData;
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      setCurrentUser(user);
      
      // Create the customer profile
      if (userData) {
        try {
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
          
          // Create Stripe customer via Firebase Function
          try {
            const stripeResult = await createStripeCustomer({
              email: user.email,
              fullName: userData.fullName,
              metadata: {
                firebaseUid: user.uid,
                fullName: userData.fullName
              }
            });

            // Update customer profile with Stripe customer ID
            const updatedCustomerData = {
              ...customerData,
              stripeCustomerId: stripeResult.customer.id,
              updatedAt: new Date()
            };
            
            await setDoc(customerRef, updatedCustomerData);
            
            setCustomerProfile(updatedCustomerData);
          } catch (stripeError) {
            console.error('Stripe customer creation failed during signup:', stripeError);
            // Don't fail the signup if Stripe creation fails
            // The user can still use the app and Stripe will be created later when needed
            setCustomerProfile(customerData);
          }
        } catch (profileError) {
          console.error('Profile creation failed during signup:', profileError);
        }
      }
      
      // Also create a driver profile for dual-role user
      if (userData) {
        try {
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
        } catch (driverError) {
          console.error('Driver profile creation failed during signup:', driverError);
          // Don't fail the signup if driver profile creation fails
          // The user can still use the customer app
        }
      }
      
      // Clear verification state
      setEmailVerificationPending(false);
      setPendingSignupData(null);
      
      return user;
    } catch (error) {
      console.error('Error completing signup:', error);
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
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  };

  const refreshProfile = async () => {
    if (!currentUser) return;
    
    try {
      setProfileLoading(true);
      const profile = await getCustomerProfile(currentUser.uid);
      setCustomerProfile(profile);
    } catch (error) {
      console.error('Error refreshing profile:', error);
      setCustomerProfile(null);
    } finally {
      setProfileLoading(false);
    }
  };

  // Listen for auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        setProfileLoading(true);
        
        try {
          const profile = await getCustomerProfile(user.uid);
          setCustomerProfile(profile);
        } catch (error) {
          console.error('Error fetching customer profile:', error);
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