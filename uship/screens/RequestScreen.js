import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, TextInput, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import AddressInput from '../components/AddressInput';
import DeadlinePicker from '../components/DeadlinePicker';
import ShippingEstimates from '../components/ShippingEstimates';
import PaymentMethodsModal from '../components/PaymentMethodsModal';
import { createOrder } from '../services/orderService';
import { useAuth } from '../context/AuthContext';

export default function RequestScreen({ navigation }) {
  const { customerProfile } = useAuth();
  
  // Form data state
  const [formData, setFormData] = useState({
    pickupAddress: '',
    destinationAddress: '',
    bidPrice: '',
    length: '',
    width: '',
    height: '',
    weight: '',
    notes: ''
  });
  
  // Other state variables
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [carrierEstimates, setCarrierEstimates] = useState([]);
  const [loadingEstimates, setLoadingEstimates] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [loading, setLoading] = useState(false);

  // Function to calculate estimated price
  const calculateEstimatedPrice = () => {
    // Basic pricing logic - can be enhanced
    const basePrice = 25;
    const weightMultiplier = formData.weight ? parseFloat(formData.weight) * 0.5 : 0;
    return Math.max(basePrice + weightMultiplier, 25);
  };

  const handleSubmit = async () => {
    if (!customerProfile) {
      Alert.alert('Error', 'Please log in to submit a request');
      return;
    }

    if (!formData.pickupAddress || !formData.destinationAddress) {
      Alert.alert('Error', 'Please fill in pickup and destination addresses');
      return;
    }

    try {
      setLoading(true);
      console.log('Creating order with customer:', customerProfile.id);

      const orderData = {
        customerId: customerProfile.id,
        customerName: customerProfile.username,
        customerEmail: customerProfile.email,
        pickupAddress: formData.pickupAddress,
        destinationAddress: formData.destinationAddress,
        deadline: selectedDate.toISOString(),
        packageType: 'general',
        packageWeight: formData.weight ? parseFloat(formData.weight) : 0,
        packageDimensions: {
          length: formData.length ? parseFloat(formData.length) : 0,
          width: formData.width ? parseFloat(formData.width) : 0,
          height: formData.height ? parseFloat(formData.height) : 0,
        },
        specialInstructions: formData.notes,
        estimatedPrice: calculateEstimatedPrice(),
        bidPrice: formData.bidPrice ? parseFloat(formData.bidPrice) : 0,
        status: 'pending',
        createdAt: new Date(),
      };

      console.log('Order data:', orderData);
      
      const orderId = await createOrder(orderData);
      console.log('Order created successfully:', orderId);

      Alert.alert(
        'Success!',
        'Your shipping request has been submitted. You\'ll receive notifications when drivers respond.',
        [
          {
            text: 'OK',
            onPress: () => {
              // Reset form
              setFormData({
                pickupAddress: '',
                destinationAddress: '',
                bidPrice: '',
                length: '',
                width: '',
                height: '',
                weight: '',
                notes: ''
              });
              setSelectedDate(new Date());
              navigation.navigate('My Packages');
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error creating order:', error);
      Alert.alert('Error', 'Failed to submit request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderPriceAndDeadlineSection = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name="cash-outline" size={24} color="#007AFF" />
        <Text style={styles.sectionTitle}>Price & Deadline</Text>
      </View>
      
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Bid Price ($)</Text>
        <View style={styles.inputWrapper}>
          <Ionicons name="wallet-outline" size={20} color="#666" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="Enter your bid price"
            keyboardType="numeric"
            value={formData.bidPrice}
            onChangeText={(text) => setFormData({...formData, bidPrice: text})}
          />
        </View>
      </View>

      <ShippingEstimates 
        estimates={carrierEstimates}
        loading={loadingEstimates}
      />

      <DeadlinePicker
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
      />
    </View>
  );

  const renderPaymentMethodSection = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name="card-outline" size={24} color="#007AFF" />
        <Text style={styles.sectionTitle}>Payment Method</Text>
      </View>
      <TouchableOpacity 
        style={styles.paymentButton}
        onPress={() => setShowPaymentModal(true)}
      >
        <Text style={styles.paymentButtonText}>Select Payment Method</Text>
        <Ionicons name="chevron-forward" size={20} color="#666" />
      </TouchableOpacity>
    </View>
  );

  const renderPaymentMethodModal = () => (
    <PaymentMethodsModal
      visible={showPaymentModal}
      onClose={() => setShowPaymentModal(false)}
      customerId={customerProfile?.stripeCustomerId}
      onSelectPaymentMethod={(paymentMethodId) => {
        console.log('Selected payment method:', paymentMethodId);
        setShowPaymentModal(false);
      }}
    />
  );

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <ScreenHeader 
          title="Create Delivery Request" 
          icon="search"
          showBackground
        />
        <View style={styles.formContainer}>
          {/* Address Section */}
          <View style={[styles.section, styles.addressSection]}>
            <View style={styles.sectionHeader}>
              <Ionicons name="location-outline" size={24} color="#007AFF" />
              <Text style={styles.sectionTitle}>Addresses</Text>
            </View>
            
            <AddressInput
              label="Pickup Address"
              value={formData.pickupAddress}
              onChangeText={(text) => setFormData({...formData, pickupAddress: text})}
              onSelectAddress={(place) => {
                console.log('Selected pickup address:', place);
                setFormData({...formData, pickupAddress: place.formatted_address});
              }}
              placeholder="Enter pickup address"
              icon="arrow-up-circle-outline"
            />

            <AddressInput
              label="Destination Address"
              value={formData.destinationAddress}
              onChangeText={(text) => setFormData({...formData, destinationAddress: text})}
              onSelectAddress={(place) => {
                console.log('Selected destination address:', place);
                setFormData({...formData, destinationAddress: place.formatted_address});
              }}
              placeholder="Enter destination address"
              icon="arrow-down-circle-outline"
            />
          </View>

          {/* Package Details Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="cube-outline" size={24} color="#007AFF" />
              <Text style={styles.sectionTitle}>Package Details</Text>
            </View>
            
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Dimensions (inches)</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.input}
                  placeholder="Length"
                  keyboardType="numeric"
                  value={formData.length}
                  onChangeText={(text) => setFormData({...formData, length: text})}
                />
                <Text style={styles.dimensionSeparator}>×</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Width"
                  keyboardType="numeric"
                  value={formData.width}
                  onChangeText={(text) => setFormData({...formData, width: text})}
                />
                <Text style={styles.dimensionSeparator}>×</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Height"
                  keyboardType="numeric"
                  value={formData.height}
                  onChangeText={(text) => setFormData({...formData, height: text})}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Weight (lbs)</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter package weight"
                  keyboardType="numeric"
                  value={formData.weight}
                  onChangeText={(text) => setFormData({...formData, weight: text})}
                />
              </View>
            </View>
          </View>

          {/* Price and Deadline Section */}
          {renderPriceAndDeadlineSection()}

          {/* Notes Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={24} color="#007AFF" />
              <Text style={styles.sectionTitle}>Additional Notes</Text>
            </View>
            <View style={styles.inputWrapper}>
              <Ionicons name="create-outline" size={20} color="#666" style={[styles.inputIcon, styles.notesIcon]} />
              <TextInput
                style={[styles.input, styles.notesInput]}
                placeholder="Add any special instructions or notes"
                multiline
                numberOfLines={4}
                value={formData.notes}
                onChangeText={(text) => setFormData({...formData, notes: text})}
              />
            </View>
          </View>

          {/* Payment Method Section */}
          {renderPaymentMethodSection()}

          {/* Submit Button */}
          <TouchableOpacity 
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Ionicons name="send-outline" size={24} color="#fff" />
            <Text style={styles.submitButtonText}>
              {loading ? 'Creating Request...' : 'Create Delivery Request'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Payment Method Selection Modal */}
      {renderPaymentMethodModal()}

      {/* Floating Suggestions Container */}
      <Modal
        visible={false} // This will be controlled by AddressInput component
        transparent={true}
        animationType="none"
      >
        <View style={styles.suggestionsOverlay}>
          <View style={styles.suggestionsContainer}>
            {/* Suggestions will be rendered here by AddressInput */}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollView: {
    flex: 1,
  },
  formContainer: {
    padding: 16,
  },
  section: {
    marginBottom: 24,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e5e9',
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginLeft: 12,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
    fontWeight: '500',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  notesIcon: {
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  input: {
    flex: 1,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  dimensionSeparator: {
    fontSize: 20,
    color: '#666',
    marginHorizontal: 4,
  },
  submitButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#007AFF',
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
    marginLeft: 8,
  },
  suggestionsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  suggestionsContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    width: '90%',
    maxHeight: 200,
    marginTop: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  addressSection: {
    position: 'relative',
    zIndex: 2,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 10,
    color: '#666',
  },
  addPaymentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#007AFF',
    borderStyle: 'dashed',
  },
  addPaymentButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 8,
  },
  paymentMethodSelector: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
    padding: 16,
  },
  selectedPaymentMethod: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentMethodInfo: {
    flex: 1,
    marginLeft: 12,
  },
  paymentMethodBrand: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  paymentMethodExpiry: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  selectPaymentMethod: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectPaymentMethodText: {
    flex: 1,
    fontSize: 16,
    color: '#666',
    marginLeft: 12,
  },
  paymentMethodOption: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  selectedPaymentMethodOption: {
    borderColor: '#007AFF',
    borderWidth: 2,
  },
  paymentMethodOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentMethodOptionInfo: {
    flex: 1,
    marginLeft: 12,
  },
  paymentMethodOptionBrand: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  paymentMethodOptionExpiry: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  defaultBadge: {
    backgroundColor: '#28a745',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  defaultBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  addNewPaymentButton: {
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
  addNewPaymentButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '500',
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
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  modalScrollContent: {
    flexGrow: 1,
  },
  paymentInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  paymentInfoText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  carrierEstimatesContainer: {
    marginTop: 16,
    padding: 16,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  carrierEstimatesTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  carrierEstimatesList: {
    gap: 12,
  },
  carrierEstimateItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  carrierInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  carrierName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  carrierPrice: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  loadingEstimates: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 8,
  },
  loadingEstimatesText: {
    fontSize: 14,
    color: '#666',
  },
  noEstimatesText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    padding: 12,
  },
  paymentButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
  },
  paymentButtonText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
  },
  notesInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
}); 