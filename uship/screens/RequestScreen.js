import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import DeadlinePicker from '../components/DeadlinePicker';
import AddressInput from '../components/AddressInput';
import { createOrder } from '../services/orderService';

export default function RequestScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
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
        deadline: selectedDate
      };

      await createOrder(orderData);
      
      Alert.alert(
        'Success!',
        'Your delivery request has been created successfully.',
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

  return (
    <View style={styles.container}>
      <ScreenHeader 
        title="Create Delivery Request" 
        subtitle="Fill out the form below to create a new delivery request"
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

            <DeadlinePicker
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
            />
          </View>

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
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
  },
  formContainer: {
    padding: 16,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 12,
  },
  inputGroup: {
    marginBottom: 16,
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
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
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
    borderRadius: 8,
    width: '90%',
    maxHeight: 200,
    marginTop: 100, // Adjust this value based on your header height
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  addressSection: {
    position: 'relative',
    zIndex: 2, // Higher than other sections
  },
}); 