import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ScrollView,
  Animated
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AddressUtils from '../utils/addressUtilsNew';

const AddressInput = forwardRef(({ 
  label,
  placeholder,
  value,
  onChangeText,
  onSelectAddress,
  onAddressSelected,
  style,
  icon = "location-outline"
}, ref) => {
  const [predictions, setPredictions] = useState([]);
  const [showPredictions, setShowPredictions] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState([]);
  const [showRecentSearches, setShowRecentSearches] = useState(false);
  const inputRef = useRef(null);
  const searchTimeoutRef = useRef(null);
  const spinValue = useRef(new Animated.Value(0)).current;

  // Storage key for recent searches - make it unique per input type
  const RECENT_SEARCHES_KEY = `uship_address_input_recent_searches_${label?.toLowerCase().replace(/\s+/g, '_') || 'default'}_v1`;
  const MAX_RECENT_SEARCHES = 5;

  // Start spinning animation
  const startSpinning = () => {
    spinValue.setValue(0);
    Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      })
    ).start();
  };

  // Stop spinning animation
  const stopSpinning = () => {
    spinValue.stopAnimation();
  };

  // Create interpolated rotation value
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  // Expose focus method to parent component
  useImperativeHandle(ref, () => ({
    focus: () => {
      if (inputRef.current) {
        inputRef.current.focus();
        // Ensure the input shows focused state
        setIsFocused(true);
      }
    }
  }));

  // Load recent searches from storage
  const loadRecentSearches = async () => {
    try {
      const stored = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
      
      if (stored) {
        const searches = JSON.parse(stored);
        setRecentSearches(searches);
      }
    } catch (error) {
      console.error('Error loading recent searches:', error);
    }
  };

  // Save address to recent searches
  const saveToRecentSearches = async (address) => {
    try {
      let searches = [...recentSearches];
      
      // Remove if already exists
      searches = searches.filter(search => search.address !== address);
      
      // Add to beginning
      searches.unshift({ 
        address, 
        timestamp: Date.now(),
        type: 'recent'
      });
      
      // Keep only the most recent 5
      searches = searches.slice(0, MAX_RECENT_SEARCHES);
      
      // Save to storage
      await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(searches));
      setRecentSearches(searches);
    } catch (error) {
      console.error('Error saving recent search:', error);
    }
  };

  // Handle selecting a recent search
  const handleSelectRecentSearch = (recentSearch) => {
    onChangeText(recentSearch.address);
    setSearchQuery(recentSearch.address);
    setShowRecentSearches(false);
    setIsFocused(false);
    
    // Call the onAddressSelected callback if provided
    if (onAddressSelected) {
      // Create a mock place object for recent searches
      const mockPlace = {
        formatted_address: recentSearch.address,
        place_id: `recent_${Date.now()}`,
        type: 'recent'
      };
      onAddressSelected(mockPlace);
    }
  };

  // Clear all recent searches
  const clearRecentSearches = async () => {
    try {
      await AsyncStorage.removeItem(RECENT_SEARCHES_KEY);
      setRecentSearches([]);
      setShowRecentSearches(false);
    } catch (error) {
      console.error('Error clearing recent searches:', error);
    }
  };

  // Test AsyncStorage functionality
  const testAsyncStorage = async () => {
    try {
      // Simple test to ensure AsyncStorage is working
      await AsyncStorage.setItem('test_key', 'test');
      await AsyncStorage.removeItem('test_key');
      return true;
    } catch (error) {
      console.error('AsyncStorage test failed:', error);
      return false;
    }
  };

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
    startSpinning(); // Start spinning animation
    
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
      stopSpinning(); // Stop spinning animation
    }
  };

  const handleInputChange = (text) => {
    setSearchQuery(text);
    onChangeText(text);
    
    // Start search after 2 characters
    if (text.trim().length >= 2) {
      debouncedSearch(text);
      setShowRecentSearches(false);
    } else if (text.trim().length === 0) {
      // Show recent searches when input is empty
      setPredictions([]);
      setShowPredictions(false);
      setShowRecentSearches(recentSearches.length > 0);
    } else {
      setPredictions([]);
      setShowPredictions(false);
      setShowRecentSearches(false);
    }
  };

  const handleSelectAddress = async (placeId) => {
    try {
      setIsLoading(true);
      startSpinning(); // Start spinning animation
      
      const placeDetails = await AddressUtils.getPlaceDetails(placeId);
      console.log('📍 Selected address details:', placeDetails);
      
      if (placeDetails) {
        const address = placeDetails.formatted_address;
        onChangeText(address);
        setSearchQuery(address);
        onSelectAddress(placeDetails);
        setShowPredictions(false);
        setShowRecentSearches(false);
        setPredictions([]);
        
        // Save to recent searches
        await saveToRecentSearches(address);
        
        // Keep focus on the input after selection
        setIsFocused(true);
        if (inputRef.current) {
          inputRef.current.focus();
        }
        
        // Call the onAddressSelected callback if provided
        if (onAddressSelected) {
          onAddressSelected(placeDetails);
        }
      }
    } catch (error) {
      console.error('Error fetching place details:', error);
    } finally {
      setIsLoading(false);
      stopSpinning(); // Stop spinning animation
    }
  };

  const handleClear = () => {
    onChangeText('');
    setSearchQuery('');
    setPredictions([]);
    setShowPredictions(false);
    setShowRecentSearches(recentSearches.length > 0);
    setIsFocused(false);
    inputRef.current?.focus();
  };

  const handleFocus = () => {
    setIsFocused(true);
    // Show recent searches if no search query and we have recent searches
    if (!searchQuery.trim() && recentSearches.length > 0) {
      setShowRecentSearches(true);
    } else if (searchQuery.trim().length >= 2) {
      // Show predictions if we have a search query
      setShowPredictions(true);
    }
  };

  const handleBlur = () => {
    // Remove the delay that was causing issues
    // Only blur if we're not showing predictions
    if (!showPredictions) {
      setIsFocused(false);
    }
  };

  // Close predictions when tapping outside
  useEffect(() => {
    if (!isFocused && !showPredictions) {
      setPredictions([]);
    }
  }, [isFocused, showPredictions]);

  // Reset internal state when value prop is cleared
  useEffect(() => {
    if (!value) {
      setSearchQuery('');
      setPredictions([]);
      setShowPredictions(false);
    }
  }, [value]);

  // Load recent searches on component mount
  useEffect(() => {
    const initializeStorage = async () => {
      // Test AsyncStorage first
      const storageWorking = await testAsyncStorage();
      if (!storageWorking) {
        console.error('❌ AsyncStorage is not working properly!');
        return;
      }
      
      // Load recent searches
      await loadRecentSearches();
    };
    
    initializeStorage();
    
    // Cleanup function to stop animation on unmount
    return () => {
      stopSpinning();
    };
  }, []);

  // Add a function to handle input press to ensure focus
  const handleInputPress = () => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  // Calculate z-index based on label to ensure proper layering
  const getZIndex = () => {
    if (label?.toLowerCase().includes('destination')) return 2000;
    if (label?.toLowerCase().includes('pickup')) return 1000;
    return 1000;
  };

  return (
    <View style={[styles.container, style, { zIndex: getZIndex() }]}>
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
            onPressIn={handleInputPress}
            contextMenuHidden={true}
            selectTextOnFocus={false}
          />
          {isLoading && (
            <View style={styles.loadingIndicator}>
              <Animated.View style={{ transform: [{ rotate: spin }] }}>
                <Ionicons name="sync" size={16} color="#434fa8" />
              </Animated.View>
            </View>
          )}
          {(searchQuery || value) && (
            <TouchableOpacity 
              onPress={handleClear}
              style={styles.clearButton}
              activeOpacity={0.7}
              delayPressIn={0}
            >
              <Ionicons name="close-circle" size={20} color="#999" />
            </TouchableOpacity>
          )}
        </View>
      </View>
      
      {/* Recent Searches Container */}
      {showRecentSearches && recentSearches.length > 0 && (
        <View style={styles.recentSearchesContainer}>
          <View style={styles.recentSearchesHeader}>
            <Text style={styles.recentSearchesTitle}>Recent Searches</Text>
            {recentSearches.length > 0 && (
              <TouchableOpacity onPress={clearRecentSearches} style={styles.clearRecentSearchesButton}>
                <Ionicons name="close-circle" size={18} color="#999" />
              </TouchableOpacity>
            )}
          </View>
          <ScrollView 
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled={true}
            style={styles.recentSearchesScrollView}
            scrollEventThrottle={16}
            bounces={true}
            overScrollMode="always"
            contentContainerStyle={styles.recentSearchesContentContainer}
          >
            {recentSearches.map((recentSearch, index) => (
              <TouchableOpacity
                key={`${recentSearch.address}_${recentSearch.timestamp}`}
                style={[
                  styles.recentSearchItem,
                  index === recentSearches.length - 1 && styles.recentSearchItemLast
                ]}
                onPress={() => handleSelectRecentSearch(recentSearch)}
                activeOpacity={0.6}
                delayPressIn={0}
                delayPressOut={0}
              >
                <View style={styles.recentSearchIconContainer}>
                  <Ionicons name="time-outline" size={16} color="#6b7280" />
                </View>
                <View style={styles.recentSearchTextContainer}>
                  <Text style={styles.recentSearchText} numberOfLines={1}>
                    {recentSearch.address}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color="#ccc" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
      
      {/* Inline Predictions Container - Now pushes content down */}
      {showPredictions && predictions.length > 0 && (
        <View style={styles.predictionsContainer}>
          <ScrollView 
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled={true}
            style={styles.predictionsScrollView}
            scrollEventThrottle={16}
            bounces={false}
            overScrollMode="never"
          >
            {predictions.map((prediction, index) => (
              <TouchableOpacity
                key={prediction.place_id}
                style={[
                  styles.predictionItem,
                  index === predictions.length - 1 && styles.predictionItemLast
                ]}
                onPress={() => handleSelectAddress(prediction.place_id)}
                activeOpacity={0.6}
                delayPressIn={0}
                delayPressOut={0}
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
});

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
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
    zIndex: 10000,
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

  // Recent Searches Container
  recentSearchesContainer: {
    marginTop: 10,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e1e5e9',
    maxHeight: 200, // Increased height to allow proper scrolling
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    zIndex: 9999,
    position: 'relative',
    overflow: 'hidden',
  },
  recentSearchesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e5e9',
    minHeight: 40,
  },
  recentSearchesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  clearRecentSearchesButton: {
    padding: 4,
  },
  recentSearchesScrollView: {
    maxHeight: 200,
  },
  recentSearchesContentContainer: {
    flexGrow: 1,
  },
  recentSearchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f2f5',
    minHeight: 44,
  },
  recentSearchItemLast: {
    borderBottomWidth: 0,
  },
  recentSearchIconContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#e0e7ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  recentSearchTextContainer: {
    flex: 1,
  },
  recentSearchText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
});

export default AddressInput;