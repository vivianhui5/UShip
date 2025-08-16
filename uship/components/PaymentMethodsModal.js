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
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCustomerPaymentMethods, addPaymentMethod, createStripeCustomer } from '../services/paymentServiceNew';
import { CardField } from '@stripe/stripe-react-native';

const PaymentMethodsModal = ({ visible, onClose, onOpen, customerId, onSelectPaymentMethod }) => {
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [cardForm, setCardForm] = useState({ complete: false });
  const [addingCard, setAddingCard] = useState(false);

  useEffect(() => {
    if (visible && customerId) {
      loadPaymentMethods();
    }
  }, [visible, customerId]);

  // Also refresh when modal becomes visible to catch any changes
  useEffect(() => {
    if (visible) {
      if (onOpen) {
        onOpen(); // Notify parent component that modal is opening
      }
      loadPaymentMethods();
    }
  }, [visible, onOpen]);

  const loadPaymentMethods = async () => {
    try {
    setLoading(true);
      console.log('Loading payment methods for customer:', customerId);
      const methods = await getCustomerPaymentMethods(customerId);
      setPaymentMethods(methods || []);
      console.log('Loaded payment methods:', methods?.length || 0);
      
      // Clear selected payment method if it no longer exists
      if (selectedPaymentMethod && !methods?.find(m => m.id === selectedPaymentMethod.id)) {
        setSelectedPaymentMethod(null);
      }
    } catch (error) {
      console.error('Error loading payment methods:', error);
      Alert.alert('Error', 'Failed to load payment methods');
      setPaymentMethods([]);
      setSelectedPaymentMethod(null);
    } finally {
    setLoading(false);
    }
  };

  const handleSelectPaymentMethod = (paymentMethod) => {
    setSelectedPaymentMethod(paymentMethod);
  };

  const handleConfirmSelection = () => {
    if (selectedPaymentMethod) {
      onSelectPaymentMethod(selectedPaymentMethod); // Pass full object instead of just ID
    onClose();
      } else {
      Alert.alert('Please select a payment method');
    }
  };

  const handleAddCard = async () => {
    if (!customerId) {
      Alert.alert('Error', 'Customer ID is required');
      return;
    }

    try {
      setAddingCard(true);
      
      // Add payment method using SetupIntent (secure)
      const result = await addPaymentMethod(customerId, cardForm);
      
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
      Alert.alert('Error', error.message || 'Failed to add payment method');
    } finally {
      setAddingCard(false);
    }
  };

  const getCardIcon = (brand) => {
    switch (brand?.toLowerCase()) {
      case 'visa':
        return 'card';
      case 'mastercard':
        return 'card';
      case 'amex':
        return 'card';
      default:
        return 'card';
    }
  };

  const renderPaymentMethod = (method) => (
    <TouchableOpacity
      key={method.id}
      style={[
        styles.paymentMethodItem,
        selectedPaymentMethod?.id === method.id && styles.selectedPaymentMethod
      ]}
      onPress={() => handleSelectPaymentMethod(method)}
    >
      <View style={styles.paymentMethodContent}>
        <Ionicons 
          name={getCardIcon(method.brand)} 
          size={24} 
          color={selectedPaymentMethod?.id === method.id ? '#007AFF' : '#666'} 
        />
        <View style={styles.paymentMethodInfo}>
          <Text style={styles.paymentMethodBrand}>
            {method.brand?.toUpperCase()} •••• {method.last4}
          </Text>
          <Text style={styles.paymentMethodExpiry}>
            Expires {method.expMonth?.toString().padStart(2, '0')}/{method.expYear}
          </Text>
        </View>
        {method.isDefault && (
          <View style={styles.defaultBadge}>
            <Text style={styles.defaultBadgeText}>Default</Text>
          </View>
        )}
        {selectedPaymentMethod?.id === method.id && (
          <Ionicons name="checkmark-circle" size={24} color="#007AFF" />
        )}
      </View>
      </TouchableOpacity>
  );

  return (
        <Modal
          visible={visible}
          animationType="slide"
      transparent={true}
      onRequestClose={onClose}
        >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Payment Method</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#666" />
                </TouchableOpacity>
              </View>

          <ScrollView style={styles.modalContent}>
                {loading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#007AFF" />
                    <Text style={styles.loadingText}>Loading payment methods...</Text>
                  </View>
            ) : paymentMethods.length === 0 ? (
                      <View style={styles.emptyContainer}>
                <Ionicons name="card-outline" size={64} color="#ccc" />
                        <Text style={styles.emptyTitle}>No Payment Methods</Text>
                <Text style={styles.emptyText}>
                  Add a payment method to continue with your delivery request
                        </Text>
                        <TouchableOpacity
                          style={styles.addPaymentButton}
                          onPress={() => setShowAddPaymentModal(true)}
                        >
                          <Ionicons name="add-circle" size={20} color="#fff" />
                          <Text style={styles.addPaymentButtonText}>Add Payment Method</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.paymentMethodsList}>
                        {paymentMethods.map(renderPaymentMethod)}
                      </View>
                    )}
            </ScrollView>

          {paymentMethods.length > 0 && (
            <View style={styles.modalFooter}>
        <TouchableOpacity
                style={[
                  styles.confirmButton,
                  !selectedPaymentMethod && styles.confirmButtonDisabled
                ]}
                onPress={handleConfirmSelection}
                disabled={!selectedPaymentMethod}
        >
                <Text style={[
                  styles.confirmButtonText,
                  !selectedPaymentMethod && styles.confirmButtonTextDisabled
                ]}>
                  Select Payment Method
                </Text>
        </TouchableOpacity>
            </View>
          )}
      </View>
      
      {/* Add Payment Method Modal */}
      <Modal
        visible={showAddPaymentModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAddPaymentModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.addPaymentModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.addPaymentModal}>
            <View style={styles.addPaymentModalHeader}>
              <Text style={styles.addPaymentModalTitle}>Add Payment Method</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowAddPaymentModal(false)}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.addPaymentModalContent}>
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
    </Modal>
  );
};

const styles = StyleSheet.create({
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
    maxHeight: '60%',
    minHeight: '40%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e5e9',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    padding: 20,
    paddingTop: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginTop: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  paymentMethodsList: {
    gap: 16,
  },
  paymentMethodItem: {
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: 'transparent',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  selectedPaymentMethod: {
    borderColor: '#007AFF',
    backgroundColor: '#f0f7ff',
    shadowColor: '#007AFF',
    shadowOpacity: 0.2,
  },
  paymentMethodContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentMethodInfo: {
    flex: 1,
    marginLeft: 16,
  },
  paymentMethodBrand: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  paymentMethodExpiry: {
    fontSize: 15,
    color: '#666',
    marginTop: 4,
  },
  defaultBadge: {
    backgroundColor: '#28a745',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginRight: 12,
  },
  defaultBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  modalFooter: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e1e5e9',
  },
  confirmButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
  },
  confirmButtonDisabled: {
    backgroundColor: '#ccc',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButtonTextDisabled: {
    color: '#999',
  },
  
  // Add Payment Method Modal Styles
  addPaymentButton: {
    backgroundColor: '#434fa8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 20,
    gap: 8,
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  addPaymentButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  addPaymentModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 80,
  },
  addPaymentModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '90%',
    maxHeight: '70%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  addPaymentModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e5e9',
  },
  addPaymentModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#434fa8',
  },
  closeButton: {
    padding: 6,
    backgroundColor: '#f0f2ff',
    borderRadius: 12,
  },
  addPaymentModalContent: {
    padding: 16,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  saveButton: {
    backgroundColor: '#434fa8',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonDisabled: {
    backgroundColor: '#ccc',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default PaymentMethodsModal; 