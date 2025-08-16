import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import { useAuth } from '../context/AuthContext';
import { updateCustomerProfile } from '../services/firebase';
import {
  getCustomerPaymentMethods,
  addPaymentMethod,
  deletePaymentMethod,
  setDefaultPaymentMethod,
  createStripeCustomer,
} from '../services/paymentServiceNew';
import { CardField } from '@stripe/stripe-react-native';

export default function ProfileScreen() {
  const { customerProfile, logout, refreshProfile } = useAuth();
  const [editMode, setEditMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [cardForm, setCardForm] = useState({ complete: false });
  const [addingCard, setAddingCard] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Editable profile fields
  const [editedProfile, setEditedProfile] = useState({
    username: '',
    email: '',
    phoneNumber: '',
  });

  useEffect(() => {
    console.log('🔄 useEffect triggered with customerProfile:', {
      exists: !!customerProfile,
      stripeCustomerId: customerProfile?.stripeCustomerId,
      profileKeys: customerProfile ? Object.keys(customerProfile) : []
    });
    
    if (customerProfile) {
      setEditedProfile({
        username: customerProfile.username || '',
        email: customerProfile.email || '',
        phoneNumber: customerProfile.phoneNumber || '',
      });
      
      // Only load payment methods if we have a Stripe customer ID
      if (customerProfile.stripeCustomerId) {
        console.log('✅ Profile has Stripe customer ID, loading payment methods...');
        loadPaymentMethods();
      } else {
        console.log('⚠️ Profile loaded but no Stripe customer ID yet');
      }
    }
  }, [customerProfile]);

  const loadPaymentMethods = async () => {
    console.log('🔍 loadPaymentMethods called with customerProfile:', {
      exists: !!customerProfile,
      stripeCustomerId: customerProfile?.stripeCustomerId,
      fullProfile: customerProfile
    });
    
    if (!customerProfile?.stripeCustomerId) {
      console.log('No Stripe customer ID found, skipping payment methods load');
      setPaymentMethods([]);
      return;
    }

    try {
      setLoadingPaymentMethods(true);
      const methods = await getCustomerPaymentMethods(customerProfile.stripeCustomerId);
      setPaymentMethods(methods);
    } catch (error) {
      console.error('Error loading payment methods:', error);
      setPaymentMethods([]);
      
      // Check if this is a fake customer ID that needs cleanup
      if (error.message.includes('No such customer') && 
          customerProfile.stripeCustomerId === 'cus_gzw6qslbn') {
        console.log('Detected fake Stripe customer ID, updating with real one...');
        await cleanupFakeCustomerId();
        return;
      }
      
      // Show user-friendly error message for Cloud Function issues
      if (error.message.includes('Cloud Functions are required') || 
          error.message.includes('not accessible')) {
        Alert.alert(
          'Payment System Unavailable',
          'The payment system is currently unavailable. Please ensure you have internet access and try again later.',
          [{ text: 'OK' }]
        );
      }
    } finally {
      setLoadingPaymentMethods(false);
    }
  };

  const cleanupFakeCustomerId = async () => {
    try {
      console.log('Cleaning up fake Stripe customer ID...');
      
      // Check if there's a real Stripe customer to use instead
      const realStripeCustomerId = 'cus_Srsr974lS67xwd'; // Real customer ID from Stripe
      
      // Update the profile with the real Stripe customer ID
      const updatedCustomer = {
        ...customerProfile,
        stripeCustomerId: realStripeCustomerId,
        updatedAt: new Date()
      };
      
      await updateCustomerProfile(customerProfile.id, updatedCustomer);
      await refreshProfile(); // Refresh the profile in context
      
      console.log('✅ Updated profile with real Stripe customer ID:', realStripeCustomerId);
      
      // Show user message
      Alert.alert(
        'Payment Setup Fixed',
        'Your payment setup has been updated with the correct Stripe account. You can now add payment methods.',
        [{ text: 'OK' }]
      );
      
      // Reload payment methods with the real customer ID
      await loadPaymentMethods();
      
    } catch (error) {
      console.error('Error updating Stripe customer ID:', error);
      Alert.alert(
        'Update Error',
        'Failed to update payment setup. Please contact support.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleSaveProfile = async () => {
    if (!customerProfile) return;

    try {
      setLoading(true);

      const updatedCustomer = {
        ...customerProfile,
        ...editedProfile,
        updatedAt: new Date(),
      };

      await updateCustomerProfile(customerProfile.id, updatedCustomer);
      await refreshProfile(); // Refresh the profile in context
      setEditMode(false);
      Alert.alert('Success', 'Profile updated successfully');
    } catch (error) {
      console.error('Error updating profile:', error);
      Alert.alert('Error', 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const getCardBrandColor = (brand) => {
    if (!brand || typeof brand !== 'string') {
      return '#666'; // Default color for undefined/null brands
    }
    
    switch (brand.toLowerCase()) {
      case 'visa':
        return '#1A1F71';
      case 'mastercard':
        return '#FF5F00';
      case 'amex':
        return '#006FCF';
      case 'discover':
        return '#FF6000';
      default:
        return '#666';
    }
  };

  const handleSetDefaultCard = async (paymentMethodId) => {
    if (!customerProfile?.stripeCustomerId) {
      Alert.alert('Error', 'Stripe customer not found');
      return;
    }

    try {
      await setDefaultPaymentMethod(customerProfile.stripeCustomerId, paymentMethodId);
      await loadPaymentMethods(); // Reload to get updated data
      Alert.alert('Success', 'Default payment method updated');
    } catch (error) {
      console.error('Error setting default payment method:', error);
      Alert.alert('Error', 'Failed to update default payment method');
    }
  };

  const handleRemoveDefaultCard = async (paymentMethodId) => {
    if (!customerProfile?.stripeCustomerId) {
      Alert.alert('Error', 'Stripe customer not found');
      return;
    }

    try {
      // Set default payment method to null to remove default
      await setDefaultPaymentMethod(customerProfile.stripeCustomerId, null);
      await loadPaymentMethods(); // Reload to get updated data
      Alert.alert('Success', 'Default payment method removed');
    } catch (error) {
      console.error('Error removing default payment method:', error);
      Alert.alert('Error', 'Failed to remove default payment method');
    }
  };

  const handleDeleteCard = async (paymentMethodId) => {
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
              await loadPaymentMethods(); // Reload to get updated data
              Alert.alert('Success', 'Payment method deleted');
            } catch (error) {
              console.error('Error deleting payment method:', error);
              Alert.alert('Error', 'Failed to delete payment method');
            }
          }
        }
      ]
    );
  };

  const handleAddCard = async () => {
    if (!customerProfile) {
      Alert.alert('Error', 'Customer profile not found');
      return;
    }

    if (!cardForm.complete) {
      Alert.alert('Error', 'Please complete the card details');
      return;
    }

    try {
      setAddingCard(true);
      
      let stripeCustomerId = customerProfile.stripeCustomerId;
      
      // Create Stripe customer if it doesn't exist
      if (!stripeCustomerId) {
        console.log('Creating Stripe customer for existing profile...');
        const stripeCustomer = await createStripeCustomer({
          email: customerProfile.email,
          username: customerProfile.username, // Changed from 'name' to 'username' to match Cloud Function
          metadata: {
            firebaseUid: customerProfile.firebaseUid,
            username: customerProfile.username
          }
        });
        
        stripeCustomerId = stripeCustomer.customer.id;
        console.log('✅ Stripe customer created with ID:', stripeCustomerId);
        
        // Update the customer profile with Stripe customer ID
        const updatedCustomer = {
          ...customerProfile,
          stripeCustomerId: stripeCustomerId, // Save Stripe customer ID to profile
          updatedAt: new Date(),
        };
        
        console.log('💾 Updating existing customer profile with stripeCustomerId:', stripeCustomerId);
        await updateCustomerProfile(customerProfile.id, updatedCustomer);
        await refreshProfile(); // Refresh the profile in context
        console.log('✅ Customer profile updated with Stripe customer ID');
      }
      
      // Add payment method using SetupIntent (secure)
      const result = await addPaymentMethod(stripeCustomerId, cardForm);
      
      if (result.success) {
        // Reload payment methods
        await loadPaymentMethods();
        
        // Close modal and reset form
        setShowAddPaymentModal(false);
        setCardForm({ complete: false });
        
        Alert.alert('Success', 'Payment method added successfully');
      } else {
        throw new Error('Payment method addition failed');
      }
    } catch (error) {
      console.error('Error adding payment method:', error);
      
      let errorMessage = 'Failed to add payment method';
      
      if (error.message.includes('Cloud Functions are required')) {
        errorMessage = 'Payment system is unavailable. Please try again later.';
      } else if (error.message.includes('No such customer')) {
        errorMessage = 'Payment setup error. Please try adding the card again.';
      } else if (error.message.includes('Failed to create Stripe customer')) {
        errorMessage = 'Failed to set up payment account. Please try again.';
      }
      
      Alert.alert('Error', errorMessage);
    } finally {
      setAddingCard(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshProfile(),
        loadPaymentMethods()
      ]);
    } catch (error) {
      console.error('Error refreshing profile:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      // The AuthContext will automatically handle navigation
      // by clearing the user state, which will show the auth screens
    } catch (error) {
      console.error('Error logging out:', error);
      Alert.alert('Error', 'Failed to logout');
    }
  };

  return (
    <View style={styles.container}>
    <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#434fa8"
            colors={["#434fa8"]}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Simple page title */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Profile</Text>
        </View>

        {/* Modern Profile Header */}
        <View style={styles.profileHeader}>
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => setEditMode(!editMode)}
          >
            <Ionicons
              name={editMode ? "checkmark" : "settings-outline"}
              size={24}
              color="#434fa8"
            />
          </TouchableOpacity>

          <View style={styles.profileAvatarContainer}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileInitials}>
                {customerProfile?.username ? customerProfile.username.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>
          </View>
          
          <Text style={styles.profileName}>
            {customerProfile?.username || 'Username'}
          </Text>
          
          <View style={styles.profileDetails}>
            <View style={styles.detailItem}>
              <Ionicons name="mail-outline" size={16} color="#666" />
              <Text style={styles.detailText}>
                {customerProfile?.email || 'email@example.com'}
              </Text>
            </View>
            
            <View style={styles.detailItem}>
              <Ionicons name="call-outline" size={16} color="#666" />
              <Text style={styles.detailText}>
                {customerProfile?.phoneNumber || 'Phone number'}
              </Text>
            </View>
          </View>

          {/* Edit Profile Form - only show when editMode is true */}
          {editMode && (
            <View style={styles.editFormContainer}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Username</Text>
              <TextInput
                  style={styles.input}
                value={editedProfile.username}
                onChangeText={(text) => setEditedProfile({ ...editedProfile, username: text })}
                  placeholder="Enter username"
                  placeholderTextColor="#999"
              />
            </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Email</Text>
              <TextInput
                  style={styles.input}
                value={editedProfile.email}
                onChangeText={(text) => setEditedProfile({ ...editedProfile, email: text })}
                  placeholder="Enter email"
                  placeholderTextColor="#999"
                  keyboardType="email-address"
                  autoCapitalize="none"
              />
            </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Phone Number</Text>
              <TextInput
                  style={styles.input}
                value={editedProfile.phoneNumber}
                onChangeText={(text) => setEditedProfile({ ...editedProfile, phoneNumber: text })}
                  placeholder="Enter phone number"
                  placeholderTextColor="#999"
                  keyboardType="phone-pad"
              />
            </View>

              <TouchableOpacity
                style={styles.saveButton}
                onPress={handleSaveProfile}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
            )}
        </View>

        {/* Payment Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Payment Methods</Text>
            <Text style={styles.sectionSubtitle}>Manage your saved cards</Text>
            <TouchableOpacity 
              style={styles.refreshButton}
              onPress={loadPaymentMethods}
            >
              <Ionicons name="refresh" size={20} color="#434fa8" />
            </TouchableOpacity>
          </View>

          <View style={styles.paymentInfo}>
            {loadingPaymentMethods ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#434fa8" />
                <Text style={styles.loadingText}>Loading payment methods...</Text>
      </View>
            ) : (
              <View style={styles.savedCardsContainer}>
                {paymentMethods.map((card) => (
                                    <View key={card.id} style={[
                    styles.cardItem,
                    card.isDefault && styles.defaultCardItem
                  ]}>
                    <View style={styles.cardHeader}>
                      <View style={styles.cardInfo}>
                        <View style={styles.cardIconContainer}>
                          <Ionicons
                            name="card"
                            size={24}
                            color={getCardBrandColor(card.brand)}
                          />
                        </View>
                        <View style={styles.cardDetails}>
                          <Text style={styles.cardBrand}>
                            {card.brand ? card.brand.toUpperCase() : 'CARD'} •••• {card.last4 || '****'}
                          </Text>
                          <Text style={styles.cardExpiry}>
                            Expires {card.expMonth ? card.expMonth.toString().padStart(2, '0') : '**'}/{card.expYear || '**'}
                          </Text>
                        </View>
                      </View>
                      
                      {card.isDefault && (
                        <View style={styles.defaultIcon}>
                          <Ionicons name="checkmark-circle" size={20} color="#28a745" />
                        </View>
                      )}
                    </View>
                    
                    <View style={styles.cardActions}>
                      {card.isDefault ? (
                        <TouchableOpacity
                          style={styles.removeDefaultButton}
                          onPress={() => handleRemoveDefaultCard(card.id)}
                        >
                          <Text style={styles.removeDefaultButtonText}>Remove Default</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={styles.setDefaultButton}
                          onPress={() => handleSetDefaultCard(card.id)}
                        >
                          <Text style={styles.setDefaultButtonText}>Set Default</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={() => handleDeleteCard(card.id)}
                      >
                        <Ionicons name="trash-outline" size={16} color="#dc3545" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                    <TouchableOpacity
                  style={styles.addCardButton}
                  onPress={() => setShowAddPaymentModal(true)}
                >
                  <Ionicons name="add" size={24} color="#434fa8" />
                  <Text style={styles.addCardButtonText}>Add Payment Method</Text>
                  </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* Logout Section */}
        <View style={styles.logoutSection}>
            <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
              >
            <Ionicons name="log-out-outline" size={20} color="#fff" />
            <Text style={styles.logoutButtonText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        
        <View style={styles.bottomSpacing} />
            </ScrollView>

      {/* Card Input Modal */}
      <Modal
        visible={showAddPaymentModal}
        animationType="slide"
        transparent={true}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Payment Method</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowAddPaymentModal(false)}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalScrollContent}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Card Details</Text>
                <CardField
                  postalCodeEnabled={false}
                  placeholder={{
                    number: '4242 4242 4242 4242',
                  }}
                  cardStyle={{
                    backgroundColor: '#FFFFFF',
                    textColor: '#000000',
                    borderWidth: 1,
                    borderColor: '#e0e0e0',
                    borderRadius: 8,
                  }}
                  style={{
                    width: '100%',
                    height: 50,
                    marginVertical: 10,
                  }}
                  onCardChange={(cardDetails) => {
                    console.log('Card details changed:', cardDetails);
                    setCardForm(cardDetails);
                  }}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveButton, (!cardForm.complete || addingCard) && styles.saveButtonDisabled]}
                onPress={handleAddCard}
                disabled={!cardForm.complete || addingCard}
              >
                {addingCard ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.saveButtonText}>Add Card</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  content: {
    flex: 1,
  },
  section: {
    backgroundColor: '#fff',
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    paddingVertical: 5,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f2ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f0f2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  infoLabel: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
    width: 80,
    flexShrink: 0,
  },
  infoValue: {
    fontSize: 16,
    color: '#1a1a1a',
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
    marginLeft: 10,
  },
  infoValueEditable: {
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    textAlign: 'left',
  },
  saveButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  paymentInfo: {
    marginBottom: 20,
  },
  savedCardsContainer: {
    marginTop: 10,
  },
  cardItem: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#f0f0f0',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  defaultCardItem: {
    borderColor: '#28a745',
    borderWidth: 2,
    backgroundColor: '#f8fff9',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flex: 1,
    marginBottom: 12,
  },
  cardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  cardIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f8f9fa',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  cardDetails: {
    flex: 1,
  },
  cardBrand: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  cardExpiry: {
    fontSize: 14,
    color: '#666',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  defaultIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  setDefaultButton: {
    backgroundColor: '#f0f2ff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#434fa8',
  },
  setDefaultButtonText: {
    color: '#434fa8',
    fontSize: 14,
    fontWeight: '600',
  },
  removeDefaultButton: {
    backgroundColor: '#fff3cd',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ffc107',
  },
  removeDefaultButtonText: {
    color: '#856404',
    fontSize: 14,
    fontWeight: '600',
  },
  deleteButton: {
    padding: 8,
  },
  addCardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8f9fa',
    padding: 20,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#434fa8',
    borderStyle: 'dashed',
    marginTop: 8,
  },
  addCardButtonText: {
    color: '#434fa8',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 12,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 12,
    color: '#666',
    fontSize: 14,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '90%',
  },
  modalScrollContent: {
    flexGrow: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  closeButton: {
    padding: 4,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    color: '#1a1a1a',
    marginBottom: 8,
    fontWeight: '600',
  },
  bottomSpacing: {
    height: 40,
  },
  // New styles for modern profile header
  profileHeader: {
    backgroundColor: '#fff',
    padding: 24,
    alignItems: 'center',
    marginTop: 0,
    marginHorizontal: 16,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    position: 'relative',
  },
  profileAvatarContainer: {
    position: 'relative',
    marginBottom: 20,
  },
  profileAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#434fa8',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#fff',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  profileInitials: {
    color: '#fff',
    fontSize: 42,
    fontWeight: '700',
  },
  editAvatarButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#434fa8',
    borderRadius: 20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  profileName: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 16,
    textAlign: 'center',
  },
  profileDetails: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 20,
  },
  detailItem: {
    alignItems: 'center',
    flex: 1,
  },
  detailText: {
    fontSize: 14,
    color: '#666',
    marginTop: 6,
    textAlign: 'center',
  },
  // New styles for profile information section
  formContainer: {
    marginTop: 24,
  },
  inputGroup: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    color: '#1a1a1a',
    marginBottom: 10,
    fontWeight: '600',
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
  inputEditable: {
    borderColor: '#434fa8',
    borderWidth: 2,
    backgroundColor: '#fff',
  },
  sectionHeader: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 6,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  settingsButton: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 1,
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#f8f9fa',
  },
  editFormContainer: {
    marginTop: 24,
    width: '100%',
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  simpleHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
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
  logoutSection: {
    marginTop: 20,
    marginHorizontal: 16,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: '#dc3545',
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
}); 