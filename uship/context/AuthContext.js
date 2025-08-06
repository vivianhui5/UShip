import React, { createContext, useState, useContext, useEffect } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { auth } from '../config/firebase';
import { getCustomerProfile } from '../services/firebase';

const AuthContext = createContext({});

export const useAuth = () => {
  return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  // Login function
  const login = async (email, password) => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      // Check if customer profile exists in Firestore
      const profile = await getCustomerProfile(user.uid);
      if (!profile) {
        // User exists in Firebase Auth but no customer profile - sign them out and throw error
        await signOut(auth);
        throw new Error("Account not found. Please sign up to create an account.");
      }
      
      return userCredential;
    } catch (error) {
      // Re-throw the error to be handled by LoginScreen
      throw error;
    }
  };

  // Signup function  
  const signup = async (email, password) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    return userCredential;
  };

  // Logout function
  const logout = () => {
    return signOut(auth);
  };

  // Check if user has customer profile
  const checkCustomerProfile = async (user) => {
    if (user) {
      try {
        const profile = await getCustomerProfile(user.uid);
        console.log('📋 Customer profile loaded:', {
          id: profile?.id,
          username: profile?.username,
          email: profile?.email,
          hasStripeCustomerId: !!profile?.stripeCustomerId,
          stripeCustomerId: profile?.stripeCustomerId ? profile.stripeCustomerId.substring(0, 8) + '...' : 'NOT SET'
        });
        setCustomerProfile(profile);
        return profile;
      } catch (error) {
        console.error('Error checking customer profile:', error);
        setCustomerProfile(null);
        return null;
      }
    } else {
      setCustomerProfile(null);
      return null;
    }
  };

  // Refresh profile function for when profile is created/updated
  const refreshProfile = async () => {
    if (currentUser) {
      await checkCustomerProfile(currentUser);
    }
  };

  // Listen for auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        // Set profile loading to prevent flash of ProfileCreationScreen
        setProfileLoading(true);
        setCurrentUser(user);
        // Fetch customer profile from Firestore
        await checkCustomerProfile(user);
        setProfileLoading(false);
      } else {
        setCurrentUser(null);
        setCustomerProfile(null);
        setProfileLoading(false);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const value = {
    currentUser,
    customerProfile,
    profileLoading,
    login,
    signup,
    logout,
    refreshProfile
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}; 