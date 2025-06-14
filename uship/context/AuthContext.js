import React, { createContext, useState, useContext, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { login as firebaseLogin } from '../services/firebase';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [currentCustomer, setCurrentCustomer] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStoredCustomer();
  }, []);

  const loadStoredCustomer = async () => {
    try {
      const storedCustomer = await AsyncStorage.getItem('currentCustomer');
      if (storedCustomer) {
        setCurrentCustomer(JSON.parse(storedCustomer));
      }
    } catch (error) {
      console.error('Error loading stored customer:', error);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const customer = await firebaseLogin(email, password);
      setCurrentCustomer(customer);
      return customer;
    } catch (error) {
      throw error;
    }
  };

  const logout = () => {
    setCurrentCustomer(null);
  };

  const value = {
    currentCustomer,
    loading,
    login,
    logout
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
} 