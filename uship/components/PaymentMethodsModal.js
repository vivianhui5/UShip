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
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StripeProvider, CardField, useStripe } from '@stripe/stripe-react-native';
import { 
  createSetupIntent, 
  getUserPaymentMethods, 
  deletePaymentMethod, 
  getStripeConfig,
  getConnectAccountStatus,
  clearUserPaymentData,
  setupCompletePaymentAccount,
  testStripeConnection,
  checkStripeBalance,
  addTestFunds
} from '../services/paymentService';
import ConnectAccountSetup from './ConnectAccountSetup';

const PaymentMethodsModal = ({ visible, onClose, currentUser }) => {
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddCard, setShowAddCard] = useState(false);
  const [addingCard, setAddingCard] = useState(false);
  const [cardDetails, setCardDetails] = useState(null);
  const [stripeConfig, setStripeConfig] = useState(null);
  const [showConnectSetup, setShowConnectSetup] = useState(false);
  const [connectAccountStatus, setConnectAccountStatus] = useState(null);

  useEffect(() => {
    if (visible && currentUser) {
      loadPaymentMethods();
      checkConnectAccountStatus();
      setStripeConfig(getStripeConfig());
    }
  }, [visible, currentUser]);

  const loadPaymentMethods = async () => {
    if (!currentUser) return;
    
    setLoading(true);
    try {
      const methods = await getUserPaymentMethods(currentUser.id);
      setPaymentMethods(methods);
    } catch (error) {
      console.error('Error loading payment methods:', error);
      Alert.alert('Error', 'Failed to load payment methods');
    }
    setLoading(false);
  };

  const checkConnectAccountStatus = async () => {
    if (!currentUser) return;
    
    try {
      const status = await getConnectAccountStatus(currentUser.id);
      setConnectAccountStatus(status);
    } catch (error) {
      console.error('Error checking Connect account status:', error);
    }
  };

  const handleDeletePaymentMethod = (paymentMethodId) => {
    Alert.alert(
      'Delete Payment Method',
      'Are you sure you want to delete this payment method?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePaymentMethod(paymentMethodId);
              await loadPaymentMethods(); // Refresh the list
              Alert.alert('Success', 'Payment method deleted successfully');
            } catch (error) {
              console.error('Error deleting payment method:', error);
              Alert.alert('Error', 'Failed to delete payment method');
            }
          }
        }
      ]
    );
  };

  const handleClose = () => {
    setShowAddCard(false);
    setCardDetails(null);
    setShowConnectSetup(false);
    onClose();
  };

  const handleConnectSetupClose = () => {
    setShowConnectSetup(false);
    checkConnectAccountStatus(); // Refresh status after setup
  };

  const handleClearPaymentData = async () => {
    Alert.alert(
      'Clear Payment Data',
      'This will clear all stored payment data for testing purposes. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearUserPaymentData(currentUser.id);
              setPaymentMethods([]);
              setConnectAccountStatus(null);
              Alert.alert('Success', 'Payment data cleared. You can now set up payments fresh.');
            } catch (error) {
              Alert.alert('Error', 'Failed to clear payment data');
            }
          }
        }
      ]
    );
  };

  const handleOpenConnectSetup = () => {
    console.log('🔵 Complete Setup button clicked!');
    console.log('🔵 Closing PaymentMethodsModal to avoid modal conflict...');
    
    // Close this modal first to avoid modal-inside-modal issues
    onClose();
    
    // Then open ConnectAccountSetup modal after a brief delay
    setTimeout(() => {
      console.log('🔵 Opening ConnectAccountSetup modal...');
      setShowConnectSetup(true);
    }, 300);
  };

  const handleSetupCompleteAccount = async () => {
    setLoading(true);
    try {
      console.log('Setting up complete payment account...');
      
      const result = await setupCompletePaymentAccount(currentUser.id, currentUser);
      
      console.log('Complete account setup result:', result);
      
      // Refresh data after setup
      await Promise.all([
        loadPaymentMethods(),
        checkConnectAccountStatus()
      ]);
      
      Alert.alert(
        'Account Setup Started',
        'Your payment account has been created! You can now add payment methods and will be able to receive payments once you complete the verification process.',
        [{ text: 'OK' }]
      );
      
    } catch (error) {
      console.error('Error setting up complete account:', error);
      Alert.alert('Error', `Failed to setup payment account: ${error.message}`);
    }
    setLoading(false);
  };

  const handleTestStripeConnection = async () => {
    setLoading(true);
    try {
      console.log('🔵 Testing Stripe API connection...');
      
      const result = await testStripeConnection();
      
      if (result.success) {
        Alert.alert(
          'Stripe Connection Test',
          '✅ SUCCESS! Stripe API is working correctly.\n\nNow try setting up a payment account to see if Connect accounts are created properly.',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert(
          'Stripe Connection Test',
          `❌ FAILED! Stripe API connection failed:\n\n${result.error}\n\nThis explains why Connect accounts aren't showing up in your dashboard.`,
          [{ text: 'OK' }]
        );
      }
      
    } catch (error) {
      console.error('Error testing Stripe connection:', error);
      Alert.alert(
        'Stripe Connection Test',
        `❌ ERROR! Test failed:\n\n${error.message}`,
        [{ text: 'OK' }]
      );
    }
    setLoading(false);
  };

  const handleCheckStripeBalance = async () => {
    setLoading(true);
    try {
      console.log('💰 Checking Stripe account balance...');
      
      const result = await checkStripeBalance();
      
      Alert.alert(
        '💰 Stripe Account Balance',
        `Available USD: $${result.availableUSD.toFixed(2)}\n\n${result.sufficientFunds ? '✅ Sufficient funds for transfers' : '⚠️ Low balance - add test funds to make transfers'}\n\nCheck console for detailed balance breakdown.`,
        [
          { text: 'OK' },
          ...(result.sufficientFunds ? [] : [{ text: 'Add Test Funds', onPress: () => handleAddTestFunds() }])
        ]
      );
      
    } catch (error) {
      console.error('Error checking Stripe balance:', error);
      Alert.alert(
        'Balance Check Error',
        `❌ Failed to check balance:\n\n${error.message}`,
        [{ text: 'OK' }]
      );
    }
    setLoading(false);
  };

  const handleAddTestFunds = async (amount = 50) => {
    setLoading(true);
    try {
      console.log(`💳 Adding $${amount} test funds...`);
      
      const result = await addTestFunds(amount);
      
      Alert.alert(
        '💰 Test Funds Added',
        `✅ Successfully added $${amount} to your Stripe account!\n\n${result.newBalance ? `New balance: $${result.newBalance.toFixed(2)}` : 'Funds should now be available for transfers.'}\n\nYou can now try making transfers to Connect accounts.`,
        [{ text: 'Great!' }]
      );
      
    } catch (error) {
      console.error('Error adding test funds:', error);
      
      Alert.alert(
        'Add Funds Error',
        `❌ Failed to add test funds:\n\n${error.message}\n\n💡 Alternative: Go to your Stripe Dashboard → Balance → Add funds manually using test card 4000000000000077`,
        [{ text: 'OK' }]
      );
    }
    setLoading(false);
  };

  const getCardBrandIcon = (brand) => {
    switch (brand?.toLowerCase()) {
      case 'visa':
        return 'card-outline';
      case 'mastercard':
        return 'card-outline';
      case 'amex':
        return 'card-outline';
      case 'discover':
        return 'card-outline';
      default:
        return 'card-outline';
    }
  };

  const getCardBrandColor = (brand) => {
    switch (brand?.toLowerCase()) {
      case 'visa':
        return '#1A1F71';
      case 'mastercard':
        return '#EB001B';
      case 'amex':
        return '#006FCF';
      case 'discover':
        return '#FF6000';
      default:
        return '#666';
    }
  };

  const renderPaymentMethod = (method) => (
    <View key={method.id} style={styles.paymentMethodCard}>
      <View style={styles.cardInfo}>
        <Ionicons 
          name={getCardBrandIcon(method.card.brand)} 
          size={24} 
          color={getCardBrandColor(method.card.brand)} 
        />
        <View style={styles.cardDetails}>
          <Text style={styles.cardBrand}>
            {method.card.brand.toUpperCase()} •••• {method.card.last4}
          </Text>
          <Text style={styles.cardExpiry}>
            Expires {method.card.exp_month.toString().padStart(2, '0')}/{method.card.exp_year}
          </Text>
        </View>
      </View>
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => handleDeletePaymentMethod(method.id)}
      >
        <Ionicons name="trash-outline" size={20} color="#FF3B30" />
      </TouchableOpacity>
    </View>
  );

  if (!stripeConfig) {
    return null;
  }

  return (
    <>
      <StripeProvider publishableKey={stripeConfig.publishableKey}>
        <Modal
          visible={visible}
          animationType="slide"
          transparent={false}
          onRequestClose={handleClose}
        >
          <KeyboardAvoidingView 
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.header}>
              <TouchableOpacity style={styles.backButton} onPress={handleClose}>
                <Ionicons name="arrow-back" size={24} color="#007AFF" />
              </TouchableOpacity>
              <Text style={styles.title}>Payment Setup</Text>
              <View style={styles.debugButtons}>
                <TouchableOpacity style={styles.debugButton} onPress={handleTestStripeConnection}>
                  <Ionicons name="wifi-outline" size={18} color="#007AFF" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.debugButton} onPress={handleCheckStripeBalance}>
                  <Ionicons name="wallet-outline" size={18} color="#34C759" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.debugButton} onPress={() => handleAddTestFunds(50)}>
                  <Ionicons name="add-circle-outline" size={18} color="#FF9500" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.debugButton} onPress={handleClearPaymentData}>
                  <Ionicons name="refresh-outline" size={18} color="#FF3B30" />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={styles.content}>
              {/* Overview Section */}
              <View style={styles.overviewSection}>
                <View style={styles.overviewHeader}>
                  <Ionicons name="wallet-outline" size={32} color="#007AFF" />
                  <Text style={styles.overviewTitle}>Payment Account Setup</Text>
                </View>
                <Text style={styles.overviewSubtitle}>
                  Every user needs a complete payment account to both pay for deliveries and receive payments when delivering packages.
                </Text>
                
                {/* Show setup button if user doesn't have complete setup */}
                {(!connectAccountStatus?.hasAccount && paymentMethods.length === 0) && (
                  <TouchableOpacity
                    style={styles.primarySetupButton}
                    onPress={handleSetupCompleteAccount}
                    disabled={loading}
                  >
                    {loading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="card-outline" size={20} color="#fff" />
                        <Text style={styles.primarySetupButtonText}>Setup Payment Account</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>

              {/* Payment Account Setup Section */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="business-outline" size={24} color="#34C759" />
                  <Text style={styles.sectionTitle}>Payment Account</Text>
                </View>
                
                {connectAccountStatus ? (
                  <>
                    {connectAccountStatus.hasAccount && !connectAccountStatus.requiresOnboarding ? (
                      <View style={styles.statusCard}>
                        <View style={styles.statusInfo}>
                          <Ionicons name="checkmark-circle" size={24} color="#34C759" />
                          <View style={styles.statusText}>
                            <Text style={styles.statusTitle}>Account Active</Text>
                            <Text style={styles.statusSubtitle}>Ready to pay and receive payments</Text>
                          </View>
                        </View>
                        
                        <TouchableOpacity
                          style={styles.manageButton}
                          onPress={handleOpenConnectSetup}
                        >
                          <Text style={styles.manageButtonText}>Manage</Text>
                          <Ionicons name="chevron-forward" size={16} color="#007AFF" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.statusCard}>
                        <View style={styles.statusInfo}>
                          <Ionicons name="alert-circle-outline" size={24} color="#FF9500" />
                          <View style={styles.statusText}>
                            <Text style={styles.statusTitle}>Setup Required</Text>
                            <Text style={styles.statusSubtitle}>Complete your payment account setup</Text>
                          </View>
                        </View>
                        
                        <TouchableOpacity
                          style={styles.setupButton}
                          onPress={handleOpenConnectSetup}
                        >
                          <Text style={styles.setupButtonText}>Complete Setup</Text>
                          <Ionicons name="arrow-forward" size={16} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                ) : (
                  <View style={styles.statusCard}>
                    <View style={styles.statusInfo}>
                      <Ionicons name="card-outline" size={24} color="#666" />
                      <View style={styles.statusText}>
                        <Text style={styles.statusTitle}>Get Started</Text>
                        <Text style={styles.statusSubtitle}>Set up your payment account</Text>
                      </View>
                    </View>
                    
                    <TouchableOpacity
                      style={styles.setupButton}
                      onPress={handleOpenConnectSetup}
                    >
                      <Text style={styles.setupButtonText}>Start Setup</Text>
                      <Ionicons name="arrow-forward" size={16} color="#fff" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Payment Methods Section */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="card-outline" size={24} color="#007AFF" />
                  <Text style={styles.sectionTitle}>Payment Methods</Text>
                </View>
                <Text style={styles.sectionDescription}>
                  Add cards to pay for delivery services
                </Text>

                {loading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#007AFF" />
                    <Text style={styles.loadingText}>Loading payment methods...</Text>
                  </View>
                ) : (
                  <>
                    {paymentMethods.length === 0 ? (
                      <View style={styles.emptyContainer}>
                        <Ionicons name="card-outline" size={48} color="#ccc" />
                        <Text style={styles.emptyTitle}>No Payment Methods</Text>
                        <Text style={styles.emptySubtitle}>
                          Add a payment method to make payments easier
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.paymentMethodsList}>
                        {paymentMethods.map(renderPaymentMethod)}
                      </View>
                    )}

                    {!showAddCard ? (
                      <TouchableOpacity
                        style={styles.addButton}
                        onPress={() => setShowAddCard(true)}
                      >
                        <Ionicons name="add-circle-outline" size={24} color="#007AFF" />
                        <Text style={styles.addButtonText}>Add New Payment Method</Text>
                      </TouchableOpacity>
                    ) : (
                      <AddCardForm
                        currentUser={currentUser}
                        onSuccess={() => {
                          setShowAddCard(false);
                          loadPaymentMethods();
                        }}
                        onCancel={() => setShowAddCard(false)}
                      />
                    )}
                  </>
                )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      </StripeProvider>

      {/* Connect Account Setup Modal - Rendered separately to avoid modal conflicts */}
      <ConnectAccountSetup
        visible={showConnectSetup}
        onClose={handleConnectSetupClose}
        currentUser={currentUser}
      />
    </>
  );
};

const AddCardForm = ({ currentUser, onSuccess, onCancel }) => {
  const { confirmSetupIntent } = useStripe();
  const [cardDetails, setCardDetails] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleAddCard = async () => {
    if (!cardDetails?.complete) {
      Alert.alert('Error', 'Please enter complete card details');
      return;
    }

    setLoading(true);
    try {
      console.log('Creating setup intent for user:', currentUser.id);
      
      // Create setup intent
      const { clientSecret, customerId } = await createSetupIntent(currentUser.id, currentUser);
      
      console.log('Setup intent created with client secret:', clientSecret);
      console.log('Customer ID:', customerId);

      if (!clientSecret) {
        throw new Error('No client secret received from setup intent');
      }

      // Confirm setup intent with card details
      const { error, setupIntent } = await confirmSetupIntent(clientSecret, {
        paymentMethodType: 'Card',
      });

      console.log('Setup intent confirmation result:', { error, setupIntent });

      if (error) {
        console.error('Setup intent confirmation error:', error);
        Alert.alert('Error', `Payment setup failed: ${error.message}`);
      } else if (setupIntent) {
        console.log('Setup intent confirmed successfully:', setupIntent.id);
        Alert.alert(
          'Success!',
          'Your payment method has been added successfully.',
          [{ text: 'OK', onPress: onSuccess }]
        );
      } else {
        console.error('No setup intent returned');
        Alert.alert('Error', 'Payment setup completed but no confirmation received');
      }
    } catch (error) {
      console.error('Error adding payment method:', error);
      Alert.alert('Error', `Failed to add payment method: ${error.message}`);
    }
    setLoading(false);
  };

  return (
    <View style={styles.addCardContainer}>
      <Text style={styles.sectionTitle}>Add New Card</Text>
      
      <View style={styles.cardFieldContainer}>
        <CardField
          postalCodeEnabled={true}
          placeholders={{
            number: '4242 4242 4242 4242',
          }}
          cardStyle={styles.cardField}
          style={styles.cardFieldWrapper}
          onCardChange={(details) => {
            console.log('Card details changed:', details);
            setCardDetails(details);
          }}
        />
      </View>

      <View style={styles.addCardActions}>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={onCancel}
          disabled={loading}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.saveButton, loading && styles.saveButtonDisabled]}
          onPress={handleAddCard}
          disabled={loading || !cardDetails?.complete}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Add Card</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.securityNote}>
        <Ionicons name="shield-checkmark-outline" size={16} color="#28a745" />
        <Text style={styles.securityText}>
          Your payment information is encrypted and secure
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  backButton: {
    padding: 5,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#333',
  },
  debugButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  debugButton: {
    padding: 5,
  },
  headerSpacer: {
    width: 34,
  },
  content: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  overviewSection: {
    backgroundColor: '#fff',
    padding: 24,
    marginBottom: 16,
  },
  overviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  overviewTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#1a1a1a',
    marginLeft: 12,
  },
  overviewSubtitle: {
    fontSize: 16,
    color: '#666',
    lineHeight: 24,
  },
  section: {
    backgroundColor: '#fff',
    marginBottom: 16,
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1a1a1a',
    marginLeft: 12,
  },
  sectionDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
    marginLeft: 36,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  statusInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  statusText: {
    marginLeft: 12,
    flex: 1,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 2,
  },
  statusSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  manageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f8ff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  manageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
    marginRight: 4,
  },
  setupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  setupButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
    marginRight: 4,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
    marginTop: 10,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginTop: 12,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  paymentMethodsList: {
    marginBottom: 20,
  },
  paymentMethodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  cardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  cardDetails: {
    marginLeft: 12,
  },
  cardBrand: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  cardExpiry: {
    fontSize: 14,
    color: '#666',
  },
  deleteButton: {
    padding: 8,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f8ff',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#007AFF',
    borderStyle: 'dashed',
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    marginLeft: 8,
  },
  addCardContainer: {
    backgroundColor: '#f8f9fa',
    padding: 20,
    borderRadius: 12,
    marginTop: 20,
  },
  cardFieldContainer: {
    marginBottom: 20,
  },
  cardFieldWrapper: {
    height: 50,
  },
  cardField: {
    backgroundColor: '#fff',
    textColor: '#333',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  addCardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  cancelButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    marginRight: 8,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    textAlign: 'center',
  },
  saveButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#007AFF',
    marginLeft: 8,
  },
  saveButtonDisabled: {
    backgroundColor: '#ccc',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  securityText: {
    fontSize: 12,
    color: '#28a745',
    marginLeft: 4,
  },
  primarySetupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
  },
  primarySetupButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginLeft: 8,
  },
});

export default PaymentMethodsModal; 