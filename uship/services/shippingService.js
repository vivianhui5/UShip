// ⚠️ DEPRECATED: This file is a legacy fallback service
// SHIPPO TOKEN REMOVED FOR SECURITY - Now handled in Firebase Functions
const SHIPPO_TOKEN = 'SHIPPO_TOKEN_REMOVED_FOR_SECURITY';



// Create a function to make the API call
const getShippoRates = async (shipment) => {
  try {
    const response = await fetch('https://api.goshippo.com/shipments/', {
      method: 'POST',
      headers: {
        'Authorization': `ShippoToken ${SHIPPO_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(shipment),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.log('Shippo API request failed:', error.message);
    throw error;
  }
};

// Common city-to-zip mappings for major US cities
const CITY_ZIP_MAPPING = {
  'Boston,MA': '02101',
  'New York,NY': '10001', 
  'Los Angeles,CA': '90210',
  'Chicago,IL': '60601',
  'Houston,TX': '77001',
  'Phoenix,AZ': '85001',
  'Philadelphia,PA': '19101',
  'San Antonio,TX': '78201',
  'San Diego,CA': '92101',
  'Dallas,TX': '75201',
  'San Jose,CA': '95101',
  'Austin,TX': '78701',
  'Jacksonville,FL': '32099',
  'Fort Worth,TX': '76101',
  'Columbus,OH': '43085',
  'Charlotte,NC': '28201',
  'San Francisco,CA': '94101',
  'Indianapolis,IN': '46201',
  'Seattle,WA': '98101',
  'Denver,CO': '80201',
  'Washington,DC': '20001',
  'Nashville,TN': '37201',
  'Oklahoma City,OK': '73101',
  'El Paso,TX': '79901',
  'Boston,MA': '02101',
  'Portland,OR': '97201',
  'Las Vegas,NV': '89101',
  'Detroit,MI': '48201',
  'Memphis,TN': '38101',
  'Louisville,KY': '40201',
  'Baltimore,MD': '21201',
  'Milwaukee,WI': '53201',
  'Albuquerque,NM': '87101',
  'Tucson,AZ': '85701',
  'Fresno,CA': '93701',
  'Sacramento,CA': '95814',
  'Mesa,AZ': '85201',
  'Kansas City,MO': '64101',
  'Atlanta,GA': '30301',
  'Long Beach,CA': '90801',
  'Colorado Springs,CO': '80901',
  'Raleigh,NC': '27601',
  'Miami,FL': '33101',
  'Virginia Beach,VA': '23451',
  'Omaha,NE': '68101',
  'Oakland,CA': '94601',
  'Minneapolis,MN': '55401',
  'Tulsa,OK': '74101',
  'Arlington,TX': '76010',
  'New Orleans,LA': '70112',
  'Wichita,KS': '67201'
};

/**
 * Get default zip code for a city/state combination
 * @param {string} city - City name
 * @param {string} state - State abbreviation
 * @returns {string} Zip code or empty string
 */
const getDefaultZip = (city, state) => {
  const key = `${city},${state}`;
  return CITY_ZIP_MAPPING[key] || '';
};

/**
 * Get a valid street address for a city that carriers will recognize
 * @param {string} city - City name
 * @param {string} state - State abbreviation
 * @returns {string} Valid street address
 */
const getValidStreetForCity = (city, state) => {
  // Real addresses that UPS/FedEx recognize for major cities
  const validAddresses = {
    'Boston,MA': '1 Boston Place',
    'New York,NY': '350 5th Ave', 
    'Los Angeles,CA': '633 W 5th St',
    'Chicago,IL': '233 S Wacker Dr',
    'Houston,TX': '1600 Smith St',
    'Phoenix,AZ': '201 N Central Ave',
    'Philadelphia,PA': '1650 Market St',
    'San Antonio,TX': '100 W Houston St',
    'San Diego,CA': '401 B St',
    'Dallas,TX': '1201 Main St',
    'San Jose,CA': '200 E Santa Clara St',
    'Austin,TX': '111 Congress Ave',
    'Jacksonville,FL': '214 N Hogan St',
    'San Francisco,CA': '1 Market St',
    'Seattle,WA': '1201 3rd Ave',
    'Denver,CO': '1700 Broadway',
    'Washington,DC': '1600 Pennsylvania Ave'
  };
  
  const key = `${city},${state}`;
  return validAddresses[key] || '1 Main St'; // Fallback to simple but real street
};

/**
 * Parse address string into components (improved implementation)
 * @param {string} address - Full address string
 * @returns {Object} Address components
 */
const parseAddress = (address) => {
  console.log('🏠 Parsing address:', address);
  
  // Remove common suffixes like ", USA"
  const cleanAddress = address.replace(/, USA$/, '').trim();
  const parts = cleanAddress.split(',').map(part => part.trim());
  
  console.log('📍 Address parts:', parts);
  
  if (parts.length === 3) {
    // Format: "Street, City, State Zip" or "Street, City, State"
    const street = parts[0];
    const city = parts[1];
    const stateZipPart = parts[2];
    
    // Extract state and zip from the last part
    const stateZipMatch = stateZipPart.match(/^([A-Z]{2})\s*(\d{5})?/);
    if (stateZipMatch) {
      const state = stateZipMatch[1];
      let zip = stateZipMatch[2] || '';
      
      // If no zip provided, try to get default for this city/state
      if (!zip) {
        zip = getDefaultZip(city, state);
      }
      
      console.log('✅ Parsed 3-part address:', { street, city, state, zip });
      return { street, city, state, zip };
    }
  } else if (parts.length === 2) {
    // Format: "City, State" or "City, State Zip" 
    const city = parts[0];
    const stateZipPart = parts[1];
    
    // Extract state and zip
    const stateZipMatch = stateZipPart.match(/^([A-Z]{2})\s*(\d{5})?/);
    if (stateZipMatch) {
      const state = stateZipMatch[1];
      let zip = stateZipMatch[2] || '';
      
      // If no zip provided, try to get default for this city/state
      if (!zip) {
        zip = getDefaultZip(city, state);
      }
      
      // Use a real street address for city-only addresses  
      const street = getValidStreetForCity(city, state);
      console.log('✅ Parsed 2-part address (city-only):', { street, city, state, zip });
      return { street, city, state, zip };
    }
  }
  
  // Fallback: try to extract meaningful components
  console.log('⚠️ Using fallback parsing for:', address);
  
  // Look for state abbreviations (2 uppercase letters)
  const stateMatch = address.match(/\b([A-Z]{2})\b/);
  const zipMatch = address.match(/\b(\d{5})\b/);
  
  if (stateMatch) {
    const state = stateMatch[1];
    let zip = zipMatch ? zipMatch[1] : '';
    
    // Try to identify city (word before state)
    const beforeState = address.substring(0, address.indexOf(state)).trim();
    const cityMatch = beforeState.match(/([^,]+)$/);
    const city = cityMatch ? cityMatch[1].trim() : "Unknown City";
    
    // If no zip found, try to get default for this city/state
    if (!zip) {
      zip = getDefaultZip(city, state);
    }
    
    const street = getValidStreetForCity(city, state); // Real street address
    
    console.log('✅ Fallback parsed:', { street, city, state, zip });
    return { street, city, state, zip };
  }
  
  // Ultimate fallback - use real NYC address
  console.log('⚠️ Using ultimate fallback');
  return {
    street: "350 5th Ave", // Real NYC address (Empire State Building)
    city: "New York",
    state: "NY", 
    zip: "10001"
  };
};

/**
 * Get shipping estimates from multiple carriers
 * @param {Object} shipmentData - Shipment details
 * @param {string} shipmentData.fromAddress - Pickup address
 * @param {string} shipmentData.toAddress - Destination address
 * @param {Object} shipmentData.parcel - Package dimensions and weight
 * @returns {Promise<Array>} Array of shipping estimates
 */
export const getShippingEstimates = async (shipmentData) => {
  try {
    console.log('🚚 Fetching shipping estimates with data:', shipmentData);

    // Parse addresses
    const fromAddr = parseAddress(shipmentData.fromAddress);
    const toAddr = parseAddress(shipmentData.toAddress);

    // Create Shippo shipment object with proper address format
    const shipment = {
      address_from: {
        name: "Sender",
        street1: fromAddr.street,
        city: fromAddr.city,
        state: fromAddr.state,
        zip: fromAddr.zip,
        country: "US"
      },
      address_to: {
        name: "Recipient",
        street1: toAddr.street,
        city: toAddr.city,
        state: toAddr.state,
        zip: toAddr.zip,
        country: "US"
      },
      parcels: [{
        length: (shipmentData.parcel.length || 12).toString(),
        width: (shipmentData.parcel.width || 12).toString(),
        height: (shipmentData.parcel.height || 6).toString(),
        distance_unit: "in",
        weight: (shipmentData.parcel.weight || 1).toString(),
        mass_unit: "lb"
      }],
      // Request all available service levels
      async: false,
      // Add extra parameter to request all services
      extra: {
        insurance: {
          amount: "0",
          currency: "USD"
        }
      }
    };

    console.log('📦 Sending shipment to Shippo:', JSON.stringify(shipment, null, 2));

    const shippoResponse = await getShippoRates(shipment);
    console.log('📦 Shippo response:', shippoResponse);

    // Log API messages (not as errors)
    if (shippoResponse.messages && shippoResponse.messages.length > 0) {
      console.log('📋 Shippo API messages:', shippoResponse.messages.length, 'messages');
      shippoResponse.messages.forEach((msg, index) => {
        console.log(`  ${index + 1}. ${msg.source}: ${msg.text}`);
      });
    }

    if (!shippoResponse.rates || !Array.isArray(shippoResponse.rates)) {
      console.warn('No rates returned from Shippo - all carriers failed');
      return [];
    }

    if (shippoResponse.rates.length === 0) {
      console.warn('📭 No shipping rates available for this route');
      // Don't return empty array immediately - continue to check if we got partial results
    }

    // Log all returned rates for debugging
    console.log('📊 Raw rates from Shippo:', shippoResponse.rates.length, 'total rates');
    shippoResponse.rates.forEach((rate, index) => {
      console.log(`Rate ${index + 1}:`, {
        provider: rate.provider,
        service: rate.servicelevel?.name || rate.servicelevel?.token,
        amount: rate.amount,
        currency: rate.currency,
        estimated_days: rate.estimated_days
      });
    });

    // Transform Shippo rates to our format
    const estimates = shippoResponse.rates
      .filter(rate => {
        const isValid = !!(rate.amount && rate.provider && rate.servicelevel);
        if (!isValid) {
          console.log('❌ Filtering out invalid rate:', {
            provider: rate.provider,
            service: rate.servicelevel?.name,
            amount: rate.amount,
            reason: !rate.amount ? 'No amount' : !rate.provider ? 'No provider' : 'No service level'
          });
        }
        return isValid;
      })
      .map(rate => ({
        provider: rate.provider.toUpperCase(),
        service: rate.servicelevel.name || rate.servicelevel.token,
        price: parseFloat(rate.amount),
        deliveryTime: rate.estimated_days ? `${rate.estimated_days} business days` : 'Varies',
        currency: rate.currency
      }))
      .sort((a, b) => a.price - b.price); // Sort by price (cheapest first)

    console.log('✅ Final processed estimates:', estimates.length, 'valid rates');
    
    // Sort by price HIGH TO LOW (most expensive first) and return exactly what Shippo gave us
    const sortedEstimates = estimates.sort((a, b) => b.price - a.price);
    
    console.log('📋 Shippo rates sorted high to low:');
    sortedEstimates.forEach((estimate, index) => {
      console.log(`  ${index + 1}. ${estimate.provider} ${estimate.service}: $${estimate.price}`);
    });
    
    return sortedEstimates;
    
    console.log('📋 Shipping options available:');
    estimates.forEach((estimate, index) => {
      console.log(`  ${index + 1}. ${estimate.provider} ${estimate.service}: $${estimate.price}`);
    });
    
    return estimates;

  } catch (error) {
    console.log('📦 Shippo API call failed:', error.message);
    
    // Log more details about the error
    if (error.response) {
      console.log('Response details:', await error.response.text());
    }
    
    // Return empty array instead of throwing to gracefully handle errors
    return [];
  }
};

/**
 * Check if we have sufficient address and package data to fetch estimates
 * @param {Object} formData - Form data from RequestScreen
 * @returns {boolean} Whether we can fetch estimates
 */
export const canFetchEstimates = (formData) => {
  return !!(
    formData.pickupAddress && 
    formData.destinationAddress && 
    formData.weight && 
    parseFloat(formData.weight) > 0
  );
}; 