import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert, 
  ScrollView, 
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ActivityIndicator,
  Animated
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ScreenHeader from '../components/ScreenHeader';
import { createStripeCustomer, getCustomerPaymentMethods, savePaymentMethod, setDefaultPaymentMethod, deletePaymentMethod } from '../services/stripeService';
import { CardField, useStripe } from '@stripe/stripe-react-native';

const getCardBrandColor = (brand) => {
  switch (brand.toLowerCase()) {
    case 'visa':
      return '#1A1F71';
    case 'mastercard':
      return '#EB001B';
    case 'amex':
      return '#2E77BB';
    case 'discover':
      return '#FF6000';
    default:
      return '#666666';
  }
};

export default function ProfileScreen({ currentCustomer, onLogout, updateCustomer, navigation }) {
  // Edit profile modal states
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    username: '',
    email: '',
    phoneNumber: '',
    address: {
      street: '',
      city: '',
      state: '',
      zipCode: '',
      coordinates: {
        latitude: 0,
        longitude: 0
          }
        }
      });
  const [refreshing, setRefreshing] = useState(false);
  const [settingUpPayment, setSettingUpPayment] = useState(false);
  const [savedCards, setSavedCards] = useState([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [showCardModal, setShowCardModal] = useState(false);
  const [cardForm, setCardForm] = useState({ complete: false });
  const [addingCard, setAddingCard] = useState(false);
  const { createToken, createPaymentMethod } = useStripe();

  // Change default expanded state to false
  const [isProfileExpanded, setIsProfileExpanded] = useState(false);
  // Start with height at 0 since it's closed by default
  const [profileHeight] = useState(new Animated.Value(0));

  useEffect(() => {
    if (currentCustomer) {
      setProfileForm({
        username: currentCustomer.username || '',
        email: currentCustomer.email || '',
        phoneNumber: currentCustomer.phoneNumber || '',
        address: currentCustomer.address || {
          street: '',
          city: '',
          state: '',
          zipCode: '',
          coordinates: {
            latitude: 0,
            longitude: 0
          }
        }
      });
    }
    if (currentCustomer?.stripeCustomerId) {
      loadSavedCards();
    }
  }, [currentCustomer]);

  const handleEditProfile = () => {
    setProfileForm({
      username: currentCustomer.username || '',
      email: currentCustomer.email || '',
      phoneNumber: currentCustomer.phoneNumber || '',
      address: currentCustomer.address || {
        street: '',
        city: '',
        state: '',
        zipCode: '',
        coordinates: {
          latitude: 0,
          longitude: 0
        }
      }
    });
    setShowEditProfileModal(true);
  };

  const handleSaveProfile = async () => {
    if (!profileForm.username || !profileForm.email) {
      Alert.alert('Error', 'Username and email are required');
      return;
    }

    setEditingProfile(true);
    
    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc } = await import('firebase/firestore');

      // Update in Firestore
      await updateDoc(doc(db, 'customers', currentCustomer.id), {
        username: profileForm.username,
        email: profileForm.email,
        phoneNumber: profileForm.phoneNumber || '',
        address: {
          street: profileForm.address.street || '',
          city: profileForm.address.city || '',
          state: profileForm.address.state || '',
          zipCode: profileForm.address.zipCode || '',
          coordinates: profileForm.address.coordinates || {
            latitude: 0,
            longitude: 0
          }
        },
        updatedAt: new Date()
      });

      // Update local storage
      const updatedCustomer = {
        ...currentCustomer,
        username: profileForm.username,
        email: profileForm.email,
        phoneNumber: profileForm.phoneNumber || '',
        address: {
          street: profileForm.address.street || '',
          city: profileForm.address.city || '',
          state: profileForm.address.state || '',
          zipCode: profileForm.address.zipCode || '',
          coordinates: profileForm.address.coordinates || {
            latitude: 0,
            longitude: 0
          }
        }
      };
      
      await AsyncStorage.setItem('currentCustomer', JSON.stringify(updatedCustomer));
      updateCustomer(updatedCustomer);

      Alert.alert('Success', 'Profile updated successfully');
      setShowEditProfileModal(false);
            } catch (error) {
      console.error('Error updating profile:', error);
      Alert.alert('Error', 'Failed to update profile. Please try again.');
            } finally {
      setEditingProfile(false);
    }
  };

  const closeEditProfileModal = () => {
    setShowEditProfileModal(false);
    setProfileForm({
      username: '',
      email: '',
      phoneNumber: '',
      address: {
        street: '',
        city: '',
        state: '',
        zipCode: '',
        coordinates: {
          latitude: 0,
          longitude: 0
        }
      }
    });
  };

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      // Refresh profile data if needed
      const userDataString = await AsyncStorage.getItem('currentCustomer');
      if (userDataString) {
        const userData = JSON.parse(userDataString);
        updateCustomer(userData);
      }
    } catch (error) {
      console.error('Error refreshing profile:', error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleSetupPayment = async () => {
    if (currentCustomer.stripeCustomerId) {
      setShowCardModal(true);
      return;
    }

    setSettingUpPayment(true);
    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc } = await import('firebase/firestore');

      // Create Stripe customer
      const stripeCustomer = await createStripeCustomer({
        email: currentCustomer.email,
        name: currentCustomer.username,
        metadata: {
          firebaseUid: currentCustomer.id
        }
      });

      // Update Firestore with Stripe customer ID
      await updateDoc(doc(db, 'customers', currentCustomer.id), {
        stripeCustomerId: stripeCustomer.id,
        updatedAt: new Date()
      });

      // Update local storage
      const updatedCustomer = {
        ...currentCustomer,
        stripeCustomerId: stripeCustomer.id
      };
      
      await AsyncStorage.setItem('currentCustomer', JSON.stringify(updatedCustomer));
      updateCustomer(updatedCustomer);

      // Show card input modal
      setShowCardModal(true);
    } catch (error) {
      console.error('Error setting up payment:', error);
      Alert.alert('Error', 'Failed to set up payment. Please try again.');
    } finally {
      setSettingUpPayment(false);
    }
  };

  const handleAddCard = async () => {
    if (!cardForm.complete) {
      Alert.alert('Error', 'Please fill in all card details');
      return;
    }

    setAddingCard(true);
    try {
      // Create payment method using Elements
      const { error, paymentMethod } = await createPaymentMethod({
        paymentMethodType: 'Card',
        paymentMethodData: {
          billingDetails: {
            email: currentCustomer.email,
            name: currentCustomer.username
          }
        }
      });

      if (error) {
        console.error('Payment method creation error:', error);
        throw new Error(error.message);
      }

      if (!paymentMethod) {
        throw new Error('No payment method returned');
      }

      console.log('Payment method created:', paymentMethod);

      // Attach payment method to customer
      const result = await savePaymentMethod(currentCustomer.stripeCustomerId, paymentMethod.id);

      // Refresh saved cards
      await loadSavedCards();
      
      Alert.alert('Success', 'Card added successfully!');
      setShowCardModal(false);
      setCardForm({ complete: false });
    } catch (error) {
      console.error('Error adding card:', error);
      Alert.alert('Error', error.message || 'Failed to add card. Please try again.');
    } finally {
      setAddingCard(false);
    }
  };

  const loadSavedCards = async () => {
    if (!currentCustomer?.stripeCustomerId) return;
    
    setLoadingCards(true);
    try {
      const cards = await getCustomerPaymentMethods(currentCustomer.stripeCustomerId);
      setSavedCards(cards);
    } catch (error) {
      console.error('Error loading saved cards:', error);
    }
    setLoadingCards(false);
  };

  const handleSetDefaultCard = async (cardId) => {
    try {
      await setDefaultPaymentMethod(currentCustomer.stripeCustomerId, cardId);
      await loadSavedCards(); // Refresh the card list
      Alert.alert('Success', 'Default card updated successfully');
    } catch (error) {
      console.error('Error setting default card:', error);
      Alert.alert('Error', 'Failed to update default card. Please try again.');
    }
  };

  const handleDeleteCard = async (cardId) => {
      Alert.alert(
      'Delete Card',
      'Are you sure you want to delete this card?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePaymentMethod(cardId);
              await loadSavedCards(); // Refresh the card list
              Alert.alert('Success', 'Card deleted successfully');
            } catch (error) {
              console.error('Error deleting card:', error);
              Alert.alert('Error', 'Failed to delete card. Please try again.');
            }
            }
          }
        ]
      );
  };

  // Modify animation function for smoother transition
  const toggleProfileSection = () => {
    const toValue = isProfileExpanded ? 0 : 1;
    setIsProfileExpanded(!isProfileExpanded);
    
    Animated.timing(profileHeight, {
      toValue,
      duration: 300,
      useNativeDriver: false
    }).start();
  };

  const renderPaymentSection = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name="card-outline" size={24} color="#007AFF" />
        <Text style={styles.sectionTitle}>Payment Information</Text>
      </View>

      <View style={styles.paymentInfo}>
        {currentCustomer?.stripeCustomerId ? (
          <>
            {loadingCards ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#007AFF" />
                <Text style={styles.loadingText}>Loading payment methods...</Text>
      </View>
            ) : (
              <View style={styles.savedCardsContainer}>
                {savedCards.map((card) => (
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
                  onPress={() => setShowCardModal(true)}
                >
                  <Ionicons name="add-circle-outline" size={24} color="#007AFF" />
                  <Text style={styles.addCardButtonText}>Add New Card</Text>
                  </TouchableOpacity>
              </View>
            )}
          </>
        ) : (
          <View style={styles.paymentSetup}>
            <Text style={styles.paymentSetupText}>
              Set up your payment method to start shipping packages
        </Text>
          <TouchableOpacity
              style={[styles.setupPaymentButton, settingUpPayment && styles.setupPaymentButtonDisabled]}
              onPress={handleSetupPayment}
              disabled={settingUpPayment}
            >
              {settingUpPayment ? (
                <Text style={styles.setupPaymentButtonText}>Setting up...</Text>
              ) : (
                <>
                  <Ionicons name="card-outline" size={20} color="#fff" />
                  <Text style={styles.setupPaymentButtonText}>Set Up Payment</Text>
                </>
              )}
          </TouchableOpacity>
        </View>
        )}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader 
        title="Profile" 
        icon="person"
        showBackground
      />

    <ScrollView 
        style={styles.content}
      refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#007AFF']}
            tintColor="#007AFF"
          />
        }
      >
        {/* Profile Info Section */}
        <View style={styles.section}>
          <TouchableOpacity 
            style={styles.sectionHeader}
            onPress={toggleProfileSection}
          >
            <View style={styles.headerLeft}>
              <Ionicons name="person-outline" size={24} color="#007AFF" />
              <Text style={styles.sectionTitle}>Profile Information</Text>
            </View>
            <Ionicons 
              name={isProfileExpanded ? "chevron-up" : "chevron-down"} 
              size={24} 
              color="#666" 
            />
          </TouchableOpacity>

          <Animated.View style={[
            styles.profileInfo,
            {
              maxHeight: profileHeight.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1000]
              }),
              opacity: profileHeight.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, 0, 1]
              }),
              marginBottom: profileHeight.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 20]
              }),
              transform: [{
                translateY: profileHeight.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-20, 0]
                })
              }]
            }
          ]}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Username</Text>
              <Text style={styles.infoValue}>{currentCustomer?.username || 'Not set'}</Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue}>{currentCustomer?.email || 'Not set'}</Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Phone</Text>
              <Text style={styles.infoValue}>{currentCustomer?.phoneNumber || 'Not set'}</Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Address</Text>
              <Text style={styles.infoValue}>
                {currentCustomer?.address?.street ? 
                  `${currentCustomer.address.street}, ${currentCustomer.address.city}, ${currentCustomer.address.state} ${currentCustomer.address.zipCode}` : 
                  'Not set'}
              </Text>
            </View>
            
            <TouchableOpacity
              style={styles.editButton}
              onPress={handleEditProfile}
            >
              <Ionicons name="pencil" size={20} color="#fff" />
              <Text style={styles.editButtonText}>Edit Profile</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>

        {/* Payment Section */}
        {renderPaymentSection()}

        {/* Logout Section */}
        <View style={styles.section}>
            <TouchableOpacity
            style={styles.logoutButton}
            onPress={onLogout}
              >
            <Ionicons name="log-out-outline" size={20} color="#dc3545" />
            <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          </View>
          </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditProfileModal}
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
              <TouchableOpacity onPress={closeEditProfileModal}>
                <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

            <ScrollView style={styles.modalScrollContent}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Username</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.username}
                  onChangeText={(text) => setProfileForm({ ...profileForm, username: text })}
                  placeholder="Enter username"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.email}
                  onChangeText={(text) => setProfileForm({ ...profileForm, email: text })}
                  placeholder="Enter email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.phoneNumber}
                  onChangeText={(text) => setProfileForm({ ...profileForm, phoneNumber: text })}
                  placeholder="Enter phone number"
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Street Address</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.address.street}
                  onChangeText={(text) => setProfileForm({
                    ...profileForm,
                    address: { ...profileForm.address, street: text }
                  })}
                  placeholder="Enter street address"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>City</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.address.city}
                  onChangeText={(text) => setProfileForm({
                    ...profileForm,
                    address: { ...profileForm.address, city: text }
                  })}
                  placeholder="Enter city"
                />
                </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>State</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.address.state}
                  onChangeText={(text) => setProfileForm({
                    ...profileForm,
                    address: { ...profileForm.address, state: text }
                  })}
                  placeholder="Enter state"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>ZIP Code</Text>
                <TextInput
                  style={styles.input}
                  value={profileForm.address.zipCode}
                  onChangeText={(text) => setProfileForm({
                    ...profileForm,
                    address: { ...profileForm.address, zipCode: text }
                  })}
                  placeholder="Enter ZIP code"
                  keyboardType="numeric"
                />
            </View>

            <TouchableOpacity
                style={[styles.saveButton, editingProfile && styles.saveButtonDisabled]}
              onPress={handleSaveProfile}
              disabled={editingProfile}
            >
                {editingProfile ? (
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
        visible={showCardModal}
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
              <TouchableOpacity onPress={() => setShowCardModal(false)}>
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
    marginBottom: 0,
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
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  infoLabel: {
    fontSize: 16,
    color: '#666',
  },
  infoValue: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
    marginLeft: 10,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
    marginTop: 15,
  },
  editButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#dc3545',
  },
  logoutButtonText: {
    color: '#dc3545',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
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
}); 