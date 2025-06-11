import React, { useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  Dimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

// Import new components and utilities
import AddressInput from '../components/AddressInput';
import DeadlinePicker from '../components/DeadlinePicker';
import { createOrder } from '../services/orderService';
import { isFutureDate } from '../utils/dateUtils';

export default function PackageScreen() {
  const [formData, setFormData] = useState({
    pickupAddress: '',
    pickupDetails: null,
    destinationAddress: '',
    destinationDetails: null,
    length: '',
    width: '',
    height: '',
    weight: '',
    bidPrice: '',
    deadline: '',
    notes: ''
  });
  const [loading, setLoading] = useState(false);
  
  // Deadline states
  const [deadlineDate, setDeadlineDate] = useState(null);
  const [hasDeadline, setHasDeadline] = useState(false);

  const updateField = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleDeadlineChange = (date) => {
    setDeadlineDate(date);
  };

  const validateForm = () => {
    const required = [
      'pickupAddress', 'destinationAddress',
      'length', 'width', 'height', 'weight', 'bidPrice'
    ];

    for (let field of required) {
      if (!formData[field]) {
        Alert.alert('Error', `Please fill in ${field.replace(/([A-Z])/g, ' $1').toLowerCase()}`);
        return false;
      }
    }

    // Validate numeric fields
    const numericFields = ['length', 'width', 'height', 'weight', 'bidPrice'];
    for (let field of numericFields) {
      if (isNaN(parseFloat(formData[field]))) {
        Alert.alert('Error', `${field.replace(/([A-Z])/g, ' $1')} must be a valid number`);
        return false;
      }
    }

    // Only validate deadline if user has chosen to set one
    if (hasDeadline && deadlineDate && !isFutureDate(deadlineDate)) {
      Alert.alert('Error', 'Deadline must be in the future');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setLoading(true);
    try {
      // Get current user from AsyncStorage
      const userDataString = await AsyncStorage.getItem('currentUser');
      const currentUser = userDataString ? JSON.parse(userDataString) : null;

      if (!currentUser) {
        Alert.alert('Error', 'Please log in to create an order');
        setLoading(false);
        return;
      }

      // Create order object with user and accepted field
      const orderData = {
        // User information (with safety checks for optional fields)
        userId: currentUser.id,
        userEmail: currentUser.email,
        userName: currentUser.username,
        ...(currentUser.phoneNumber && { userPhone: currentUser.phoneNumber }),
        
        // Address information
        pickupAddress: formData.pickupAddress,
        pickupDetails: formData.pickupDetails,
        destinationAddress: formData.destinationAddress,
        destinationDetails: formData.destinationDetails,
        
        // Package information
        length: parseFloat(formData.length),
        width: parseFloat(formData.width),
        height: parseFloat(formData.height),
        weight: parseFloat(formData.weight),
        bidPrice: parseFloat(formData.bidPrice),
        // Only include deadline if user has chosen to set one
        ...(hasDeadline && deadlineDate && { deadline: deadlineDate.toISOString() }),
        notes: formData.notes,
        
        // Status and acceptance
        status: 'pending',
        accepted: '', // Empty field - will be filled when someone accepts the order
        acceptedBy: null, // Will store the driver info when accepted
        acceptedAt: null, // Will store acceptance timestamp
      };

      console.log('Creating order with data:', orderData);
      const orderId = await createOrder(orderData);
      console.log('Order created successfully with ID:', orderId);

      Alert.alert(
        'Success!', 
        'Your package order has been created and is now available for drivers to accept.',
        [
          {
            text: 'OK',
            onPress: () => {
              // Reset the form
              setFormData({
                pickupAddress: '',
                pickupDetails: null,
                destinationAddress: '',
                destinationDetails: null,
                length: '',
                width: '',
                height: '',
                weight: '',
                bidPrice: '',
                deadline: '',
                notes: ''
              });
              setDeadlineDate(null);
              setHasDeadline(false);
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error creating order:', error);
      Alert.alert('Error', 'Failed to create order. Please try again.');
    }
    setLoading(false);
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Ionicons name="cube-outline" size={32} color="#007AFF" />
          <Text style={styles.title}>Create Package Order</Text>
          <Text style={styles.subtitle}>Get your package delivered quickly and safely</Text>
        </View>
        
        {/* Addresses Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="location-outline" size={20} color="#007AFF" />
            <Text style={styles.sectionTitle}>Delivery Route</Text>
          </View>
          
          <Text style={styles.inputLabel}>📍 Pickup Address</Text>
          <AddressInput
            style={styles.input}
            placeholder="Where should we pick up your package?"
            value={formData.pickupAddress}
            onChangeText={(text) => {
              updateField('pickupAddress', text);
            }}
            onSelectAddress={(address) => {
              updateField('pickupAddress', address.display_name);
              updateField('pickupDetails', address);
            }}
          />

          <Text style={styles.inputLabel}>🎯 Destination Address</Text>
          <AddressInput
            style={styles.input}
            placeholder="Where should we deliver your package?"
            value={formData.destinationAddress}
            onChangeText={(text) => {
              updateField('destinationAddress', text);
            }}
            onSelectAddress={(address) => {
              updateField('destinationAddress', address.display_name);
              updateField('destinationDetails', address);
            }}
          />
        </View>

        {/* Package Details Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="cube-outline" size={20} color="#007AFF" />
            <Text style={styles.sectionTitle}>Package Details</Text>
          </View>
          
          <Text style={styles.dimensionsTitle}>📏 Package Dimensions</Text>
          <View style={styles.dimensionsRow}>
            <View style={styles.dimensionInput}>
              <Text style={styles.dimensionLabel}>Length</Text>
              <TextInput
                style={styles.dimensionField}
                placeholder="12"
                value={formData.length}
                onChangeText={(value) => updateField('length', value)}
                keyboardType="numeric"
              />
              <Text style={styles.unitText}>inches</Text>
            </View>
            <Text style={styles.dimensionSeparator}>×</Text>
            <View style={styles.dimensionInput}>
              <Text style={styles.dimensionLabel}>Width</Text>
              <TextInput
                style={styles.dimensionField}
                placeholder="8"
                value={formData.width}
                onChangeText={(value) => updateField('width', value)}
                keyboardType="numeric"
              />
              <Text style={styles.unitText}>inches</Text>
            </View>
            <Text style={styles.dimensionSeparator}>×</Text>
            <View style={styles.dimensionInput}>
              <Text style={styles.dimensionLabel}>Height</Text>
              <TextInput
                style={styles.dimensionField}
                placeholder="6"
                value={formData.height}
                onChangeText={(value) => updateField('height', value)}
                keyboardType="numeric"
              />
              <Text style={styles.unitText}>inches</Text>
            </View>
          </View>
          
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>⚖️ Package Weight</Text>
            <View style={styles.weightContainer}>
              <TextInput
                style={[styles.input, styles.weightInput]}
                placeholder="5"
                value={formData.weight}
                onChangeText={(value) => updateField('weight', value)}
                keyboardType="numeric"
              />
              <Text style={styles.weightUnit}>pounds</Text>
            </View>
          </View>
        </View>

        {/* Pricing Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="cash-outline" size={20} color="#28a745" />
            <Text style={[styles.sectionTitle, { color: '#28a745' }]}>Your Offer</Text>
          </View>
          
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>💰 How much are you willing to pay?</Text>
            <View style={styles.priceContainer}>
              <Text style={styles.dollarSign}>$</Text>
              <TextInput
                style={[styles.input, styles.priceInput]}
                placeholder="25"
                value={formData.bidPrice}
                onChangeText={(value) => updateField('bidPrice', value)}
                keyboardType="numeric"
              />
            </View>
            <Text style={styles.priceHelper}>Competitive offers get accepted faster!</Text>
          </View>
        </View>

        {/* Deadline Section */}
        <DeadlinePicker
          hasDeadline={hasDeadline}
          onToggleDeadline={setHasDeadline}
          selectedDate={deadlineDate}
          onDateChange={handleDeadlineChange}
        />

        {/* Additional Notes */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="chatbubble-outline" size={20} color="#666" />
            <Text style={[styles.sectionTitle, { color: '#666' }]}>Special Instructions</Text>
          </View>
          
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}> Anything else the driver should know? (Optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="e.g., Fragile items, buzzer code, best delivery time..."
              value={formData.notes}
              onChangeText={(value) => updateField('notes', value)}
              multiline={true}
              numberOfLines={4}
            />
          </View>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          <Ionicons 
            name={loading ? "hourglass-outline" : "rocket-outline"} 
            size={20} 
            color="#fff" 
            style={styles.submitIcon}
          />
          <Text style={styles.submitButtonText}>
            {loading ? 'Creating Your Order...' : 'Post My Delivery Request'}
          </Text>
        </TouchableOpacity>

        <View style={styles.bottomPadding} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 30,
    paddingHorizontal: 20,
    backgroundColor: '#fff',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginTop: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 22,
  },
  section: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginBottom: 20,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#007AFF',
    marginLeft: 8,
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1.5,
    borderColor: '#e1e5e9',
    padding: 16,
    borderRadius: 12,
    fontSize: 16,
    backgroundColor: '#fbfcfd',
    color: '#1a1a1a',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  dimensionsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
    marginTop: 8,
  },
  dimensionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dimensionInput: {
    flex: 1,
    alignItems: 'center',
  },
  dimensionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
    marginBottom: 8,
  },
  dimensionField: {
    borderWidth: 1.5,
    borderColor: '#e1e5e9',
    padding: 12,
    borderRadius: 8,
    fontSize: 16,
    backgroundColor: '#fbfcfd',
    textAlign: 'center',
    width: '100%',
    marginBottom: 4,
  },
  dimensionSeparator: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ccc',
    marginHorizontal: 8,
  },
  unitText: {
    fontSize: 12,
    color: '#666',
  },
  weightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weightInput: {
    flex: 1,
    marginRight: 12,
  },
  weightUnit: {
    fontSize: 16,
    fontWeight: '500',
    color: '#666',
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dollarSign: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#28a745',
    marginRight: 8,
  },
  priceInput: {
    flex: 1,
    borderColor: '#28a745',
    borderWidth: 2,
  },
  priceHelper: {
    fontSize: 14,
    color: '#28a745',
    marginTop: 8,
    fontStyle: 'italic',
  },
  submitButton: {
    backgroundColor: '#007AFF',
    marginHorizontal: 20,
    padding: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
    elevation: 0,
  },
  submitIcon: {
    marginRight: 8,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  bottomPadding: {
    height: 40,
  },
}); 