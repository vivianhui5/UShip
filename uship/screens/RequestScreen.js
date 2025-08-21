import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, TextInput, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AddressInput from '../components/AddressInput';
import PaymentMethodsModal from '../components/PaymentMethodsModal';
import { createOrder } from '../services/orderServiceNew';
import { getCustomerPaymentMethods } from '../services/paymentServiceNew';
import { useAuth } from '../context/AuthContext';
import { formatVerificationCode } from '../utils/codeUtils';

import { getCoordinatesWithCache } from '../utils/distanceUtilsNew';

export default function RequestScreen({ navigation }) {
  const { customerProfile } = useAuth();
  
  // Refs for address inputs
  const pickupAddressRef = useRef(null);
  const destinationAddressRef = useRef(null);
  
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
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showPackageIdModal, setShowPackageIdModal] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState(null);
  const [createdVerificationCode, setCreatedVerificationCode] = useState(null);

  // Load default payment method when component mounts
  useEffect(() => {
    if (customerProfile?.stripeCustomerId) {
      loadDefaultPaymentMethod();
    }
  }, [customerProfile?.stripeCustomerId]);

  const loadDefaultPaymentMethod = async () => {
    try {
      const methods = await getCustomerPaymentMethods(customerProfile.stripeCustomerId);
      if (methods && methods.length > 0) {
        // Find the default payment method
        const defaultMethod = methods.find(method => method.isDefault);
        if (defaultMethod) {
          console.log('Auto-selecting default payment method:', defaultMethod);
          setSelectedPaymentMethod(defaultMethod);
        }
      }
    } catch (error) {
      console.error('Error loading default payment method:', error);
      // Don't show error to user, just log it
    }
  };

  // Function to calculate estimated price
  const calculateEstimatedPrice = () => {
    // Basic pricing logic - can be enhanced
    const basePrice = 25;
    const weightMultiplier = formData.weight ? parseFloat(formData.weight) * 0.5 : 0;
    return Math.max(basePrice + weightMultiplier, 25);
  };

  // Function to check if all required fields are completed
  const isFormComplete = () => {
    return (
      formData.pickupAddress?.trim() &&
      formData.destinationAddress?.trim() &&
      formData.length?.trim() &&
      formData.width?.trim() &&
      formData.height?.trim() &&
      formData.weight?.trim() &&
      formData.bidPrice?.trim() &&
      selectedPaymentMethod
    );
  };



  const handleSubmit = async () => {
    if (!customerProfile) {
      Alert.alert('Error', 'Please log in to submit a request');
      return;
    }

    // Validate all required fields
    if (!formData.pickupAddress || !formData.pickupAddress.trim()) {
      Alert.alert('Required Field', 'Please enter the pickup address');
      return;
    }

    if (!formData.destinationAddress || !formData.destinationAddress.trim()) {
      Alert.alert('Required Field', 'Please enter the destination address');
      return;
    }

    if (!formData.length || !formData.length.trim()) {
      Alert.alert('Required Field', 'Please enter the package length');
      return;
    }

    if (!formData.width || !formData.width.trim()) {
      Alert.alert('Required Field', 'Please enter the package width');
      return;
    }

    if (!formData.height || !formData.height.trim()) {
      Alert.alert('Required Field', 'Please enter the package height');
      return;
    }

    if (!formData.weight || !formData.weight.trim()) {
      Alert.alert('Required Field', 'Please enter the package weight');
      return;
    }

    if (!formData.bidPrice || !formData.bidPrice.trim()) {
      Alert.alert('Required Field', 'Please enter your bid price');
      return;
    }

    if (!selectedPaymentMethod) {
      Alert.alert('Required Field', 'Please select a payment method');
      return;
    }

    // Validate numeric values
    const length = parseFloat(formData.length);
    const width = parseFloat(formData.width);
    const height = parseFloat(formData.height);
    const weight = parseFloat(formData.weight);
    const bidPrice = parseFloat(formData.bidPrice);

    if (isNaN(length) || length <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid length greater than 0');
      return;
    }

    if (isNaN(width) || width <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid width greater than 0');
      return;
    }

    if (isNaN(height) || height <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid height greater than 0');
      return;
    }

    if (isNaN(weight) || weight <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid weight greater than 0');
      return;
    }

    if (isNaN(bidPrice) || bidPrice <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid bid price greater than 0');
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

      console.log('🔍 Customer profile for order:', {
        id: customerProfile.id,
        fullName: customerProfile.fullName,
        username: customerProfile.username,
        email: customerProfile.email
      });

      // Generate verification code (will also be generated server-side as backup)
      const generateVerificationCode = () => {
        return Math.floor(1000000000 + Math.random() * 9000000000).toString();
      };

      const orderData = {
        customerId: customerProfile.id,
        customerName: customerProfile.fullName || customerProfile.username,
        userName: customerProfile.fullName || customerProfile.username, // Also add userName for compatibility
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

      console.log('🔍 Customer name being saved:', orderData.customerName);
      console.log('📋 Full order data:', orderData);
      
      const orderResult = await createOrder(orderData);
      console.log('📦 Order created successfully:', orderResult);
      console.log('🔢 Verification code generated:', orderResult.verificationCode);

      // Clear the form immediately after successful order creation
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
      setSelectedDate(getTwoDaysFromNow());
      setSelectedPaymentMethod(null);

      // Show package ID modal with verification code
      setCreatedOrderId(orderResult.orderId);
      setCreatedVerificationCode(orderResult.verificationCode);
      console.log('🎯 Setting verification code for modal:', orderResult.verificationCode);
      setShowPackageIdModal(true);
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
        <Text style={styles.label}>Bid Price ($) *</Text>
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
        <Text style={styles.sectionTitle}>Payment Method *</Text>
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
      onClose={() => {
        setShowPaymentModal(false);
        // Refresh default payment method in case user changed it
        if (customerProfile?.stripeCustomerId) {
          loadDefaultPaymentMethod();
        }
      }}
      onOpen={() => {
        // Clear selected payment method when modal opens to ensure fresh state
        setSelectedPaymentMethod(null);
      }}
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
          {/* Required Fields Note */}
          <View style={styles.requiredNote}>
            <Text style={styles.requiredNoteText}>* Required fields</Text>
          </View>
          
          {/* Address Section */}
          <View style={[styles.section, styles.addressSection]}>
            <View style={styles.sectionHeader}>
              <View style={styles.iconContainer}>
                <Ionicons name="location" size={20} color="#434fa8" />
              </View>
              <Text style={styles.sectionTitle}>Addresses</Text>
            </View>
            
            <View style={styles.addressInputsContainer}>
              <AddressInput
                ref={pickupAddressRef}
                label="Pickup Address *"
                value={formData.pickupAddress}
                onChangeText={(text) => setFormData({...formData, pickupAddress: text})}
                onSelectAddress={(place) => {
                  console.log('Selected pickup address:', place);
                  setFormData({...formData, pickupAddress: place.formatted_address});
                }}
                onAddressSelected={(place) => {
                  // Auto-focus to destination address after selecting pickup
                  setTimeout(() => {
                    if (destinationAddressRef.current) {
                      destinationAddressRef.current.focus();
                      // Add a small visual feedback that focus has moved
                      console.log('Auto-focusing to destination address');
                    }
                  }, 150); // Slightly longer delay for better UX
                }}
                placeholder="Enter pickup address"
                icon="location"
              />

              <AddressInput
                ref={destinationAddressRef}
                label="Destination Address *"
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
              <Text style={styles.label}>Dimensions (inches) *</Text>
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
              <Text style={styles.label}>Weight (lbs) *</Text>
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

          {/* Terms and Conditions Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.iconContainer}>
                <Ionicons name="shield-checkmark" size={20} color="#434fa8" />
              </View>
              <Text style={styles.sectionTitle}>Terms & Conditions</Text>
            </View>
            
            <View style={styles.termsContainer}>
              <TouchableOpacity
                style={styles.termsButton}
                onPress={() => setShowTermsModal(true)}
              >
                <Text style={styles.termsButtonText}>View Full Terms</Text>
              </TouchableOpacity>
              
              <View style={styles.agreementContainer}>
                <TouchableOpacity
                  style={styles.checkboxContainer}
                  onPress={() => setAgreedToTerms(!agreedToTerms)}
                >
                  <View style={[styles.checkbox, agreedToTerms && styles.checkboxChecked]}>
                    {agreedToTerms && (
                      <Ionicons name="checkmark" size={16} color="#fff" />
                    )}
                  </View>
                  <Text style={styles.agreementText}>
                    I agree to the terms and conditions
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity 
            style={[styles.submitButton, (!isFormComplete() || !agreedToTerms || loading) && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={!isFormComplete() || !agreedToTerms || loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : !isFormComplete() ? (
              <>
                <Ionicons name="car" size={24} color="#fff" />
                <Text style={styles.submitButtonText}>Complete Required Fields</Text>
              </>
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
      
      {/* Terms and Conditions Modal */}
      <Modal
        visible={showTermsModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowTermsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.termsModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Terms & Conditions</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowTermsModal(false)}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <ScrollView 
              style={styles.termsContent} 
              showsVerticalScrollIndicator={true}
              contentContainerStyle={styles.termsContentContainer}
            >
              <View style={styles.termsSection}>
                <Text style={styles.termsSectionTitle}>1. Prohibited Items</Text>
                <Text style={styles.termsText}>
                  Customers may not send the following items through BoxRides:
                </Text>
                <Text style={styles.termsText}>
                  • <Text style={styles.highlightText}>Illegal goods</Text>: narcotics, controlled substances, counterfeit items, stolen property.
                </Text>
                <Text style={styles.termsText}>
                  • <Text style={styles.highlightText}>Dangerous goods</Text>: explosives, firearms, ammunition, fireworks, flammable liquids, toxic or corrosive substances.
                </Text>
                <Text style={styles.termsText}>
                  • <Text style={styles.highlightText}>Perishable items</Text>: raw food, live animals, plants, or anything requiring refrigeration.
                </Text>
                <Text style={styles.termsText}>
                  • <Text style={styles.highlightText}>Hazardous materials</Text>: chemicals, batteries not packaged for safe transit, pressurized gases.
                </Text>
                <Text style={styles.termsText}>
                  • <Text style={styles.highlightText}>High-value or irreplaceable items</Text>: cash, checks, jewelry, precious metals, antiques, artwork, or sensitive electronics unless properly insured.
                </Text>
                <Text style={styles.termsText}>
                  • <Text style={styles.highlightText}>Personal data or documents</Text>: passports, government IDs, birth certificates, credit cards, or other sensitive records.
                </Text>
              </View>

              <View style={styles.termsSection}>
                <Text style={styles.termsSectionTitle}>2. Packaging Responsibility</Text>
                <Text style={styles.termsText}>
                  Customers are solely responsible for ensuring that items are securely packaged, sealed, and labeled to withstand normal transport conditions. BoxRides is not liable for damage caused by inadequate packaging.
                </Text>
              </View>

              <View style={styles.termsSection}>
                <Text style={styles.termsSectionTitle}>3. Liability Limitations</Text>
                <Text style={styles.termsText}>
                  BoxRides acts only as a platform connecting drivers and customers. Drivers are independent contractors, not employees.
                </Text>
                <Text style={styles.termsText}>
                  BoxRides is not liable for loss, damage, theft, or delay of items, except as required by applicable law.
                </Text>
                <Text style={styles.termsText}>
                  Maximum liability for any shipment, if applicable, will not exceed $100 or the declared value of the item (whichever is less) unless additional insurance is purchased.
                </Text>
                <Text style={styles.termsText}>
                  Customers assume all risk for prohibited shipments. If prohibited items are discovered, BoxRides may cancel the delivery, report to authorities, and/or ban the customer's account.
                </Text>
              </View>

              <View style={styles.termsSection}>
                <Text style={styles.termsSectionTitle}>4. Driver Discretion</Text>
                <Text style={styles.termsText}>
                  Drivers may refuse to accept any package they reasonably believe is unsafe, prohibited, or improperly packaged.
                </Text>
              </View>

              <View style={styles.termsSection}>
                <Text style={styles.termsSectionTitle}>5. Compliance</Text>
                <Text style={styles.termsText}>
                  Customers agree to comply with all applicable laws and regulations governing shipments, including export controls and local delivery rules.
                </Text>
              </View>
            </ScrollView>

          </View>
        </View>
      </Modal>

      {/* Package ID Modal */}
      <Modal
        visible={showPackageIdModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowPackageIdModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.packageIdModal}>
            <ScrollView 
              style={styles.packageIdContent} 
              showsVerticalScrollIndicator={true}
              contentContainerStyle={styles.packageIdContentContainer}
            >
              {/* Close Button - Positioned absolutely */}
              <TouchableOpacity 
                style={styles.closeButtonAbsolute}
                onPress={() => setShowPackageIdModal(false)}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
              {/* Success Message */}
              <View style={styles.successSection}>
                <View style={styles.successIcon}>
                  <Ionicons name="checkmark-circle" size={48} color="#10b981" />
                </View>
                <Text style={styles.successTitle}>Delivery Request Successfully Created!</Text>
                <Text style={styles.successSubtitle}>
                  You'll receive notifications when drivers accept your delivery request.
                </Text>
              </View>

              {/* Verification Code Section */}
              <View style={styles.packageIdSection}>
                <Text style={styles.packageIdLabel}>Verification Code:</Text>
                <Text style={styles.packageIdText}>
                  {createdVerificationCode ? 
                    formatVerificationCode(createdVerificationCode) : 
                    'Loading...'
                  }
                </Text>
                <Text style={styles.packageIdNote}>
                  Drivers will need this verification code written on your package to pickup your package. You can also find this code in the My Packages screen.
                </Text>
              </View>
              
              {/* Instructions Section */}
              <View style={styles.instructionsSection}>
                <Text style={styles.instructionsTitle}>📦 Package Labeling Instructions:</Text>
                <Text style={styles.instructionsText}>
                  • Write this verification code clearly on your package with a permanent marker
                </Text>
                <Text style={styles.instructionsText}>
                  • Or tape a printed label with this verification code
                </Text>
                <Text style={styles.instructionsText}>
                  • Make sure the verification code is visible and won't come off during transport
                </Text>
                <Text style={styles.instructionsText}>
                  • No need to label anything else on the package – no address, barcode, etc.
                </Text>
              </View>

              {/* Eligibility Section */}
              <View style={styles.eligibilitySection}>
                <Text style={styles.eligibilityTitle}>✅ Package Eligibility:</Text>
                <Text style={styles.eligibilityText}>
                  • Ensure your package meets size and weight requirements
                </Text>
                <Text style={styles.eligibilityText}>
                  • Verify no prohibited items are included
                </Text>
                <Text style={styles.eligibilityText}>
                  • Package must be properly sealed and secure
                </Text>
              </View>

              {/* Continue Button */}
              <TouchableOpacity
                style={styles.continueButton}
                onPress={() => {
                  setShowPackageIdModal(false);
                  navigation.navigate('My Packages');
                }}
              >
                <Text style={styles.continueButtonText}>Continue to My Packages</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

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

      {/* AddressInput now handles its own suggestions modal */}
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
  // AddressInput now handles its own suggestions modal
  addressSection: {
    position: 'relative',
    zIndex: 100,
    marginBottom: 24,
    overflow: 'visible',
  },
  addressInputsContainer: {
    gap: 16,
    position: 'relative',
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
    marginRight: 20,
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
    paddingHorizontal: 20,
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
    paddingTop: 15,
    paddingBottom: 14,
    paddingHorizontal: 24,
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
  closeButtonAbsolute: {
    position: 'absolute',
    top: 16,
    right: 16,
    padding: 8,
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    zIndex: 10,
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
  requiredNote: {
    paddingHorizontal: 26,
    paddingVertical: 12,
    backgroundColor: '#f0f2ff',
    borderRadius: 12,
    marginBottom: 16,
    marginHorizontal: 16,
  },
  requiredNoteText: {
    fontSize: 14,
    color: '#434fa8',
    fontWeight: '500',
    textAlign: 'center',
  },
  
  // Terms and Conditions Styles
  termsContainer: {
    gap: 16,
  },
  termsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  termsIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#f0f2ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  termsHeaderText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  termsButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  termsButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  agreementContainer: {
    marginTop: 8,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#434fa8',
    backgroundColor: 'transparent',
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#434fa8',
  },
  agreementText: {
    fontSize: 15,
    color: '#1a1a1a',
    fontWeight: '500',
  },
  
  // Terms Modal Styles
  termsModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '90%',
    height: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  termsContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 20,
  },
  termsContentContainer: {
    paddingBottom: 20,
  },
  termsSection: {
    marginBottom: 24,
  },
  termsSectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  termsText: {
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
    marginBottom: 8,
  },
  highlightText: {
    fontWeight: '700',
    color: '#dc2626',
  },
  termsModalFooter: {
    padding: 24,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  termsModalButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  termsModalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  
  // Package ID Modal Styles
  packageIdModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '90%',
    height: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
  },
  packageIdContent: {
    flex: 1,
  },
  packageIdContentContainer: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 24,
  },
  successSection: {
    alignItems: 'center',
    marginBottom: 16,
    paddingVertical: 16,
  },
  successIcon: {
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#10b981',
    marginBottom: 8,
    textAlign: 'center',
  },
  successSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  packageIdSection: {
    alignItems: 'center',
    marginBottom: 24,
    paddingVertical: 32,
    paddingHorizontal: 24,
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#434fa8',
    borderStyle: 'dashed',
  },
  packageIdLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  packageIdText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#434fa8',
    fontFamily: 'monospace',
    letterSpacing: 1,
    backgroundColor: '#f0f2ff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#434fa8',
    marginBottom: 12,
  },
  packageIdNote: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  instructionsSection: {
    marginBottom: 24,
  },
  instructionsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  instructionsText: {
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
    marginBottom: 8,
  },
  eligibilitySection: {
    marginBottom: 24,
  },
  eligibilityTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  eligibilityText: {
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
    marginBottom: 8,
  },
  continueButton: {
    backgroundColor: '#434fa8',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#434fa8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
}); 