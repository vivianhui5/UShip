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
  ScrollView,
  SafeAreaView,
  Modal
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../config/firebase';
import { createStripeCustomer } from '../services/paymentServiceNew';

const ProfileCreationScreen = ({ onBackToLogin }) => {
  const { signup, refreshProfile, currentUser, customerProfile } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [showEmailExistsModal, setShowEmailExistsModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const totalSteps = 4;

  const nextStep = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const validateStep1 = () => {
    if (!fullName || !fullName.trim()) {
      Alert.alert('Error', 'Please enter your full legal name');
      return false;
    }
    if (fullName.trim().length < 2) {
      Alert.alert('Error', 'Please enter your complete legal name');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (!email || !phoneNumber) {
      Alert.alert('Error', 'Please fill in both email and phone number');
      return false;
    }
    if (!email.includes('@')) {
      Alert.alert('Error', 'Please enter a valid email address');
      return false;
    }
    if (phoneNumber.length < 10) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return false;
    }
    return true;
  };

  const validateStep3 = () => {
    if (!username || !password) {
      Alert.alert('Error', 'Please fill in both username and password');
      return false;
    }
    if (username.length < 3) {
      Alert.alert('Error', 'Username must be at least 3 characters long');
      return false;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (currentStep === 1 && validateStep1()) {
      nextStep();
    } else if (currentStep === 2 && validateStep2()) {
      nextStep();
    } else if (currentStep === 3 && validateStep3()) {
      nextStep();
    }
  };

  const handleCreateProfile = async () => {
    if (!fullName || !username || !email || !password || !phoneNumber) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      let user = currentUser;
      
      // If no user exists, create one with Firebase Auth
      if (!user) {
        console.log('🔍 No current user, creating new user...');
        const userData = { fullName, username, phoneNumber };
        user = await signup(email, password, userData);
        
        // Profile was already created in AuthContext during signup
        console.log('✅ User and profile created during signup');
        console.log('🔍 User result:', { uid: user.uid, email: user.email });
      } else {
        console.log('🔍 Using existing user:', { uid: user.uid, email: user.email });
      }

      // Ensure we have a valid user object
      if (!user || !user.uid || !user.email) {
        console.error('❌ Invalid user object:', { user, uid: user?.uid, email: user?.email });
        throw new Error('Failed to create or retrieve user account');
      }

      console.log('🔍 User object:', { uid: user.uid, email: user.email });
      
      // The profile should already exist from AuthContext during signup
      // If not, we'll proceed anyway and let the app handle it
      if (customerProfile && customerProfile.id) {
        console.log('✅ Customer profile available, proceeding to Stripe setup');
      } else {
        console.log('⚠️ Customer profile not immediately available, proceeding anyway');
        console.log('🔍 Current customerProfile:', customerProfile);
      }

      // Check if we need to create Stripe customer or update existing profile
      let stripeCustomer;
      try {
        // Try to create Stripe customer
        console.log('🔄 Starting Stripe customer creation...');
        console.log('📧 Email:', user.email);
        console.log('👤 Username:', username);
        console.log('🆔 User UID:', user.uid);
        
        // Check which payment service is being used
        console.log('🔍 Checking payment service availability...');
        
        // Ensure user is properly authenticated before Stripe call
        console.log('🔐 Checking authentication status...');
        const currentUser = auth.currentUser;
        if (!currentUser) {
          throw new Error('User not authenticated for Stripe call');
        }
        console.log('✅ User authenticated for Stripe call:', currentUser.uid);
        
        // Wait a moment for auth state to fully propagate
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        stripeCustomer = await createStripeCustomer({
          email: user.email,
          username: username, // Changed from 'name' to 'username' to match Cloud Function
          metadata: {
            firebaseUid: user.uid,
            username: username
          }
        });
        
        console.log('✅ Stripe customer created successfully!');
        console.log('🆔 Stripe Customer ID:', stripeCustomer.customer.id);
        console.log('📊 Full Stripe response:', JSON.stringify(stripeCustomer, null, 2));
        
        // Update the existing profile with Stripe customer ID and fullName
        const customerData = {
          fullName: fullName,
          stripeCustomerId: stripeCustomer.customer.id,
          updatedAt: new Date()
        };
        
        console.log('💾 Updating customer profile with stripeCustomerId and fullName:', stripeCustomer.customer.id);
        const customerRef = doc(db, 'customers', user.uid);
        await setDoc(customerRef, customerData, { merge: true });
        console.log('✅ Customer profile updated with Stripe ID and fullName');
        
        // Also create a driver profile for the same user
        try {
          console.log('🚗 Creating driver profile for dual-role user...');
          const driverData = {
            id: user.uid,
            fullName: fullName,
            username: username,
            email: user.email,
            phoneNumber: phoneNumber,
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
          console.log('✅ Driver profile created successfully');
        } catch (driverError) {
          console.error('⚠️ Driver profile creation failed:', driverError);
          // Don't fail the signup if driver profile creation fails
          // The user can still use the customer app
        }
      } catch (stripeError) {
        console.error('❌ Stripe customer creation failed!');
        console.error('🚨 Error details:', stripeError);
        console.error('🚨 Error message:', stripeError.message);
        console.error('🚨 Error code:', stripeError.code);
        console.error('🚨 Full error:', JSON.stringify(stripeError, null, 2));
        
        // Show error to user but continue with signup
        Alert.alert(
          'Stripe Setup Warning', 
          'Your account was created successfully, but Stripe payment setup failed. You can still use the app and set up payments later.',
          [{ text: 'OK' }]
        );
      }
      
      // Create driver profile even if Stripe failed
      try {
        console.log('🚗 Creating driver profile for dual-role user...');
        const driverData = {
          id: user.uid,
          fullName: fullName,
          username: username,
          email: user.email,
          phoneNumber: phoneNumber,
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
        console.log('✅ Driver profile created successfully');
      } catch (driverError) {
        console.error('⚠️ Driver profile creation failed:', driverError);
        // Don't fail the signup if driver profile creation fails
        // The user can still use the customer app
      }

      // Refresh the profile in AuthContext
      await refreshProfile();

      // Show success message
      Alert.alert(
        'Success!', 
        'Your profile has been created successfully. You can now use the app!',
        [
          {
            text: 'OK',
            onPress: () => {
              // The AuthContext will handle navigation automatically
              // since the profile is now loaded
            }
          }
        ]
      );
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        setShowEmailExistsModal(true);
      } else {
        console.error('Profile creation error:', error);
        let errorMessage = 'Failed to create profile. Please try again.';
        
        if (error.code === 'auth/weak-password') {
          errorMessage = 'Password is too weak. Please choose a stronger password.';
        } else if (error.code === 'auth/invalid-email') {
          errorMessage = 'Please enter a valid email address.';
        } else if (error.message) {
          errorMessage = error.message;
        }
        
        Alert.alert('Error', errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const renderStepIndicator = () => {
    return (
      <View style={styles.stepIndicator}>
        {Array.from({ length: totalSteps }, (_, index) => (
          <View key={index} style={styles.stepContainer}>
            <View style={[
              styles.stepCircle,
              currentStep > index + 1 ? styles.stepCompleted :
              currentStep === index + 1 ? styles.stepActive :
              styles.stepInactive
            ]}>
              {currentStep > index + 1 ? (
                <Ionicons name="checkmark" size={16} color="#fff" />
              ) : (
                <Text style={[
                  styles.stepNumber,
                  currentStep === index + 1 ? styles.stepNumberActive : styles.stepNumberInactive
                ]}>
                  {index + 1}
                </Text>
              )}
            </View>
            {index < totalSteps - 1 && (
              <View style={[
                styles.stepLine,
                currentStep > index + 1 ? styles.stepLineCompleted : styles.stepLineInactive
              ]} />
            )}
          </View>
        ))}
      </View>
    );
  };

  const renderStep1 = () => (
    <View style={styles.stepContentContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Legal Name</Text>
        <Text style={styles.stepSubtitle}>
          Please enter your full legal name as it appears on official documents
        </Text>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Full Legal Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your full legal name"
          placeholderTextColor="#999"
          value={fullName}
          onChangeText={setFullName}
          autoCapitalize="words"
          autoComplete="name"
        />
      </View>

      <TouchableOpacity
        style={styles.nextButton}
        onPress={handleNext}
      >
        <Text style={styles.nextButtonText}>Continue</Text>
        <Ionicons name="arrow-forward" size={20} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContentContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Contact Information</Text>
        <Text style={styles.stepSubtitle}>
          Let's get your contact details
        </Text>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your email"
          placeholderTextColor="#999"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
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
          autoComplete="tel"
        />
      </View>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={prevStep}
        >
          <Ionicons name="arrow-back" size={20} color="#434fa8" />
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.nextButton}
          onPress={handleNext}
        >
          <Text style={styles.nextButtonText}>Continue</Text>
          <Ionicons name="arrow-forward" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderStep3 = () => (
    <View style={styles.stepContentContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Account Security</Text>
        <Text style={styles.stepSubtitle}>
          Create your username and password
        </Text>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Username</Text>
        <TextInput
          style={styles.input}
          placeholder="Choose a username"
          placeholderTextColor="#999"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoComplete="username"
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Password</Text>
        <View style={styles.passwordInputContainer}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Create a password"
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="new-password"
          />
          <TouchableOpacity
            style={styles.eyeIcon}
            onPress={() => setShowPassword(!showPassword)}
          >
            <Ionicons 
              name={showPassword ? "eye-outline" : "eye-off-outline"} 
              size={20} 
              color="#6b7280" 
            />
          </TouchableOpacity>
        </View>
        <Text style={styles.passwordHint}>
          Must be at least 6 characters long
        </Text>
      </View>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={prevStep}
        >
          <Ionicons name="arrow-back" size={20} color="#434fa8" />
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.nextButton}
          onPress={handleNext}
        >
          <Text style={styles.nextButtonText}>Continue</Text>
          <Ionicons name="arrow-forward" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderStep4 = () => (
    <View style={styles.stepContentContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Review & Complete</Text>
        <Text style={styles.stepSubtitle}>
          Review your information and complete setup
        </Text>
      </View>

      <View style={styles.reviewContainer}>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Full Name:</Text>
          <Text style={styles.reviewValue}>{fullName}</Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Email:</Text>
          <Text style={styles.reviewValue}>{email}</Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Phone:</Text>
          <Text style={styles.reviewValue}>{phoneNumber}</Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Username:</Text>
          <Text style={styles.reviewValue}>{username}</Text>
        </View>
      </View>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={prevStep}
        >
          <Ionicons name="arrow-back" size={20} color="#434fa8" />
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          onPress={handleCreateProfile}
          disabled={loading}
        >
          <Text style={styles.submitButtonText}>
            {loading ? 'Creating Profile...' : 'Complete Setup'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderCurrentStep = () => {
    switch (currentStep) {
      case 1:
        return renderStep1();
      case 2:
        return renderStep2();
      case 3:
        return renderStep3();
      case 4:
        return renderStep4();
      default:
        return renderStep1();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={styles.scrollContainer}
          showsVerticalScrollIndicator={false}
        >
          {/* Header with back to login */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backToLoginButton}
              onPress={onBackToLogin}
            >
              <Ionicons name="arrow-back" size={24} color="#434fa8" />
              <Text style={styles.backToLoginText}>Back to Login</Text>
            </TouchableOpacity>
          </View>

          {/* Page title */}
          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>Create Account</Text>
            <Text style={styles.pageSubtitle}>
              Step {currentStep} of {totalSteps}
            </Text>
          </View>

          {/* Step indicator */}
          {renderStepIndicator()}

          {/* Current step content */}
          <View style={styles.formContainer}>
            {renderCurrentStep()}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Friendly Email Exists Modal */}
      <Modal
        visible={showEmailExistsModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowEmailExistsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconContainer}>
                <Ionicons name="information-circle" size={32} color="#434fa8" />
              </View>
              <Text style={styles.modalTitle}>Account Already Exists</Text>
              <Text style={styles.modalSubtitle}>
                This email is already in use. 
              </Text>
            </View>
            
            <View style={styles.modalContent}>
              <Text style={styles.modalMessage}>
              Don't think so? Perhaps you've registered as a BoxRides driver? If so, please sign in with the same credentials instead of creating a new account.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.modalCloseX}
              onPress={() => setShowEmailExistsModal(false)}
            >
              <Ionicons name="close" size={24} color="#9ca3af" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => {
                setShowEmailExistsModal(false);
                onBackToLogin(); // Go back to login screen
              }}
            >
              <Text style={styles.modalButtonText}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ProfileCreationScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
  },
  backToLoginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    padding: 8,
  },
  backToLoginText: {
    color: '#434fa8',
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 8,
  },
  pageHeader: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    alignItems: 'center',
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  pageSubtitle: {
    fontSize: 16,
    color: '#666',
  },
  stepIndicator: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  stepContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepActive: {
    backgroundColor: '#434fa8',
  },
  stepCompleted: {
    backgroundColor: '#28a745',
  },
  stepInactive: {
    backgroundColor: '#e0e0e0',
  },
  stepNumber: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepNumberActive: {
    color: '#fff',
  },
  stepNumberInactive: {
    color: '#999',
  },
  stepLine: {
    width: 40,
    height: 2,
    marginHorizontal: 8,
  },
  stepLineCompleted: {
    backgroundColor: '#28a745',
  },
  stepLineInactive: {
    backgroundColor: '#e0e0e0',
  },
  stepContentContainer: {
    flex: 1,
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
    marginBottom: 24,
    alignSelf: 'stretch',
  },
  stepHeader: {
    marginBottom: 24,
    alignItems: 'center',
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 8,
    textAlign: 'center',
  },
  stepSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  inputGroup: {
    marginBottom: 24,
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
    minHeight: 50,
    textAlignVertical: 'center',
  },
  passwordHint: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    fontStyle: 'italic',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#434fa8',
    backgroundColor: 'transparent',
    minWidth: 120,
    justifyContent: 'center',
  },
  backButtonText: {
    color: '#434fa8',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  nextButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    flexDirection: 'row',
    minWidth: 140,
    justifyContent: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  nextButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginRight: 8,
  },
  submitButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    minWidth: 140,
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
  reviewContainer: {
    backgroundColor: '#f8f9fa',
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
  },
  reviewItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  reviewLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  reviewValue: {
    fontSize: 16,
    color: '#1a1a1a',
    fontWeight: '500',
  },
  
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '90%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  modalHeader: {
    alignItems: 'center',
    padding: 24,
    paddingBottom: 16,
  },
  modalIconContainer: {
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  modalContent: {
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  modalMessage: {
    fontSize: 15,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  modalCloseX: {
    position: 'absolute',
    top: 16,
    right: 16,
    padding: 8,
  },
  modalButton: {
    backgroundColor: '#434fa8',
    marginHorizontal: 24,
    marginBottom: 24,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  modalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: '#1a1a1a',
    paddingRight: 10, // Space for eye icon
  },
  eyeIcon: {
    padding: 8,
  },
}); 