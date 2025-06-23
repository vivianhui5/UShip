import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
  ActivityIndicator
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import DeadlinePicker from '../components/DeadlinePicker';
import AddressInput from '../components/AddressInput';
import { createOrder } from '../services/orderService';
import { getCustomerPaymentMethods } from '../services/stripeService';
import ShippingEstimates from '../components/ShippingEstimates';

const SHIPPO_TOKEN = 'REDACTED';

// Create a function to make the API call
const getShippoRates = async (shipment) => {
  try {
    const response = await fetch('https://api.goshippo.com/shipments/', {
      method: 'POST',
      headers: {
        'Authorization': `ShippoToken ${SHIPPO_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(shipment),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error calling Shippo API:', error);
    throw error;
  }
};

// Helper function to get color based on card brand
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
    case 'jcb':
      return '#0B4EA2';
    case 'dinersclub':
      return '#0079BE';
    default:
      return '#666666';
  }
};

export default function RequestScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [formData, setFormData] = useState({
    pickupAddress: '',
    destinationAddress: '',
    length: '',
    width: '',
    height: '',
    weight: '',
    bidPrice: '',
    notes: ''
  });
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [carrierEstimates, setCarrierEstimates] = useState([]);
  const [loadingEstimates, setLoadingEstimates] = useState(false);

  useEffect(() => {
    loadPaymentMethods();
  }, []);

  const loadPaymentMethods = async () => {
    try {
      setLoadingPaymentMethods(true);
      const userDataString = await AsyncStorage.getItem('currentCustomer');
      if (!userDataString) {
        throw new Error('User not found');
      }
      const currentCustomer = JSON.parse(userDataString);
      
      if (currentCustomer.stripeCustomerId) {
        const methods = await getCustomerPaymentMethods(currentCustomer.stripeCustomerId);
        setPaymentMethods(methods);
        // Set the default payment method if available
        const defaultMethod = methods.find(method => method.isDefault);
        if (defaultMethod) {
          setSelectedPaymentMethod(defaultMethod);
        }
      }
    } catch (error) {
      console.error('Error loading payment methods:', error);
      Alert.alert('Error', 'Failed to load payment methods');
    } finally {
      setLoadingPaymentMethods(false);
    }
  };

  const handleSubmit = async () => {
    try {
      setLoading(true);
      
      // Get current user data
      const userDataString = await AsyncStorage.getItem('currentCustomer');
      if (!userDataString) {
        throw new Error('User not found');
      }
      const currentCustomer = JSON.parse(userDataString);

      // Validate form data
      if (!formData.pickupAddress || !formData.destinationAddress) {
        throw new Error('Please enter both pickup and destination addresses');
      }
      if (!formData.length || !formData.width || !formData.height || !formData.weight) {
        throw new Error('Please enter all package dimensions and weight');
      }
      if (!formData.bidPrice) {
        throw new Error('Please enter a bid price');
      }
      if (!selectedPaymentMethod) {
        throw new Error('Please select a payment method');
      }

      // Create order
      const orderData = {
        ...formData,
        userId: currentCustomer.id,
        userName: currentCustomer.username,
        userEmail: currentCustomer.email,
        status: 'pending',
        accepted: '',
        createdAt: new Date(),
        type: 'package-request',
        deadline: selectedDate,
        paymentMethodId: selectedPaymentMethod.id,
        stripeCustomerId: currentCustomer.stripeCustomerId
      };

      await createOrder(orderData);
      
      Alert.alert(
        'Success!',
        'Your delivery request has been created successfully. Your card will only be charged after the package is delivered.',
        [
          {
            text: 'View My Packages',
            onPress: () => navigation.navigate('My Packages')
          },
          {
            text: 'Create Another',
            onPress: () => {
              setFormData({
                pickupAddress: '',
                destinationAddress: '',
                length: '',
                width: '',
                height: '',
                weight: '',
                bidPrice: '',
                notes: ''
              });
              setSelectedDate(null);
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error creating order:', error);
      Alert.alert('Error', error.message || 'Failed to create delivery request');
    } finally {
      setLoading(false);
    }
  };

  const getShippingEstimates = async () => {
    if (!formData.pickupAddress || !formData.destinationAddress || 
        !formData.length || !formData.width || !formData.height || !formData.weight) {
      console.log('⚠️ Missing required fields for shipping estimates:', {
        pickupAddress: !!formData.pickupAddress,
        destinationAddress: !!formData.destinationAddress,
        length: !!formData.length,
        width: !!formData.width,
        height: !!formData.height,
        weight: !!formData.weight
      });
      return;
    }

    try {
      console.log('🚀 Starting shipping estimate calculation...');
      setLoadingEstimates(true);
      
      // Create shipment object
      const shipment = {
        address_from: {
          street1: formData.pickupAddress,
          city: "San Francisco",
          state: "CA",
          zip: "94105",
          country: "US",
          validate: true
        },
        address_to: {
          street1: formData.destinationAddress,
          city: "San Francisco",
          state: "CA",
          zip: "94105",
          country: "US",
          validate: true
        },
        parcels: [{
          length: parseFloat(formData.length),
          width: parseFloat(formData.width),
          height: parseFloat(formData.height),
          distance_unit: "in",
          weight: parseFloat(formData.weight),
          mass_unit: "lb"
        }]
      };

      console.log('📦 Shipment details:', {
        from: shipment.address_from,
        to: shipment.address_to,
        parcel: shipment.parcels[0]
      });

      console.log('📡 Calling Shippo API...');
      const rates = await getShippoRates(shipment);

      console.log('📊 Received rates from Shippo:', {
        totalRates: rates.rates?.length || 0,
        providers: rates.rates?.map(rate => rate.provider) || []
      });

      // Filter for UPS, FedEx, and USPS rates
      const filteredRates = rates.rates
        .filter(rate => ['UPS', 'FedEx', 'USPS'].includes(rate.provider))
        .map(rate => ({
          provider: rate.provider,
          service: rate.servicelevel.name,
          price: rate.amount,
          currency: rate.currency
        }));

      console.log('✅ Filtered carrier estimates:', filteredRates);
      setCarrierEstimates(filteredRates);
    } catch (error) {
      console.error('❌ Error getting shipping estimates:', {
        message: error.message,
        stack: error.stack,
        response: error.response?.data
      });
      Alert.alert('Error', 'Failed to get shipping estimates');
    } finally {
      setLoadingEstimates(false);
      console.log('🏁 Finished shipping estimate calculation');
    }
  };

  useEffect(() => {
    console.log('�� Form data changed, checking fields...');
    
    // Check if any required fields are missing
    const hasRequiredFields = 
      formData.pickupAddress && 
      formData.destinationAddress && 
      formData.length && 
      formData.width && 
      formData.height && 
      formData.weight;

    if (!hasRequiredFields) {
      console.log('❌ Missing required fields, clearing estimates');
      setCarrierEstimates([]);
      setLoadingEstimates(false);
      return;
    }

    // Only proceed with getting estimates if all required fields are present
    const timer = setTimeout(() => {
      console.log('⏰ Debounce timer completed, calculating estimates...');
      getShippingEstimates();
    }, 1000);

    return () => {
      console.log('🧹 Cleaning up debounce timer');
      clearTimeout(timer);
    };
  }, [formData.pickupAddress, formData.destinationAddress, 
      formData.length, formData.width, formData.height, formData.weight]);

  const renderPaymentMethodSection = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name="card-outline" size={24} color="#007AFF" />
        <Text style={styles.sectionTitle}>Payment Method</Text>
      </View>
      
      {loadingPaymentMethods ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#007AFF" />
          <Text style={styles.loadingText}>Loading payment methods...</Text>
        </View>
      ) : paymentMethods.length === 0 ? (
        <TouchableOpacity
          style={styles.addPaymentButton}
          onPress={() => navigation.navigate('Profile')}
        >
          <Ionicons name="add-circle-outline" size={24} color="#007AFF" />
          <Text style={styles.addPaymentButtonText}>Add Payment Method</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.paymentMethodSelector}
          onPress={() => setShowPaymentModal(true)}
        >
          {selectedPaymentMethod ? (
            <View style={styles.selectedPaymentMethod}>
              <Ionicons 
                name="card-outline" 
                size={24} 
                color={getCardBrandColor(selectedPaymentMethod.brand)} 
              />
              <View style={styles.paymentMethodInfo}>
                <Text style={styles.paymentMethodBrand}>
                  {selectedPaymentMethod.brand.toUpperCase()} •••• {selectedPaymentMethod.last4}
                </Text>
                <Text style={styles.paymentMethodExpiry}>
                  Expires {selectedPaymentMethod.expMonth.toString().padStart(2, '0')}/{selectedPaymentMethod.expYear}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#666" />
            </View>
          ) : (
            <View style={styles.selectPaymentMethod}>
              <Ionicons name="card-outline" size={24} color="#666" />
              <Text style={styles.selectPaymentMethodText}>Select Payment Method</Text>
              <Ionicons name="chevron-forward" size={24} color="#666" />
            </View>
          )}
        </TouchableOpacity>
      )}
      
      <View style={styles.paymentInfoContainer}>
        <Ionicons name="information-circle-outline" size={16} color="#666" />
        <Text style={styles.paymentInfoText}>
          Your card will not be charged until the package is delivered
        </Text>
      </View>
    </View>
  );

  const renderPaymentMethodModal = () => (
    <Modal
      visible={showPaymentModal}
      animationType="slide"
      transparent={true}
    >
      <View style={styles.modalContainer}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Payment Method</Text>
            <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalScrollContent}>
            {paymentMethods.map((method) => (
              <TouchableOpacity
                key={method.id}
                style={[
                  styles.paymentMethodOption,
                  selectedPaymentMethod?.id === method.id && styles.selectedPaymentMethodOption
                ]}
                onPress={() => {
                  setSelectedPaymentMethod(method);
                  setShowPaymentModal(false);
                }}
              >
                <View style={styles.paymentMethodOptionContent}>
                  <Ionicons 
                    name="card-outline" 
                    size={24} 
                    color={getCardBrandColor(method.brand)} 
                  />
                  <View style={styles.paymentMethodOptionInfo}>
                    <Text style={styles.paymentMethodOptionBrand}>
                      {method.brand.toUpperCase()} •••• {method.last4}
                    </Text>
                    <Text style={styles.paymentMethodOptionExpiry}>
                      Expires {method.expMonth.toString().padStart(2, '0')}/{method.expYear}
                    </Text>
                  </View>
                  {method.isDefault && (
                    <View style={styles.defaultBadge}>
                      <Text style={styles.defaultBadgeText}>Default</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={styles.addNewPaymentButton}
              onPress={() => {
                setShowPaymentModal(false);
                navigation.navigate('Profile');
              }}
            >
              <Ionicons name="add-circle-outline" size={24} color="#007AFF" />
              <Text style={styles.addNewPaymentButtonText}>Add New Payment Method</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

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

  return (
    <View style={styles.container}>
      <ScreenHeader 
        title="Create Delivery Request" 
        subtitle="Fill out the form below to create a new delivery request."
      />

      <ScrollView style={styles.scrollView}>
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
}); 