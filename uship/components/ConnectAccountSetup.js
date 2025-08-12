import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
  ActivityIndicator,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { 
  createConnectOnboardingLink, 
  getConnectAccountStatus,
  testStripeConnection
} from '../services/paymentService';

const ConnectAccountSetup = ({ visible, onClose, currentUser }) => {
  const [loading, setLoading] = useState(false);
  const [accountStatus, setAccountStatus] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  useEffect(() => {
    if (visible && currentUser) {
      checkAccountStatus();
    }
  }, [visible, currentUser]);

  const checkAccountStatus = async () => {
    if (!currentUser) return;
    
    setCheckingStatus(true);
    try {
      const status = await getConnectAccountStatus(currentUser.id);
      setAccountStatus(status);
    } catch (error) {
      console.error('Error checking account status:', error);
      Alert.alert('Error', 'Failed to check account status');
    }
    setCheckingStatus(false);
  };

  const handleSetupAccount = async () => {
    setLoading(true);
    try {
      console.log('🔵 User clicked Complete Account Setup button');
      
      const result = await createConnectOnboardingLink(currentUser.id, currentUser);
      console.log('🔵 Onboarding link result:', result);
      
      // Check if this is a test/mock mode
      if (result.isTestMode) {
        Alert.alert(
          '⚠️ Test Mode Detected',
          'The onboarding link couldn\'t be created because your Stripe API credentials aren\'t working properly.\n\n🔧 To fix this:\n\n1. Check your Stripe API keys in paymentService.js\n2. Ensure you have internet connection\n3. Verify your Stripe account is active\n\nFor now, this will open your Stripe dashboard where you can manually check Connect accounts.',
          [
            { text: 'Cancel', style: 'cancel' },
            { 
              text: 'Open Stripe Dashboard', 
              onPress: async () => {
                const supported = await Linking.canOpenURL(result.url);
                if (supported) {
                  await Linking.openURL(result.url);
                }
              }
            }
          ]
        );
        setLoading(false);
        return;
      }
      
      // Real onboarding link - proceed normally
      const { url } = result;
      
      // Open Stripe Connect onboarding in browser
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
        
        // Show instructions to user
        Alert.alert(
          '🚀 Verification Started - Here\'s What to Do',
          'The verification page is now open in your browser. Follow these steps:\n\n📝 FILL OUT THE FORM:\n• Legal name (as on ID)\n• Date of birth\n• SSN (last 4 digits)\n• Home address\n\n📷 UPLOAD ID PHOTO:\n• Driver\'s license OR passport\n• Make sure photo is clear\n\n🏦 ADD BANK ACCOUNT:\n• Routing number\n• Account number\n• For receiving payouts\n\n✅ SUBMIT & RETURN:\n• Complete all required fields\n• After submission, RETURN TO THIS APP\n• Tap "Refresh Status" to check progress\n• Account becomes "Active" once approved!\n\n🎯 Goal: Remove "Restricted" status from Stripe dashboard',
          [
            { text: 'Got it!' }
          ]
        );
      } else {
        Alert.alert('Error', 'Unable to open setup link');
      }
    } catch (error) {
      console.error('🔴 Error in handleSetupAccount:', error);
      
      // Provide specific error messages based on the error
      let errorMessage = 'Failed to start account setup.';
      let errorTitle = 'Setup Error';
      
      if (error.message.includes('Stripe API credentials')) {
        errorTitle = '🔑 API Credentials Issue';
        errorMessage = 'Your Stripe API credentials appear to be invalid or missing.\n\n🔧 To fix this:\n\n1. Check Stripe configuration in Firebase Functions\n2. Ensure you\'re using the correct publishable/secret key pair\n3. Verify your Stripe account is active\n\nPlease contact your developer to fix the API configuration.';
      } else if (error.message.includes('internet connection')) {
        errorTitle = '🌐 Connection Issue';
        errorMessage = 'Unable to connect to Stripe services. Please check your internet connection and try again.';
      } else if (error.message.includes('onboarding link creation failed')) {
        errorTitle = '🔗 Link Creation Failed';
        errorMessage = 'Could not create the verification link.\n\nThis might be a temporary issue with Stripe services. Please try again in a few minutes.';
      }
      
      Alert.alert(errorTitle, errorMessage);
    }
    setLoading(false);
  };

  const handleRefreshStatus = async () => {
    setCheckingStatus(true);
    try {
      console.log('🔄 Refreshing Connect account status...');
      
      const status = await getConnectAccountStatus(currentUser.id);
      setAccountStatus(status);
      
      if (status.charges_enabled && status.payouts_enabled) {
        Alert.alert(
          '🎉 Account Fully Activated!',
          'Great news! Your payment account is now fully activated:\n\n✅ Charges enabled - you can accept payments\n✅ Payouts enabled - you can receive money\n\nYou\'re all set to both pay for deliveries and receive payments when delivering!',
          [{ text: 'Awesome!' }]
        );
      } else if (status.details_submitted) {
        Alert.alert(
          '⏳ Verification in Progress',
          'Your information has been submitted to Stripe for verification. This usually takes a few minutes to a few hours.\n\nCharges enabled: ' + (status.charges_enabled ? '✅' : '⏳') + '\nPayouts enabled: ' + (status.payouts_enabled ? '✅' : '⏳'),
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert(
          '⚠️ Setup Not Complete',
          'It looks like you haven\'t finished the Stripe verification process yet. Please complete the setup to enable payments.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Continue Setup', onPress: handleSetupAccount }
          ]
        );
      }
      
    } catch (error) {
      console.error('Error refreshing status:', error);
      Alert.alert('Error', 'Failed to refresh status. Please try again.');
    }
    setCheckingStatus(false);
  };

  const handleTestConnection = async () => {
    setLoading(true);
    try {
      console.log('🔵 Testing Stripe API connection...');
      
      const result = await testStripeConnection();
      
      if (result.success) {
        Alert.alert(
          '✅ Stripe Connection Working!',
          'Great! Your Stripe API credentials are working correctly.\n\nYou should be able to create real Connect accounts and onboarding links.\n\nIf the setup button still doesn\'t work, there might be another issue.',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert(
          '❌ Stripe Connection Failed',
          `Your Stripe API is not working:\n\n${result.error}\n\n🔧 To fix this:\n\n1. Check your Stripe configuration in Firebase Functions\n2. Ensure you have internet connection\n3. Verify your Stripe account is active\n\nThis is why the Complete Setup button doesn't work!`,
          [{ text: 'OK' }]
        );
      }
      
    } catch (error) {
      Alert.alert(
        'Connection Test Error',
        `Failed to test connection: ${error.message}`,
        [{ text: 'OK' }]
      );
    }
    setLoading(false);
  };

  const handleAccountRestricted = () => {
    Alert.alert(
      '🎯 Remove "Restricted" Status - Step by Step',
      'Great! Your account was created successfully in Stripe. Now let\'s remove the restrictions:\n\n📋 STEP-BY-STEP PROCESS:\n\n1️⃣ Click "Complete Account Setup" below\n2️⃣ Browser opens → Enter your info:\n   • Full legal name\n   • Date of birth\n   • SSN (last 4 digits)\n   • Address\n\n3️⃣ Upload ID photo (driver\'s license/passport)\n\n4️⃣ Add bank account details for payouts\n\n5️⃣ Submit → Stripe verifies (1-2 days)\n\n✅ Status changes from "Restricted" to "Active"\n💰 You can now send AND receive payments!\n\nReady to start?',
      [
        { text: 'Yes, Start Now!', onPress: handleSetupAccount },
        { text: 'Maybe Later', style: 'cancel' }
      ]
    );
  };

  const renderAccountStatus = () => {
    if (!accountStatus) return null;

    if (!accountStatus.hasAccount || accountStatus.requiresOnboarding) {
      return (
        <View style={styles.statusContainer}>
          <View style={styles.statusHeader}>
            <Ionicons name="wallet-outline" size={48} color="#007AFF" />
            <Text style={styles.statusTitle}>Complete Payment Account Setup</Text>
            <Text style={styles.statusSubtitle}>
              Set up your payment account to both pay for deliveries and receive payments when you help with deliveries. Your account will start as "Restricted" and become "Active" after identity verification.
            </Text>
          </View>
          
          <View style={styles.benefitsContainer}>
            <Text style={styles.benefitsTitle}>Complete payment solution:</Text>
            
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.benefitText}>Pay for delivery services easily</Text>
            </View>
            
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.benefitText}>Receive payments when you deliver packages</Text>
            </View>
            
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.benefitText}>Secure payments directly to your bank account</Text>
            </View>
            
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.benefitText}>Fast payouts (usually 2 business days)</Text>
            </View>
            
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.benefitText}>Track all your delivery earnings</Text>
            </View>
            
            <View style={styles.benefitItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.benefitText}>Industry-standard security and compliance</Text>
            </View>
          </View>

          <View style={styles.setupInfo}>
            <Text style={styles.setupInfoTitle}>What you'll need:</Text>
            <Text style={styles.setupInfoText}>• Government-issued ID</Text>
            <Text style={styles.setupInfoText}>• Bank account details</Text>
            <Text style={styles.setupInfoText}>• Social Security Number</Text>
            <Text style={styles.setupInfoText}>• Basic business information</Text>
          </View>

          <TouchableOpacity
            style={styles.setupButton}
            onPress={handleSetupAccount}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="arrow-forward" size={20} color="#fff" />
                <Text style={styles.setupButtonText}>Complete Account Setup</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Debug button to test Stripe connection */}
          <TouchableOpacity
            style={styles.debugButton}
            onPress={handleTestConnection}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#007AFF" />
            ) : (
              <>
                <Ionicons name="link-outline" size={20} color="#007AFF" />
                <Text style={styles.debugButtonText}>Test Stripe Connection</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Help button for restricted accounts */}
          <TouchableOpacity
            style={styles.helpButton}
            onPress={handleAccountRestricted}
          >
            <Ionicons name="help-circle-outline" size={20} color="#FF9500" />
            <Text style={styles.helpButtonText}>Account Shows "Restricted"? Click Here!</Text>
          </TouchableOpacity>

          {/* Add refresh status button if account exists but needs verification */}
          {accountStatus?.hasAccount && (
            <TouchableOpacity
              style={styles.refreshStatusButton}
              onPress={handleRefreshStatus}
              disabled={checkingStatus}
            >
              {checkingStatus ? (
                <ActivityIndicator color="#007AFF" />
              ) : (
                <View style={styles.refreshStatusButtonContent}>
                  <Ionicons name="refresh-outline" size={20} color="#007AFF" />
                  <Text style={styles.refreshStatusButtonText}>
                    Already completed verification? Check Status
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        </View>
      );
    }

    if (accountStatus.hasAccount && !accountStatus.requiresOnboarding) {
      return (
        <View style={styles.statusContainer}>
          <View style={styles.statusHeader}>
            <Ionicons name="checkmark-circle" size={48} color="#34C759" />
            <Text style={styles.statusTitle}>Payment Account Active</Text>
            <Text style={styles.statusSubtitle}>
              Your payment account is fully set up! You can now pay for deliveries and receive payments when you deliver packages.
            </Text>
          </View>

          <View style={styles.accountDetails}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Account Status:</Text>
              <View style={styles.statusBadge}>
                <Text style={styles.statusBadgeText}>✓ Active</Text>
              </View>
            </View>
            
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Make Payments:</Text>
              <Text style={styles.detailValue}>
                {accountStatus.charges_enabled ? '✓ Enabled' : '⚠️ Pending'}
              </Text>
            </View>
            
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Receive Payments:</Text>
              <Text style={styles.detailValue}>
                {accountStatus.payouts_enabled ? '✓ Enabled' : '⚠️ Pending'}
              </Text>
            </View>
          </View>

          <View style={styles.capabilitiesContainer}>
            <Text style={styles.capabilitiesTitle}>Your Payment Capabilities:</Text>
            
            <View style={styles.capabilityItem}>
              <Ionicons name="card-outline" size={20} color="#007AFF" />
              <Text style={styles.capabilityText}>Pay for delivery services</Text>
            </View>
            
            <View style={styles.capabilityItem}>
              <Ionicons name="wallet-outline" size={20} color="#34C759" />
              <Text style={styles.capabilityText}>Receive payments for deliveries</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={onClose}
          >
            <Text style={styles.secondaryButtonText}>Done</Text>
          </TouchableOpacity>
        </View>
      );
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onClose}>
            <Ionicons name="arrow-back" size={24} color="#007AFF" />
          </TouchableOpacity>
          <Text style={styles.title}>Payment Account</Text>
          <TouchableOpacity 
            style={styles.refreshButton} 
            onPress={handleRefreshStatus}
            disabled={checkingStatus}
          >
            {checkingStatus ? (
              <ActivityIndicator size="small" color="#007AFF" />
            ) : (
              <Ionicons name="refresh" size={24} color="#007AFF" />
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content}>
          {checkingStatus ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#007AFF" />
              <Text style={styles.loadingText}>Checking account status...</Text>
            </View>
          ) : (
            renderAccountStatus()
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e1e8ed'
  },
  backButton: {
    padding: 8
  },
  refreshButton: {
    padding: 8
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a'
  },
  content: {
    flex: 1,
    padding: 20
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    textAlign: 'center'
  },
  statusContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    marginBottom: 20
  },
  statusHeader: {
    alignItems: 'center',
    marginBottom: 24
  },
  statusTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: '#1a1a1a',
    marginTop: 16,
    textAlign: 'center'
  },
  statusSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22
  },
  benefitsContainer: {
    marginBottom: 24
  },
  benefitsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 16
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12
  },
  benefitText: {
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
    flex: 1
  },
  setupInfo: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24
  },
  setupInfoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 8
  },
  setupInfoText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4
  },
  setupButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  setupButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8
  },
  accountDetails: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  detailLabel: {
    fontSize: 16,
    color: '#666'
  },
  detailValue: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500'
  },
  statusBadge: {
    backgroundColor: '#34C759',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12
  },
  statusBadgeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600'
  },
  capabilitiesContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24
  },
  capabilitiesTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 12
  },
  capabilityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8
  },
  capabilityText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 8
  },
  secondaryButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center'
  },
  secondaryButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600'
  },
  refreshStatusButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 16
  },
  refreshStatusButtonContent: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  refreshStatusButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
    textAlign: 'center'
  },
  debugButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'center'
  },
  debugButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8
  },
  helpButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'center'
  },
  helpButtonText: {
    color: '#FF9500',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8
  }
});

export default ConnectAccountSetup; 