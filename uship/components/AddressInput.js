import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  FlatList, 
  StyleSheet 
} from 'react-native';
import { createDebouncedAddressSearch } from '../utils/addressUtils';

const AddressInput = ({
  label,
  placeholder,
  value,
  onChangeText,
  onSelectAddress,
  style,
  inputStyle,
  maxSuggestions = 5,
  required = false
}) => {
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState(null);

  useEffect(() => {
    const { searchFunction, clearSearch } = createDebouncedAddressSearch(
      (results) => {
        setSuggestions(results);
        setShowSuggestions(results.length > 0);
      }
    );
    
    setDebouncedSearch({ searchFunction, clearSearch });
    
    return () => {
      if (clearSearch) clearSearch();
    };
  }, []);

  const handleTextChange = (text) => {
    onChangeText(text);
    
    if (debouncedSearch) {
      debouncedSearch.searchFunction(text);
    }
  };

  const handleSelectSuggestion = (suggestion) => {
    onSelectAddress(suggestion);
    setShowSuggestions(false);
    setSuggestions([]);
  };

  const renderSuggestionItem = ({ item }) => (
    <TouchableOpacity
      style={styles.suggestionItem}
      onPress={() => handleSelectSuggestion(item)}
    >
      <Text style={styles.suggestionText}>{item.display_name}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, style]}>
      {label && (
        <Text style={styles.label}>
          {label} {required && <Text style={styles.required}>*</Text>}
        </Text>
      )}
      
      <TextInput
        style={[styles.input, inputStyle]}
        placeholder={placeholder}
        value={value}
        onChangeText={handleTextChange}
        placeholderTextColor="#999"
      />
      
      {showSuggestions && suggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          <FlatList
            data={suggestions.slice(0, maxSuggestions)}
            keyExtractor={(item) => item.place_id}
            renderItem={renderSuggestionItem}
            style={styles.suggestionsList}
            keyboardShouldPersistTaps="handled"
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  required: {
    color: '#dc3545',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  suggestionsContainer: {
    position: 'relative',
    zIndex: 1000,
  },
  suggestionsList: {
    maxHeight: 200,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderTopWidth: 0,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  suggestionText: {
    fontSize: 16,
    color: '#333',
  },
});

export default AddressInput; 