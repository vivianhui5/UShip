import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { createStripeCustomer } from '../services/paymentServiceNew';

const ProfileCreationScreen = ({ onBackToLogin }) => {
  const { signup, refreshProfile, currentUser } = useAuth();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreateProfile = async () => {
    if (!username || !email || !password || !phoneNumber) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      let user = currentUser;
      
      // If no user exists, create one with Firebase Auth
      if (!user) {
        const userCredential = await signup(email, password);
        user = userCredential.user;
      }

      // Create Stripe customer first
      console.log('Creating Stripe customer...');
      const stripeCustomer = await createStripeCustomer({
        email: user.email,
        name: username,
        metadata: {
          firebaseUid: user.uid,
          username: username
        }
      });
      console.log('✅ Stripe customer created with ID:', stripeCustomer.id);

      // Create customer profile in Firestore with Stripe customer ID
      const customerData = {
        username,
        email: user.email,
        phoneNumber,
        firebaseUid: user.uid,
        stripeCustomerId: stripeCustomer.id, // Save Stripe customer ID
        createdAt: new Date(),
        updatedAt: new Date()
      };

      console.log('💾 Saving customer profile with stripeCustomerId:', stripeCustomer.id);
      // Use the Firebase Auth UID as the document ID
      const customerRef = doc(db, 'customers', user.uid);
      await setDoc(customerRef, customerData);
      console.log('✅ Customer profile saved successfully');

      // Refresh the profile in AuthContext
      await refreshProfile();

      // Don't show alert - the AuthContext will handle navigation automatically
    } catch (error) {
      console.error('Profile creation error:', error);
      let errorMessage = 'Failed to create profile. Please try again.';
      
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = 'An account with this email already exists. Please login instead.';
      } else if (error.code === 'auth/weak-password') {
        errorMessage = 'Password is too weak. Please choose a stronger password.';
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Please enter a valid email address.';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      Alert.alert('Error', errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView 
        style={styles.scrollView} 
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Simple page title */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Create Profile</Text>
        </View>

        {/* Profile Creation Form */}
        <View style={styles.formContainer}>
          <View style={styles.formHeader}>
            <Text style={styles.formTitle}>Complete Your Profile</Text>
            <Text style={styles.formSubtitle}>
              Let's set up your account information
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Username</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your username"
              placeholderTextColor="#999"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor="#999"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your password"
              placeholderTextColor="#999"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your phone number"
              placeholderTextColor="#999"
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              keyboardType="phone-pad"
            />
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleCreateProfile}
            disabled={loading}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Creating Profile...' : 'Complete Setup'}
            </Text>
          </TouchableOpacity>

          {onBackToLogin && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={onBackToLogin}
            >
              <Text style={styles.backButtonText}>
                Back to Login
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

export default ProfileCreationScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  scrollView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
  },
  pageHeader: {
    paddingHorizontal: 26,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#f8f9fa',
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  formContainer: {
    padding: 24,
    marginHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  formHeader: {
    marginBottom: 24,
    alignItems: 'center',
  },
  formTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 8,
    textAlign: 'center',
  },
  formSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    fontSize: 16,
    color: '#1a1a1a',
  },
  submitButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 24,
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  backButton: {
    alignItems: 'center',
    marginTop: 20,
    padding: 12,
  },
  backButtonText: {
    color: '#434fa8',
    fontSize: 16,
    fontWeight: '500',
  },
}); 