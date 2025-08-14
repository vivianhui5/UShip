import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { auth } from '../config/firebase';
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

  const signup = async (email, password) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      setCurrentUser(user);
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

  // Listen for auth state changes
  useEffect(() => {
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
    logout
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