import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, TextInput, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AddressInput from '../components/AddressInput';
import ShippingEstimates from '../components/ShippingEstimates';
import PaymentMethodsModal from '../components/PaymentMethodsModal';
import { createOrder } from '../services/orderServiceNew';
import { useAuth } from '../context/AuthContext';
import { getShippingEstimates, canFetchEstimates } from '../services/shippingServiceNew';
import { getCoordinatesWithCache } from '../utils/distanceUtilsNew';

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
  const getTwoDaysFromNow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 2);
    date.setHours(23, 59, 0, 0); // End of day
    return date;
  };
  
  const [selectedDate, setSelectedDate] = useState(getTwoDaysFromNow());
  const [carrierEstimates, setCarrierEstimates] = useState([]);
  const [loadingEstimates, setLoadingEstimates] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Function to calculate estimated price
  const calculateEstimatedPrice = () => {
    // Basic pricing logic - can be enhanced
    const basePrice = 25;
    const weightMultiplier = formData.weight ? parseFloat(formData.weight) * 0.5 : 0;
    return Math.max(basePrice + weightMultiplier, 25);
  };

  // Fetch shipping estimates when form data changes
  useEffect(() => {
    const fetchEstimates = async () => {
      if (!canFetchEstimates(formData)) {
        setCarrierEstimates([]);
        return;
      }

      setLoadingEstimates(true);
      try {
        const estimates = await getShippingEstimates({
          fromAddress: formData.pickupAddress,
          toAddress: formData.destinationAddress,
          parcel: {
            length: parseFloat(formData.length) || 12,
            width: parseFloat(formData.width) || 12,
            height: parseFloat(formData.height) || 6,
            weight: parseFloat(formData.weight) || 1
          }
        });
        setCarrierEstimates(estimates);
      } catch (error) {
        console.error('Error fetching shipping estimates:', error);
        setCarrierEstimates([]);
      } finally {
        setLoadingEstimates(false);
      }
    };

    // Debounce the API call to avoid too many requests
    const timeoutId = setTimeout(fetchEstimates, 1000);
    return () => clearTimeout(timeoutId);
  }, [formData.pickupAddress, formData.destinationAddress, formData.weight, formData.length, formData.width, formData.height]);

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

      // Get coordinates for pickup and destination addresses
      let pickupCoords = null;
      let destinationCoords = null;
      
      try {
        const cache = {};
        const setCacheCallback = () => {}; // No-op for simple usage
        
        console.log('🌍 Getting coordinates for addresses...');
        [pickupCoords, destinationCoords] = await Promise.all([
          getCoordinatesWithCache(formData.pickupAddress, cache, setCacheCallback),
          getCoordinatesWithCache(formData.destinationAddress, cache, setCacheCallback)
        ]);
        
        console.log('📍 Pickup coordinates:', pickupCoords);
        console.log('📍 Destination coordinates:', destinationCoords);
      } catch (coordError) {
        console.warn('⚠️ Could not get coordinates for addresses:', coordError);
        // Continue without coordinates - they're not essential for order creation
      }

      const orderData = {
        customerId: customerProfile.id,
        customerName: customerProfile.username,
        customerEmail: customerProfile.email,
        pickupAddress: formData.pickupAddress,
        destinationAddress: formData.destinationAddress,
        pickupCoords: pickupCoords,
        destinationCoords: destinationCoords,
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
        paymentMethodId: selectedPaymentMethod?.id, // Use .id since we now store the full object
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
                weight: '',
                length: '',
                width: '',
                height: '',
                notes: '',
                bidPrice: '',
              });
              setSelectedDate(getTwoDaysFromNow()); // Reset to 2 days from now, end of day
              setSelectedPaymentMethod(null); // Clear selected payment method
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
        <View style={styles.iconContainer}>
          <Ionicons name="cash" size={20} color="#434fa8" />
        </View>
        <Text style={styles.sectionTitle}>Price & Deadline</Text>
      </View>
      
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Bid Price ($)</Text>
        <View style={styles.inputWrapper}>
          <Ionicons name="wallet" size={20} color="#434fa8" style={styles.inputIcon} />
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

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Delivery Deadline</Text>
        
        {/* Date Selection Button */}
        <TouchableOpacity 
          style={styles.datePickerButton}
          onPress={() => setShowDatePicker(true)}
        >
          <Ionicons name="calendar" size={20} color="#434fa8" />
          <View style={styles.datePickerContent}>
            <Text style={styles.datePickerText}>
              {selectedDate.toLocaleDateString('en-US', { 
                weekday: 'short', 
                month: 'short', 
                day: 'numeric',
                year: selectedDate.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
              })} by {(() => {
                const hour = selectedDate.getHours();
                if (hour === 9) return 'Morning';
                if (hour === 15) return 'Afternoon';
                return 'End of Day';
              })()}
            </Text>
            <Text style={styles.datePickerSubtext}>
              {(() => {
                const today = new Date();
                const diffTime = selectedDate.getTime() - today.getTime();
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                
                if (diffDays === 0) return 'Today';
                if (diffDays === 1) return 'Tomorrow';
                if (diffDays === 2) return '2 days';
                if (diffDays <= 7) return `${diffDays} days`;
                return `${Math.ceil(diffDays / 7)} week${Math.ceil(diffDays / 7) > 1 ? 's' : ''}`;
              })()}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#666" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderPaymentMethodSection = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.iconContainer}>
          <Ionicons name="card" size={20} color="#434fa8" />
        </View>
        <Text style={styles.sectionTitle}>Payment Method</Text>
      </View>
      <TouchableOpacity 
        style={[styles.paymentButton, selectedPaymentMethod && styles.selectedPaymentMethod]}
        onPress={() => setShowPaymentModal(true)}
      >
        {selectedPaymentMethod ? (
          <View style={styles.selectedPaymentMethodContent}>
            <View style={styles.cardInfo}>
              <Ionicons name="card" size={20} color="#434fa8" />
              <Text style={styles.selectedCardText}>
                {selectedPaymentMethod.brand?.toUpperCase()} •••• {selectedPaymentMethod.last4}
              </Text>
            </View>
            <View style={styles.cardExpiry}>
              <Text style={styles.cardExpiryText}>
                {selectedPaymentMethod.expMonth?.toString().padStart(2, '0')}/{selectedPaymentMethod.expYear}
              </Text>
            </View>
          </View>
        ) : (
          <Text style={styles.paymentButtonText}>Select Payment Method</Text>
        )}
        <Ionicons 
          name={selectedPaymentMethod ? "checkmark-circle" : "chevron-forward"} 
          size={20} 
          color={selectedPaymentMethod ? "#28a745" : "#666"} 
        />
      </TouchableOpacity>
    </View>
  );

  const renderPaymentMethodModal = () => (
    <PaymentMethodsModal
      visible={showPaymentModal}
      onClose={() => setShowPaymentModal(false)}
      customerId={customerProfile?.stripeCustomerId}
      onSelectPaymentMethod={(paymentMethod) => {
        console.log('Selected payment method:', paymentMethod);
        setSelectedPaymentMethod(paymentMethod); // Store full object
        setShowPaymentModal(false);
      }}
    />
  );

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Simple page title */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Create Delivery Request</Text>
        </View>
        
        <View style={styles.formContainer}>
          {/* Address Section */}
          <View style={[styles.section, styles.addressSection]}>
            <View style={styles.sectionHeader}>
              <View style={styles.iconContainer}>
                <Ionicons name="location" size={20} color="#434fa8" />
              </View>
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
              icon="location"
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
              icon="pin"
            />
          </View>

          {/* Package Details Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.iconContainer}>
                <Ionicons name="cube" size={20} color="#434fa8" />
              </View>
              <Text style={styles.sectionTitle}>Package Details</Text>
            </View>
            
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Dimensions (inches)</Text>
              <View style={styles.dimensionsContainer}>
                <View style={styles.dimensionInput}>
                  <Text style={styles.dimensionLabel}>L</Text>
                  <TextInput
                    style={styles.dimensionTextInput}
                    placeholder="Length"
                    keyboardType="numeric"
                    value={formData.length}
                    onChangeText={(text) => setFormData({...formData, length: text})}
                  />
                </View>
                <Text style={styles.dimensionSeparator}>×</Text>
                <View style={styles.dimensionInput}>
                  <Text style={styles.dimensionLabel}>W</Text>
                  <TextInput
                    style={styles.dimensionTextInput}
                    placeholder="Width"
                    keyboardType="numeric"
                    value={formData.width}
                    onChangeText={(text) => setFormData({...formData, width: text})}
                  />
                </View>
                <Text style={styles.dimensionSeparator}>×</Text>
                <View style={styles.dimensionInput}>
                  <Text style={styles.dimensionLabel}>H</Text>
                  <TextInput
                    style={styles.dimensionTextInput}
                    placeholder="Height"
                    keyboardType="numeric"
                    value={formData.height}
                    onChangeText={(text) => setFormData({...formData, height: text})}
                  />
                </View>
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
              <View style={styles.iconContainer}>
                <Ionicons name="document-text" size={20} color="#434fa8" />
              </View>
              <Text style={styles.sectionTitle}>Additional Notes</Text>
            </View>
            <View style={styles.inputWrapper}>
              <Ionicons name="create" size={20} color="#434fa8" style={[styles.inputIcon, styles.notesIcon]} />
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
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Ionicons name="car" size={24} color="#fff" />
                <Text style={styles.submitButtonText}>Create Delivery Request</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Payment Method Modal */}
      {renderPaymentMethodModal()}
      
      {/* Date Picker Modal */}
      <Modal
        visible={showDatePicker}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDatePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.datePickerModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Delivery Deadline</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowDatePicker(false)}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            {/* Simple Calendar in Modal */}
            <View style={styles.modalCalendar}>
              {(() => {
                const generateCalendar = () => {
                  const today = new Date();
                  const currentMonth = selectedDate.getMonth();
                  const currentYear = selectedDate.getFullYear();
                  
                  const firstDay = new Date(currentYear, currentMonth, 1);
                  const lastDay = new Date(currentYear, currentMonth + 1, 0);
                  const startDate = new Date(firstDay);
                  startDate.setDate(startDate.getDate() - firstDay.getDay());
                  
                  const days = [];
                  const currentDate = new Date(startDate);
                  
                  for (let i = 0; i < 42; i++) {
                    days.push(new Date(currentDate));
                    currentDate.setDate(currentDate.getDate() + 1);
                  }
                  
                  return days;
                };
                
                const calendarDays = generateCalendar();
                const today = new Date();
                const currentMonth = selectedDate.getMonth();
                const currentYear = selectedDate.getFullYear();
                
                return (
                  <>
                    {/* Month Navigation */}
                    <View style={styles.monthHeader}>
                      <TouchableOpacity 
                        onPress={() => {
                          const newDate = new Date(selectedDate);
                          newDate.setMonth(newDate.getMonth() - 1);
                          setSelectedDate(new Date(newDate.getFullYear(), newDate.getMonth(), selectedDate.getDate(), 
                                                 selectedDate.getHours(), selectedDate.getMinutes(), selectedDate.getSeconds()));
                        }}
                        style={styles.monthNavButton}
                      >
                        <Ionicons name="chevron-back" size={20} color="#434fa8" />
                      </TouchableOpacity>
                      
                      <Text style={styles.monthTitle}>
                        {selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                      </Text>
                      
                      <TouchableOpacity 
                        onPress={() => {
                          const newDate = new Date(selectedDate);
                          newDate.setMonth(newDate.getMonth() + 1);
                          setSelectedDate(new Date(newDate.getFullYear(), newDate.getMonth(), selectedDate.getDate(),
                                                 selectedDate.getHours(), selectedDate.getMinutes(), selectedDate.getSeconds()));
                        }}
                        style={styles.monthNavButton}
                      >
                        <Ionicons name="chevron-forward" size={20} color="#434fa8" />
                      </TouchableOpacity>
                    </View>
                    
                    {/* Day Headers */}
                    <View style={styles.dayHeaders}>
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                        <Text key={day} style={styles.dayHeader}>{day}</Text>
                      ))}
                    </View>
                    
                    {/* Calendar Grid */}
                    <View style={styles.calendarGrid}>
                      {calendarDays.map((day, index) => {
                        const isCurrentMonth = day.getMonth() === currentMonth;
                        const isToday = day.toDateString() === today.toDateString();
                        const isSelected = day.toDateString() === selectedDate.toDateString();
                        const isPast = day < today && !isToday;
                        
                        return (
                          <TouchableOpacity
                            key={index}
                            style={[
                              styles.calendarDay,
                              isSelected && styles.calendarDaySelected,
                              isToday && !isSelected && styles.calendarDayToday,
                              !isCurrentMonth && styles.calendarDayOtherMonth,
                              isPast && styles.calendarDayPast
                            ]}
                            onPress={() => {
                              if (!isPast) {
                                const newDate = new Date(day);
                                newDate.setHours(selectedDate.getHours(), selectedDate.getMinutes(), selectedDate.getSeconds());
                                setSelectedDate(newDate);
                              }
                            }}
                            disabled={isPast}
                          >
                            <Text style={[
                              styles.calendarDayText,
                              isSelected && styles.calendarDayTextSelected,
                              isToday && !isSelected && styles.calendarDayTextToday,
                              !isCurrentMonth && styles.calendarDayTextOtherMonth,
                              isPast && styles.calendarDayTextPast
                            ]}>
                              {day.getDate()}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                );
              })()}
            </View>
            
            {/* Time Options */}
            <View style={styles.modalTimeOptions}>
              <Text style={styles.modalTimeLabel}>Deadline Time</Text>
              <View style={styles.modalTimeButtons}>
                {[
                  { id: 'morning', label: 'Morning', time: '9:00 AM', hours: 9 },
                  { id: 'afternoon', label: 'Afternoon', time: '3:00 PM', hours: 15 },
                  { id: 'end', label: 'End of Day', time: '11:59 PM', hours: 23 }
                ].map((timeOption) => {
                  const isSelectedTime = selectedDate.getHours() === timeOption.hours || 
                                      (timeOption.id === 'end' && selectedDate.getHours() === 23);
                  
                  return (
                    <TouchableOpacity
                      key={timeOption.id}
                      style={[
                        styles.modalTimeButton,
                        isSelectedTime && styles.modalTimeButtonSelected
                      ]}
                      onPress={() => {
                        const newDate = new Date(selectedDate);
                        if (timeOption.id === 'morning') {
                          newDate.setHours(9, 0, 0, 0);
                        } else if (timeOption.id === 'afternoon') {
                          newDate.setHours(15, 0, 0, 0);
                        } else { // end of day
                          newDate.setHours(23, 59, 0, 0);
                        }
                        setSelectedDate(newDate);
                      }}
                    >
                      <Text style={[
                        styles.modalTimeButtonText,
                        isSelectedTime && styles.modalTimeButtonTextSelected
                      ]}>
                        {timeOption.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            
            <TouchableOpacity 
              style={styles.modalDoneButton}
              onPress={() => setShowDatePicker(false)}
            >
              <Text style={styles.modalDoneButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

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
    backgroundColor: '#f8f9fa',
  },
  scrollView: {
    flex: 1,
  },
  formContainer: {
    padding: 16,
  },
  section: {
    marginBottom: 20,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f2ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  inputGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 15,
    color: '#1a1a1a',
    marginBottom: 10,
    fontWeight: '600',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  inputIcon: {
    marginRight: 12,
  },
  notesIcon: {
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  input: {
    flex: 1,
    padding: 14,
    fontSize: 16,
    color: '#1a1a1a',
  },
  dimensionsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  dimensionInput: {
    flex: 1,
    alignItems: 'center',
    maxWidth: 100,
  },
  dimensionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#434fa8',
    marginBottom: 6,
  },
  dimensionTextInput: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    padding: 14,
    fontSize: 16,
    textAlign: 'center',
    width: '100%',
  },
  dimensionSeparator: {
    fontSize: 20,
    color: '#666',
    fontWeight: '500',
    alignSelf: 'center',
    marginTop: 20,
  },
  submitButton: {
    backgroundColor: '#434fa8',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    marginLeft: 12,
  },
  suggestionsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  suggestionsContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    width: '90%',
    maxHeight: 200,
    marginTop: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  addressSection: {
    position: 'relative',
    zIndex: 100,
    marginBottom: 24,
    overflow: 'visible',
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 10,
    color: '#666',
  },
  selectedPaymentMethod: {
    backgroundColor: '#f0f2ff',
    borderColor: '#434fa8',
    borderWidth: 2,
  },
  selectedPaymentMethodContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 1,
  },
  cardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedCardText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  cardExpiry: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  cardExpiryText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  paymentButton: {
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  paymentButtonText: {
    fontSize: 15,
    color: '#666',
    fontWeight: '500',
  },
  notesInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  datePickerModal: {
    backgroundColor: '#fff',
    borderRadius: 24,
    width: '90%',
    maxWidth: 400,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  modalCalendar: {
    marginTop: 16,
    padding: 14,
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  monthNavButton: {
    padding: 6,
    backgroundColor: '#f0f2ff',
    borderRadius: 12,
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  dayHeaders: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 14,
  },
  dayHeader: {
    fontSize: 13,
    color: '#666',
    fontWeight: '600',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  calendarDay: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 3,
    borderRadius: 12,
  },
  calendarDaySelected: {
    backgroundColor: '#434fa8',
    borderColor: '#434fa8',
    borderWidth: 2,
  },
  calendarDayToday: {
    backgroundColor: '#f0f2ff',
    borderColor: '#434fa8',
    borderWidth: 2,
  },
  calendarDayOtherMonth: {
    opacity: 0.4,
  },
  calendarDayPast: {
    opacity: 0.3,
  },
  calendarDayText: {
    fontSize: 15,
    color: '#1a1a1a',
    fontWeight: '600',
  },
  calendarDayTextSelected: {
    color: '#fff',
  },
  calendarDayTextToday: {
    color: '#434fa8',
  },
  calendarDayTextOtherMonth: {
    color: '#999',
  },
  calendarDayTextPast: {
    color: '#ccc',
  },
  modalTimeOptions: {
    marginTop: 16,
    padding: 14,
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  modalTimeLabel: {
    fontSize: 15,
    color: '#1a1a1a',
    marginBottom: 10,
    fontWeight: '600',
  },
  modalTimeButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
  },
  modalTimeButton: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginVertical: 3,
    marginHorizontal: 2,
  },
  modalTimeButtonSelected: {
    backgroundColor: '#434fa8',
    borderColor: '#434fa8',
  },
  modalTimeButtonText: {
    fontSize: 13,
    color: '#1a1a1a',
    fontWeight: '600',
  },
  modalTimeButtonTextSelected: {
    color: '#fff',
  },
  modalDoneButton: {
    backgroundColor: '#434fa8',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    marginTop: 20,
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  modalDoneButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginTop: 10,
  },
  datePickerContent: {
    flex: 1,
    marginLeft: 14,
  },
  datePickerText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  datePickerSubtext: {
    fontSize: 13,
    color: '#666',
    marginTop: 3,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  closeButton: {
    padding: 6,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
  },
  pageHeader: {
    paddingTop: 60, // Add top padding to prevent cutoff
    paddingBottom: 10,
    paddingLeft: 26, // Match other screens alignment
    backgroundColor: '#f8f9fa',
    alignItems: 'flex-start',
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
  },
}); 