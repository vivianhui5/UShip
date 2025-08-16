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

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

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
            username: userData.username,
            email: user.email,
            phoneNumber: userData.phoneNumber,
            firebaseUid: user.uid,
            createdAt: new Date(),
            updatedAt: new Date()
          };
          
          // Create customer profile in Firestore
          const customerRef = doc(db, 'customers', user.uid);
          await setDoc(customerRef, customerData);
          console.log('✅ Customer profile created during signup');
          
          // Set the customer profile in state
          setCustomerProfile(customerData);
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
    login,
    signup,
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