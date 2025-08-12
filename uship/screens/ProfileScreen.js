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

export default function ProfileScreen({ navigation }) {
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
    if (customerProfile) {
      setEditedProfile({
        username: customerProfile.username || '',
        email: customerProfile.email || '',
        phoneNumber: customerProfile.phoneNumber || '',
      });
      loadPaymentMethods();
    }
  }, [customerProfile]);

  const loadPaymentMethods = async () => {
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
      // Don't show alert for payment methods loading error - it's not critical
    } finally {
      setLoadingPaymentMethods(false);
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

  const handleLogout = async () => {
    try {
      await logout();
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (error) {
      console.error('Error logging out:', error);
      Alert.alert('Error', 'Failed to logout');
    }
  };

  const getCardBrandColor = (brand) => {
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
          name: customerProfile.username,
          metadata: {
            firebaseUid: customerProfile.firebaseUid,
            username: customerProfile.username
          }
        });
        
        stripeCustomerId = stripeCustomer.id;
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
      
      // Create payment method and attach to customer
      const paymentMethodId = await addPaymentMethod(stripeCustomerId, cardForm);
      
      // Reload payment methods
      await loadPaymentMethods();
      
      // Close modal and reset form
      setShowAddPaymentModal(false);
      setCardForm({ complete: false });
      
      Alert.alert('Success', 'Payment method added successfully');
    } catch (error) {
      console.error('Error adding payment method:', error);
      Alert.alert('Error', 'Failed to add payment method');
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

  return (
    <View style={styles.container}>
    <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#007AFF"
            colors={["#007AFF"]}
          />
        }
      >
      <ScreenHeader
        title="Profile"
        icon="person"
        showBackground
      />
        {/* Profile Info Section */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.sectionHeader}
            onPress={() => setEditMode(!editMode)}
          >
            <View style={styles.headerLeft}>
              <Ionicons name="person-outline" size={24} color="#007AFF" />
              <Text style={styles.sectionTitle}>Profile Information</Text>
            </View>
            <Ionicons
              name={editMode ? "checkmark-circle" : "pencil"}
              size={24}
              color="#666"
            />
          </TouchableOpacity>

          <View style={[
            styles.profileInfo,
            {
              opacity: editMode ? 1 : 0.5,
              transform: editMode ? [{ translateY: 0 }] : [{ translateY: -20 }],
            }
          ]}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Username</Text>
              <TextInput
                style={styles.infoValue}
                value={editedProfile.username}
                onChangeText={(text) => setEditedProfile({ ...editedProfile, username: text })}
                editable={editMode}
              />
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Email</Text>
              <TextInput
                style={styles.infoValue}
                value={editedProfile.email}
                onChangeText={(text) => setEditedProfile({ ...editedProfile, email: text })}
                editable={editMode}
              />
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Phone</Text>
              <TextInput
                style={styles.infoValue}
                value={editedProfile.phoneNumber}
                onChangeText={(text) => setEditedProfile({ ...editedProfile, phoneNumber: text })}
                editable={editMode}
              />
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Address</Text>
              <Text style={styles.infoValue}>
                {customerProfile?.address?.street ?
                  `${customerProfile.address.street}, ${customerProfile.address.city}, ${customerProfile.address.state} ${customerProfile.address.zipCode}` :
                  'Not set'}
              </Text>
            </View>

            {editMode && (
              <TouchableOpacity
                style={styles.saveButton}
                onPress={handleSaveProfile}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Payment Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="card-outline" size={24} color="#007AFF" />
            <Text style={styles.sectionTitle}>Payment Information</Text>
          </View>

          <View style={styles.paymentInfo}>
            {loadingPaymentMethods ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#007AFF" />
                <Text style={styles.loadingText}>Loading payment methods...</Text>
      </View>
            ) : (
              <View style={styles.savedCardsContainer}>
                {paymentMethods.map((card) => (
                  <View key={card.id} style={[
                    styles.cardItem,
                    card.isDefault && styles.defaultCardItem
                  ]}>
                    <View style={styles.cardInfo}>
            <Ionicons
                        name="card-outline"
                        size={24}
                        color={getCardBrandColor(card.brand)}
                      />
                      <View style={styles.cardDetails}>
                        <View style={styles.cardHeader}>
                          <Text style={styles.cardBrand}>
                            {card.brand.toUpperCase()} •••• {card.last4}
            </Text>
          </View>
                        <Text style={styles.cardExpiry}>
                          Expires {card.expMonth.toString().padStart(2, '0')}/{card.expYear}
            </Text>
        </View>
        </View>
                    <View style={styles.cardActions}>
                      {card.isDefault ? (
                        <View style={styles.defaultStatus}>
                          <Ionicons name="checkmark-circle" size={20} color="#28a745" />
                          <Text style={styles.defaultStatusText}>Default Card</Text>
        </View>
                      ) : (
          <TouchableOpacity
                          style={styles.setDefaultButton}
                          onPress={() => handleSetDefaultCard(card.id)}
                        >
                          <Text style={styles.setDefaultButtonText}>Set as Default</Text>
              </TouchableOpacity>
            )}
              <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={() => handleDeleteCard(card.id)}
              >
                        <Ionicons name="trash-outline" size={20} color="#dc3545" />
              </TouchableOpacity>
                </View>
                  </View>
                ))}

                    <TouchableOpacity
                  style={styles.addCardButton}
                  onPress={() => setShowAddPaymentModal(true)}
                >
                  <Ionicons name="add-circle-outline" size={24} color="#007AFF" />
                  <Text style={styles.addCardButtonText}>Add New Card</Text>
                  </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* Logout Section */}
        <View style={styles.section}>
            <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
              >
            <Ionicons name="log-out-outline" size={20} color="#dc3545" />
            <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>
          </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editMode}
        animationType="slide"
        transparent={true}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditMode(false)}>
                <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

            <ScrollView style={styles.modalScrollContent}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Username</Text>
                <TextInput
                  style={styles.input}
                  value={editedProfile.username}
                  onChangeText={(text) => setEditedProfile({ ...editedProfile, username: text })}
                  placeholder="Enter username"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={editedProfile.email}
                  onChangeText={(text) => setEditedProfile({ ...editedProfile, email: text })}
                  placeholder="Enter email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  value={editedProfile.phoneNumber}
                  onChangeText={(text) => setEditedProfile({ ...editedProfile, phoneNumber: text })}
                  placeholder="Enter phone number"
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Street Address</Text>
                <TextInput
                  style={styles.input}
                  value={customerProfile?.address?.street || ''}
                  onChangeText={(text) => setEditedProfile({
                    ...editedProfile,
                    address: { ...customerProfile?.address, street: text }
                  })}
                  placeholder="Enter street address"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>City</Text>
                <TextInput
                  style={styles.input}
                  value={customerProfile?.address?.city || ''}
                  onChangeText={(text) => setEditedProfile({
                    ...editedProfile,
                    address: { ...customerProfile?.address, city: text }
                  })}
                  placeholder="Enter city"
                />
                </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>State</Text>
                <TextInput
                  style={styles.input}
                  value={customerProfile?.address?.state || ''}
                  onChangeText={(text) => setEditedProfile({
                    ...editedProfile,
                    address: { ...customerProfile?.address, state: text }
                  })}
                  placeholder="Enter state"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>ZIP Code</Text>
                <TextInput
                  style={styles.input}
                  value={customerProfile?.address?.zipCode || ''}
                  onChangeText={(text) => setEditedProfile({
                    ...editedProfile,
                    address: { ...customerProfile?.address, zipCode: text }
                  })}
                  placeholder="Enter ZIP code"
                  keyboardType="numeric"
                />
            </View>

            <TouchableOpacity
                style={[styles.saveButton, loading && styles.saveButtonDisabled]}
              onPress={handleSaveProfile}
              disabled={loading}
            >
                {loading ? (
                  <Text style={styles.saveButtonText}>Saving...</Text>
                ) : (
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                )}
            </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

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
              <TouchableOpacity onPress={() => setShowAddPaymentModal(false)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScrollContent}>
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
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>Add Card</Text>
                )}
              </TouchableOpacity>
    </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}



const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    flex: 1,
  },
  section: {
    backgroundColor: '#fff',
    marginTop: 20,
    padding: 20,
    borderRadius: 10,
    marginHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
    paddingVertical: 5,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginLeft: 10,
  },
  profileInfo: {
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    alignItems: 'flex-start',
  },
  infoLabel: {
    fontSize: 16,
    color: '#666',
    width: 80,
    flexShrink: 0,
  },
  infoValue: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
    marginLeft: 10,
  },
  saveButton: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  paymentInfo: {
    marginBottom: 20,
  },
  paymentStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
  },
  paymentStatusText: {
    fontSize: 16,
    color: '#28a745',
    marginLeft: 10,
    fontWeight: '500',
  },
  paymentSetup: {
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
  },
  paymentSetupText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 15,
  },
  setupPaymentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
  },
  setupPaymentButtonDisabled: {
    opacity: 0.7,
  },
  setupPaymentButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  savedCardsContainer: {
    marginTop: 10,
  },
  cardItem: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  defaultCardItem: {
    borderColor: '#28a745',
    borderWidth: 2,
    backgroundColor: '#f0fff4',
  },
  cardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardDetails: {
    marginLeft: 12,
    flex: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardBrand: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  cardExpiry: {
    fontSize: 14,
    color: '#666',
  },
  defaultStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#28a745',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  defaultStatusText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 12,
    gap: 8,
  },
  setDefaultButton: {
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  setDefaultButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '500',
  },
  deleteButton: {
    padding: 8,
  },
  addCardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#007AFF',
    borderStyle: 'dashed',
    marginTop: 8,
  },
  addCardButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 10,
    color: '#666',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
  },
  modalScrollContent: {
    flexGrow: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  formGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
}); 