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
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';

export default function PackageScreen() {
  const [formData, setFormData] = useState({
    pickupAddress: '',
    pickupDetails: null,
    destinationAddress: '',
    destinationDetails: null,
    packageDescription: '',
    length: '',
    width: '',
    height: '',
    weight: '',
    bidPrice: '',
    deadline: '',
    notes: ''
  });
  const [loading, setLoading] = useState(false);
  const [pickupSuggestions, setPickupSuggestions] = useState([]);
  const [destinationSuggestions, setDestinationSuggestions] = useState([]);
  const [showPickupSuggestions, setShowPickupSuggestions] = useState(false);
  const [showDestinationSuggestions, setShowDestinationSuggestions] = useState(false);
  const [searchTimeout, setSearchTimeout] = useState(null);
  
  // Date/time picker states for deadline
  const [deadlineDate, setDeadlineDate] = useState(new Date());
  const [showDeadlineDatePicker, setShowDeadlineDatePicker] = useState(false);
  const [showDeadlineTimePicker, setShowDeadlineTimePicker] = useState(false);

  const updateField = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Debounced address search - using Google Places API
  const searchAddresses = useCallback(async (query, isPickup = true) => {
    if (query.length < 3) {
      if (isPickup) {
        setPickupSuggestions([]);
        setShowPickupSuggestions(false);
      } else {
        setDestinationSuggestions([]);
        setShowDestinationSuggestions(false);
      }
      return;
    }

    // Google Places API key
    const GOOGLE_PLACES_API_KEY = 'REDACTED';

    try {
      // Use Google Places Autocomplete API
      const autocompleteUrl = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&components=country:us&types=address&key=${GOOGLE_PLACES_API_KEY}`;
      
      const autocompleteResponse = await fetch(autocompleteUrl);
      const autocompleteData = await autocompleteResponse.json();
      
      if (autocompleteData.status === 'OK' && autocompleteData.predictions) {
        // Get detailed information for each prediction to get coordinates
        const detailedSuggestions = await Promise.all(
          autocompleteData.predictions.slice(0, 5).map(async (prediction) => {
            try {
              const detailUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${prediction.place_id}&fields=geometry,formatted_address&key=${GOOGLE_PLACES_API_KEY}`;
              const detailResponse = await fetch(detailUrl);
              const detailData = await detailResponse.json();
              
              if (detailData.status === 'OK' && detailData.result && detailData.result.geometry) {
                return {
                  display_name: prediction.description,
                  lat: detailData.result.geometry.location.lat,
                  lon: detailData.result.geometry.location.lng,
                  place_id: prediction.place_id,
                  formatted_address: detailData.result.formatted_address,
                  address: detailData.result.formatted_address
                };
              }
              return null;
            } catch (error) {
              console.error('Error getting place details for:', prediction.place_id, error);
              return null;
            }
          })
        );
        
        const validSuggestions = detailedSuggestions.filter(s => s !== null);
        
        if (isPickup) {
          setPickupSuggestions(validSuggestions);
          setShowPickupSuggestions(true);
        } else {
          setDestinationSuggestions(validSuggestions);
          setShowDestinationSuggestions(true);
        }
      } else if (autocompleteData.status === 'ZERO_RESULTS') {
        console.log('No results found for query:', query);
        if (isPickup) {
          setPickupSuggestions([]);
          setShowPickupSuggestions(false);
        } else {
          setDestinationSuggestions([]);
          setShowDestinationSuggestions(false);
        }
      } else {
        console.error('Google Places API error:', autocompleteData.status, autocompleteData.error_message);
      }
    } catch (error) {
      console.error('Google Places API error:', error);
    }
  }, []);

  // Debounced search handler
  const handleAddressChange = (text, isPickup = true) => {
    // Update the field immediately for responsive typing
    if (isPickup) {
      updateField('pickupAddress', text);
    } else {
      updateField('destinationAddress', text);
    }

    // Clear existing timeout
    if (searchTimeout) {
      clearTimeout(searchTimeout);
    }

    // Set new timeout for search
    const newTimeout = setTimeout(() => {
      searchAddresses(text, isPickup);
    }, 500); // Wait 500ms after user stops typing

    setSearchTimeout(newTimeout);
  };

  const selectAddress = (suggestion, isPickup = true) => {
    if (isPickup) {
      updateField('pickupAddress', suggestion.display_name);
      updateField('pickupDetails', suggestion);
      setShowPickupSuggestions(false);
      setPickupSuggestions([]);
    } else {
      updateField('destinationAddress', suggestion.display_name);
      updateField('destinationDetails', suggestion);
      setShowDestinationSuggestions(false);
      setDestinationSuggestions([]);
    }

    // Clear timeout when address is selected
    if (searchTimeout) {
      clearTimeout(searchTimeout);
      setSearchTimeout(null);
    }
  };

  const validateForm = () => {
    const required = [
      'pickupAddress', 'destinationAddress',
      'packageDescription', 'length', 'width', 'height', 'weight', 'bidPrice'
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

    // Validate deadline is in the future
    const now = new Date();
    if (deadlineDate <= now) {
      Alert.alert('Error', 'Deadline must be in the future');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setLoading(true);
    try {
      // Get current user from AsyncStorage - using the correct key
      const userDataString = await AsyncStorage.getItem('currentUser');
      const currentUser = userDataString ? JSON.parse(userDataString) : null;

      if (!currentUser) {
        Alert.alert('Error', 'Please log in to create an order');
        setLoading(false);
        return;
      }

      const { db } = await import('../config/firebase');
      const { collection, addDoc } = await import('firebase/firestore');

      // Create order object with user and accepted field
      const orderData = {
        // User information (with safety checks for optional fields)
        userId: currentUser.id,
        userEmail: currentUser.email,
        userName: currentUser.username,
        ...(currentUser.phoneNumber && { userPhone: currentUser.phoneNumber }), // Fixed: phoneNumber not phone
        
        // Address information
        pickupAddress: formData.pickupAddress,
        pickupDetails: formData.pickupDetails,
        destinationAddress: formData.destinationAddress,
        destinationDetails: formData.destinationDetails,
        
        // Package information
        packageDescription: formData.packageDescription,
        length: parseFloat(formData.length),
        width: parseFloat(formData.width),
        height: parseFloat(formData.height),
        weight: parseFloat(formData.weight),
        bidPrice: parseFloat(formData.bidPrice),
        deadline: deadlineDate.toISOString(),
        notes: formData.notes,
        
        // Status and acceptance
        status: 'pending',
        accepted: '', // Empty field - will be filled when someone accepts the order
        acceptedBy: null, // Will store the driver info when accepted
        acceptedAt: null, // Will store acceptance timestamp
        
        // Timestamps
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Add to orders collection
      const docRef = await addDoc(collection(db, 'orders'), orderData);
      
      Alert.alert(
        'Success!', 
        'Your package order has been created successfully!',
        [
          {
            text: 'OK',
            onPress: () => {
              // Reset form
              setFormData({
                pickupAddress: '',
                pickupDetails: null,
                destinationAddress: '',
                destinationDetails: null,
                packageDescription: '',
                length: '',
                width: '',
                height: '',
                weight: '',
                bidPrice: '',
                deadline: '',
                notes: ''
              });
            }
          }
        ]
      );

      console.log('Order created with ID:', docRef.id);
      console.log('Order created by user:', currentUser.username);
      
    } catch (error) {
      console.error('Error creating order:', error);
      Alert.alert('Error', 'Failed to create order. Please try again.');
    }
    setLoading(false);
  };

  const renderSuggestion = ({ item, isPickup }) => (
    <TouchableOpacity
      style={styles.suggestionItem}
      onPress={() => selectAddress(item, isPickup)}
    >
      <Text style={styles.suggestionText}>{item.display_name}</Text>
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Create Package Order</Text>
        
        {/* Pickup Address Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pickup Address</Text>
          <TextInput
            style={styles.input}
            placeholder="Start typing pickup address..."
            value={formData.pickupAddress}
            onChangeText={(text) => {
              handleAddressChange(text, true);
            }}
            onFocus={() => {
              if (pickupSuggestions.length > 0) {
                setShowPickupSuggestions(true);
              }
            }}
          />
          {showPickupSuggestions && pickupSuggestions.length > 0 && (
            <View style={styles.suggestionsContainer}>
              <FlatList
                data={pickupSuggestions}
                keyExtractor={(item, index) => index.toString()}
                renderItem={({ item }) => renderSuggestion({ item, isPickup: true })}
                style={styles.suggestionsList}
              />
            </View>
          )}
        </View>

        {/* Destination Address Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Destination Address</Text>
          <TextInput
            style={styles.input}
            placeholder="Start typing destination address..."
            value={formData.destinationAddress}
            onChangeText={(text) => {
              handleAddressChange(text, false);
            }}
            onFocus={() => {
              if (destinationSuggestions.length > 0) {
                setShowDestinationSuggestions(true);
              }
            }}
          />
          {showDestinationSuggestions && destinationSuggestions.length > 0 && (
            <View style={styles.suggestionsContainer}>
              <FlatList
                data={destinationSuggestions}
                keyExtractor={(item, index) => index.toString()}
                renderItem={({ item }) => renderSuggestion({ item, isPickup: false })}
                style={styles.suggestionsList}
              />
            </View>
          )}
        </View>

        {/* Map View Section - Show when both addresses are selected */}
        
        {/* Package Details Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Package Details</Text>
          <TextInput
            style={styles.input}
            placeholder="Package Description"
            value={formData.packageDescription}
            onChangeText={(value) => updateField('packageDescription', value)}
            multiline={true}
            numberOfLines={3}
          />
          
          <Text style={styles.subTitle}>Dimensions (inches)</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.thirdWidth]}
              placeholder="Length"
              value={formData.length}
              onChangeText={(value) => updateField('length', value)}
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, styles.thirdWidth]}
              placeholder="Width"
              value={formData.width}
              onChangeText={(value) => updateField('width', value)}
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, styles.thirdWidth]}
              placeholder="Height"
              value={formData.height}
              onChangeText={(value) => updateField('height', value)}
              keyboardType="numeric"
            />
          </View>
          
          <TextInput
            style={styles.input}
            placeholder="Weight (lbs)"
            value={formData.weight}
            onChangeText={(value) => updateField('weight', value)}
            keyboardType="numeric"
          />
        </View>

        {/* Pricing Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pricing</Text>
          <TextInput
            style={styles.input}
            placeholder="Your Bid Price ($)"
            value={formData.bidPrice}
            onChangeText={(value) => updateField('bidPrice', value)}
            keyboardType="numeric"
          />
        </View>

        {/* Deadline Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Deadline</Text>
          
          {/* Date and Time Selection Buttons */}
          <View style={styles.dateTimeContainer}>
            <TouchableOpacity
              style={styles.dateTimeButton}
              onPress={() => setShowDeadlineDatePicker(true)}
            >
              <Ionicons name="calendar-outline" size={20} color="#007AFF" />
              <Text style={styles.dateTimeButtonText}>
                {deadlineDate.toLocaleDateString()}
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.dateTimeButton}
              onPress={() => setShowDeadlineTimePicker(true)}
            >
              <Ionicons name="time-outline" size={20} color="#007AFF" />
              <Text style={styles.dateTimeButtonText}>
                {deadlineDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
              </Text>
            </TouchableOpacity>
          </View>
          
          {/* Date Picker */}
          {showDeadlineDatePicker && (
            <DateTimePicker
              value={deadlineDate}
              mode="date"
              display="default"
              minimumDate={new Date()}
              onChange={(event, selectedDate) => {
                setShowDeadlineDatePicker(false); // Always dismiss on both platforms
                if (selectedDate && event.type !== 'dismissed') {
                  // Keep the same time, just update the date
                  const newDate = new Date(selectedDate);
                  newDate.setHours(deadlineDate.getHours());
                  newDate.setMinutes(deadlineDate.getMinutes());
                  setDeadlineDate(newDate);
                }
              }}
            />
          )}
          
          {/* Time Picker */}
          {showDeadlineTimePicker && (
            <DateTimePicker
              value={deadlineDate}
              mode="time"
              display="default"
              onChange={(event, selectedTime) => {
                setShowDeadlineTimePicker(false); // Always dismiss on both platforms
                if (selectedTime && event.type !== 'dismissed') {
                  // Keep the same date, just update the time
                  const newDate = new Date(deadlineDate);
                  newDate.setHours(selectedTime.getHours());
                  newDate.setMinutes(selectedTime.getMinutes());
                  setDeadlineDate(newDate);
                }
              }}
            />
          )}
          
          <Text style={styles.helperText}>
            Select when you need this delivered by
          </Text>
        </View>

        {/* Additional Notes */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Additional Notes (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Any special instructions or notes..."
            value={formData.notes}
            onChangeText={(value) => updateField('notes', value)}
            multiline={true}
            numberOfLines={4}
          />
        </View>

        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          <Text style={styles.submitButtonText}>
            {loading ? 'Creating Order...' : 'Create Package Order'}
          </Text>
        </TouchableOpacity>

        <View style={styles.bottomPadding} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: '#333',
  },
  section: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#007AFF',
  },
  subTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    color: '#666',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  thirdWidth: {
    width: '31%',
  },
  submitButton: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  bottomPadding: {
    height: 20,
  },
  notice: {
    backgroundColor: '#e8f4fd',
    padding: 10,
    borderRadius: 8,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  noticeText: {
    color: '#0056b3',
    fontSize: 14,
  },
  suggestionsContainer: {
    backgroundColor: '#fff',
    borderRadius: 8,
    marginTop: -10,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  suggestionsList: {
    maxHeight: 200,
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  suggestionText: {
    fontSize: 14,
    color: '#333',
  },
  helperText: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  dateTimeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 12,
  },
  dateTimeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#007AFF',
    borderRadius: 8,
    backgroundColor: '#f8f9ff',
    gap: 8,
  },
  dateTimeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
}); 