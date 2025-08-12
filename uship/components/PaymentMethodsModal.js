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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCustomerPaymentMethods } from '../services/paymentServiceNew';

const PaymentMethodsModal = ({ visible, onClose, customerId, onSelectPaymentMethod }) => {
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);

  useEffect(() => {
    if (visible && customerId) {
      loadPaymentMethods();
    }
  }, [visible, customerId]);

  const loadPaymentMethods = async () => {
    try {
    setLoading(true);
      console.log('Loading payment methods for customer:', customerId);
      const methods = await getCustomerPaymentMethods(customerId);
      setPaymentMethods(methods || []);
      console.log('Loaded payment methods:', methods?.length || 0);
    } catch (error) {
      console.error('Error loading payment methods:', error);
      Alert.alert('Error', 'Failed to load payment methods');
      setPaymentMethods([]);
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
                  Add a payment method in your profile to continue
                        </Text>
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
    justifyContent: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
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
});

export default PaymentMethodsModal; 