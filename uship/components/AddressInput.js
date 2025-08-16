import React, { useState, useRef, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ScrollView
} from 'react-native';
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
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const inputRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  // Debounced search function
  const debouncedSearch = (text) => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    searchTimeoutRef.current = setTimeout(() => {
      performSearch(text);
    }, 300); // 300ms delay for better UX
  };

  const performSearch = async (text) => {
    if (!text.trim() || text.trim().length < 2) {
      setPredictions([]);
      setShowPredictions(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const addresses = await AddressUtils.searchAddresses(text, 8); // Get 8 but show 5 initially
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
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (text) => {
    setSearchQuery(text);
    onChangeText(text);
    
    // Start search after 2 characters
    if (text.trim().length >= 2) {
      debouncedSearch(text);
    } else {
      setPredictions([]);
      setShowPredictions(false);
    }
  };

  const handleSelectAddress = async (placeId) => {
    try {
      setIsLoading(true);
      const placeDetails = await AddressUtils.getPlaceDetails(placeId);
      console.log('📍 Selected address details:', placeDetails);
      
      if (placeDetails) {
        const address = placeDetails.formatted_address;
        onChangeText(address);
        setSearchQuery(address);
        onSelectAddress(placeDetails);
        setShowPredictions(false);
        setPredictions([]);
        setIsFocused(false);
      }
    } catch (error) {
      console.error('Error fetching place details:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    onChangeText('');
    setSearchQuery('');
    setPredictions([]);
    setShowPredictions(false);
    setIsFocused(false);
    inputRef.current?.focus();
  };

  const handleFocus = () => {
    setIsFocused(true);
    // Show predictions if we have a search query
    if (searchQuery.trim().length >= 2) {
      setShowPredictions(true);
    }
  };

  const handleBlur = () => {
    // Delay blur to allow prediction selection
    setTimeout(() => {
      if (!showPredictions) {
        setIsFocused(false);
      }
    }, 200);
  };

  // Close predictions when tapping outside
  useEffect(() => {
    if (!isFocused && !showPredictions) {
      setPredictions([]);
    }
  }, [isFocused, showPredictions]);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.inputGroup}>
        <Text style={styles.label}>{label}</Text>
        <View style={[
          styles.inputWrapper, 
          isFocused && styles.inputWrapperFocused,
          value && styles.inputWrapperWithValue
        ]}>
          <Ionicons 
            name={icon} 
            size={20} 
            color={isFocused ? "#434fa8" : "#666"} 
            style={styles.inputIcon} 
          />
          <TextInput
            ref={inputRef}
            style={styles.input}
            placeholder={placeholder}
            value={searchQuery || value}
            onChangeText={handleInputChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor="#999"
            returnKeyType="search"
          />
          {isLoading && (
            <View style={styles.loadingIndicator}>
              <Ionicons name="sync" size={16} color="#434fa8" style={styles.spinningIcon} />
            </View>
          )}
          {(searchQuery || value) && (
            <TouchableOpacity 
              onPress={handleClear}
              style={styles.clearButton}
            >
              <Ionicons name="close-circle" size={20} color="#999" />
            </TouchableOpacity>
          )}
        </View>
      </View>
      
      {/* Inline Predictions Container - Now pushes content down */}
      {showPredictions && predictions.length > 0 && (
        <View style={styles.predictionsContainer}>
          <ScrollView 
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled={true}
            style={styles.predictionsScrollView}
          >
            {predictions.map((prediction, index) => (
              <TouchableOpacity
                key={prediction.place_id}
                style={[
                  styles.predictionItem,
                  index === predictions.length - 1 && styles.predictionItemLast
                ]}
                onPress={() => handleSelectAddress(prediction.place_id)}
                activeOpacity={0.7}
              >
                <View style={styles.predictionIconContainer}>
                  <Ionicons name="location" size={16} color="#434fa8" />
                </View>
                <View style={styles.predictionTextContainer}>
                  <Text style={styles.predictionMainText} numberOfLines={1}>
                    {prediction.structured_formatting?.main_text || 
                     prediction.description.split(',')[0]}
                  </Text>
                  <Text style={styles.predictionSecondaryText} numberOfLines={1}>
                    {prediction.structured_formatting?.secondary_text || 
                     prediction.description.split(',').slice(1).join(',').trim()}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color="#ccc" />
              </TouchableOpacity>
            ))}
          </ScrollView>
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
    position: 'relative',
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
    borderColor: '#434fa8',
    backgroundColor: '#fff',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  inputWrapperWithValue: {
    backgroundColor: '#fff',
    borderColor: '#434fa8',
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
  loadingIndicator: {
    marginRight: 8,
  },
  spinningIcon: {
    // You can add rotation animation here if needed
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
  },
  
  // Inline Predictions Container - Now pushes content down
  predictionsContainer: {
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
    maxHeight: 180, // Reduced height since items are smaller
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
    zIndex: 9999,
    position: 'relative', // Changed from absolute to relative
    overflow: 'hidden',
  },
  predictionsScrollView: {
    maxHeight: 180,
  },
  
  // Prediction Items - Now smaller and more compact
  predictionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10, // Further reduced padding
    borderBottomWidth: 1,
    borderBottomColor: '#f0f2f5',
    minHeight: 40, // Further reduced height
  },
  predictionItemLast: {
    borderBottomWidth: 0,
  },
  predictionIconContainer: {
    width: 24, // Even smaller icon container
    height: 24,
    borderRadius: 12,
    backgroundColor: '#f0f7ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8, // Further reduced margin
  },
  predictionTextContainer: {
    flex: 1,
    marginRight: 6, // Further reduced margin
  },
  predictionMainText: {
    fontSize: 14, // Smaller font
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 1, // Further reduced margin
    lineHeight: 16,
  },
  predictionSecondaryText: {
    fontSize: 12, // Smaller font
    color: '#666',
    lineHeight: 14,
  },
});