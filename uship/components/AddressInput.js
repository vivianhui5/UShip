import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as AddressUtils from '../utils/addressUtilsNew';

export default function AddressInput({ 
  label,
  placeholder,
  value,
  onChangeText,
  onSelectAddress,
  style,
  icon = "location-outline"
}) {
  const [predictions, setPredictions] = useState([]);
  const [showPredictions, setShowPredictions] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const searchAddress = async (text) => {
    console.log('🔍 Searching for address:', text);
    onChangeText(text);
    
    if (!text.trim()) {
      setPredictions([]);
      setShowPredictions(false);
      return;
    }

    try {
      const addresses = await AddressUtils.searchAddresses(text, 5);
      console.log('📍 AddressInput received addresses:', addresses);
      
      if (addresses && addresses.length > 0) {
        // Convert to the format expected by the UI
        const uiPredictions = addresses.map(addr => ({
          place_id: addr.place_id,
          description: addr.display_name || addr.formatted_address,
          structured_formatting: {
            main_text: addr.display_name || addr.formatted_address,
            secondary_text: ''
          }
        }));
        
        console.log('📍 UI predictions formatted:', uiPredictions);
        setPredictions(uiPredictions);
        setShowPredictions(true);
      } else {
        setPredictions([]);
        setShowPredictions(false);
      }
    } catch (error) {
      console.error('Error fetching address predictions:', error);
      setPredictions([]);
      setShowPredictions(false);
    }
  };

  const handleSelectAddress = async (placeId) => {
    try {
      const placeDetails = await AddressUtils.getPlaceDetails(placeId);
      console.log('📍 Selected address details:', placeDetails);
      
      if (placeDetails) {
        const address = placeDetails.formatted_address;
        onChangeText(address);
        onSelectAddress(placeDetails);
        setShowPredictions(false);
        setPredictions([]);
        setIsFocused(false);
      }
    } catch (error) {
      console.error('Error fetching place details:', error);
    }
  };

  const handleClear = () => {
    onChangeText('');
    setPredictions([]);
    setShowPredictions(false);
    setIsFocused(false);
  };

  return (
    <View style={[styles.container, style]}>
      <View style={styles.inputGroup}>
      <Text style={styles.label}>{label}</Text>
        <View style={[
          styles.inputWrapper, 
          isFocused && styles.inputWrapperFocused,
          value && styles.inputWrapperWithValue
        ]}>
          <Ionicons name={icon} size={20} color={isFocused ? "#007AFF" : "#666"} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          value={value}
          onChangeText={searchAddress}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              // Delay blur to allow prediction selection
              setTimeout(() => setIsFocused(false), 200);
            }}
          autoCapitalize="none"
          autoCorrect={false}
            placeholderTextColor="#999"
        />
        {value ? (
          <TouchableOpacity 
              onPress={handleClear}
            style={styles.clearButton}
          >
              <Ionicons name="close-circle" size={20} color="#999" />
          </TouchableOpacity>
        ) : null}
        </View>
      </View>
      
      {showPredictions && predictions.length > 0 && (
        <View style={styles.predictionsContainer}>
          {predictions.slice(0, 5).map((prediction, index) => (
            <TouchableOpacity
              key={prediction.place_id}
              style={[
                styles.predictionItem,
                index === predictions.slice(0, 5).length - 1 && styles.predictionItemLast
              ]}
              onPress={() => handleSelectAddress(prediction.place_id)}
              activeOpacity={0.7}
            >
              <View style={styles.predictionIconContainer}>
                <Ionicons name="location" size={16} color="#007AFF" />
              </View>
              <View style={styles.predictionTextContainer}>
                <Text style={styles.predictionMainText} numberOfLines={1}>
                  {prediction.structured_formatting?.main_text || prediction.description.split(',')[0]}
                </Text>
                <Text style={styles.predictionSecondaryText} numberOfLines={1}>
                  {prediction.structured_formatting?.secondary_text || 
                   prediction.description.split(',').slice(1).join(',').trim()}
              </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#ccc" />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
    zIndex: 1000,
    overflow: 'visible',
  },
  inputGroup: {
    marginBottom: 0,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: "#333",
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e1e5e9',
    paddingHorizontal: 16,
    minHeight: 52,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  inputWrapperFocused: {
    borderColor: '#007AFF',
    backgroundColor: '#fff',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  inputWrapperWithValue: {
    backgroundColor: '#fff',
    borderColor: '#007AFF',
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
  },
  predictionsContainer: {
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e1e5e9',
    maxHeight: 280,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 9999,
    position: 'relative',
  },
  predictionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f2f5',
  },
  predictionItemLast: {
    borderBottomWidth: 0,
  },
  predictionIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f0f7ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  predictionTextContainer: {
    flex: 1,
  },
  predictionMainText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  predictionSecondaryText: {
    fontSize: 14,
    color: '#666',
  },
});