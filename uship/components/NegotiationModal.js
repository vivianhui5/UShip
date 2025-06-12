import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AddressInput from './AddressInput';

const NegotiationModal = ({
  visible,
  onClose,
  order,
  currentUser,
  onSubmit
}) => {
  const [negotiationType, setNegotiationType] = useState('accept'); // 'accept' or 'counter'
  const [pickupAddress, setPickupAddress] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [proposedPrice, setProposedPrice] = useState('');

  useEffect(() => {
    if (order && visible) {
      // Pre-populate with order data
      setPickupAddress(order.pickupAddress || '');
      setDestinationAddress(order.destinationAddress || '');
      setProposedPrice(order.bidPrice?.toString() || '');
      setNegotiationType('accept');
    }
  }, [order, visible]);

  const handleSubmit = async () => {
    if (negotiationType === 'counter') {
      // Validate required fields for counter-offer
      if (!pickupAddress.trim()) {
        Alert.alert('Error', 'Please enter a pickup address');
        return;
      }
      if (!destinationAddress.trim()) {
        Alert.alert('Error', 'Please enter a destination address');
        return;
      }
      if (!proposedPrice.trim()) {
        Alert.alert('Error', 'Please enter a proposed price');
        return;
      }
      
      const price = parseFloat(proposedPrice);
      if (isNaN(price) || price <= 0) {
        Alert.alert('Error', 'Please enter a valid price');
        return;
      }
    }

    const negotiationData = {
      orderId: order.id,
      type: negotiationType,
      pickupAddress: pickupAddress.trim(),
      destinationAddress: destinationAddress.trim(),
      proposedPrice: negotiationType === 'counter' ? parseFloat(proposedPrice) : order.bidPrice,
      driverInfo: {
        driverId: currentUser.id,
        driverName: currentUser.username,
        driverEmail: currentUser.email
      }
    };

    await onSubmit(negotiationData);
    onClose();
  };

  const resetForm = () => {
    setNegotiationType('accept');
    setPickupAddress('');
    setDestinationAddress('');
    setProposedPrice('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  if (!order) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={handleClose}
          >
            <Ionicons name="close" size={24} color="#007AFF" />
          </TouchableOpacity>
          <Text style={styles.title}>Make Offer</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.orderInfo}>
            <Text style={styles.orderTitle}>Order #{order.id.slice(-6)}</Text>
            <Text style={styles.orderDetail}>From: {order.pickupAddress}</Text>
            <Text style={styles.orderDetail}>To: {order.destinationAddress}</Text>
            <Text style={styles.orderDetail}>Package: {order.packageDescription}</Text>
            <Text style={styles.orderDetail}>Customer Price: ${order.bidPrice}</Text>
          </View>

          {/* Negotiation Type Selection */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Your Offer</Text>
            
            <TouchableOpacity
              style={[
                styles.radioOption,
                negotiationType === 'accept' && styles.selectedOption
              ]}
              onPress={() => setNegotiationType('accept')}
            >
              <View style={styles.radioButton}>
                {negotiationType === 'accept' && <View style={styles.radioSelected} />}
              </View>
              <View style={styles.radioContent}>
                <Text style={styles.radioTitle}>Accept as-is</Text>
                <Text style={styles.radioSubtitle}>
                  Immediately accept the order with current terms: ${order.bidPrice}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.radioOption,
                negotiationType === 'counter' && styles.selectedOption
              ]}
              onPress={() => setNegotiationType('counter')}
            >
              <View style={styles.radioButton}>
                {negotiationType === 'counter' && <View style={styles.radioSelected} />}
              </View>
              <View style={styles.radioContent}>
                <Text style={styles.radioTitle}>Make counter-offer</Text>
                <Text style={styles.radioSubtitle}>
                  Propose changes to pickup, destination, or price
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Counter-offer Details */}
          {negotiationType === 'counter' && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Counter-offer Details</Text>
              
              <AddressInput
                label="Pickup Address"
                placeholder="Enter pickup address"
                value={pickupAddress}
                onChangeText={setPickupAddress}
                onSelectAddress={(address) => setPickupAddress(address.display_name)}
                style={styles.input}
                required
              />

              <AddressInput
                label="Destination Address"
                placeholder="Enter destination address"
                value={destinationAddress}
                onChangeText={setDestinationAddress}
                onSelectAddress={(address) => setDestinationAddress(address.display_name)}
                style={styles.input}
                required
              />

              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Proposed Price *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter your price"
                  value={proposedPrice}
                  onChangeText={setProposedPrice}
                  keyboardType="numeric"
                />
              </View>
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleClose}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.submitButton}
            onPress={handleSubmit}
          >
            <Text style={styles.submitButtonText}>
              {negotiationType === 'accept' ? 'Accept Order' : 'Send Counter-Offer'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e5e9',
  },
  closeButton: {
    padding: 5,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  placeholder: {
    width: 34,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  orderInfo: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 12,
    marginTop: 20,
    marginBottom: 24,
  },
  orderTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  orderDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 16,
    borderWidth: 2,
    borderColor: '#e1e5e9',
    borderRadius: 12,
    marginBottom: 12,
  },
  selectedOption: {
    borderColor: '#007AFF',
    backgroundColor: '#f0f8ff',
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ccc',
    marginRight: 12,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#007AFF',
  },
  radioContent: {
    flex: 1,
  },
  radioTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  radioSubtitle: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#e1e5e9',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  input: {
    marginBottom: 16,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: '#e1e5e9',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e1e5e9',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#666',
  },
  submitButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: '#007AFF',
    alignItems: 'center',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#fff',
  },
});

export default NegotiationModal; 