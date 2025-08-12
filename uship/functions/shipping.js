const {onRequest} = require("firebase-functions/v2/https");
const {logger} = require("firebase-functions");
const admin = require("firebase-admin");
const cors = require("cors");

// Initialize CORS middleware
const corsHandler = cors({origin: true});

// Helper function to verify Firebase auth token
const verifyAuthToken = async (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new Error("Unauthorized: No valid token provided");
  }

  const token = authHeader.split("Bearer ")[1];
  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    return decodedToken;
  } catch (error) {
    logger.error("Token verification failed:", error);
    throw new Error("Unauthorized: Invalid token");
  }
};

// Helper function to parse addresses
const parseAddress = (address) => {
  const parts = address.split(",").map((part) => part.trim());

  // Common city-to-zip mappings for major US cities
  const cityZipMapping = {
    "Boston, MA": "02101",
    "New York, NY": "10001",
    "Los Angeles, CA": "90001",
    "Chicago, IL": "60601",
    "Houston, TX": "77001",
    "Phoenix, AZ": "85001",
    "Philadelphia, PA": "19101",
    "San Antonio, TX": "78201",
    "San Diego, CA": "92101",
    "Dallas, TX": "75201",
  };

  const street = parts[0] || "";
  let city = "Boston";
  let state = "MA";
  let zip = "02101";

  if (parts.length >= 2) {
    city = parts[1];
    // Try to find matching city-state combo
    const cityStateKey = `${city}, ${parts[2] || ""}`.trim()
        .replace(/,$/, "");
    if (cityZipMapping[cityStateKey]) {
      zip = cityZipMapping[cityStateKey];
      state = parts[2] || state;
    } else {
      // Extract state and zip from parts
      if (parts.length >= 3) {
        state = parts[2];
      }
      if (parts.length >= 4) {
        zip = parts[3];
      }
    }
  }

  return {street, city, state, zip};
};

exports.getShippingRates = onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);
      const {fromAddress, toAddress, parcel} = req.body;

      if (!fromAddress || !toAddress || !parcel) {
        return res.status(400).json({
          error: "Address and parcel data required",
        });
      }

      const fromAddr = parseAddress(fromAddress);
      const toAddr = parseAddress(toAddress);

      const shipment = {
        address_from: {
          name: "Sender",
          street1: fromAddr.street,
          city: fromAddr.city,
          state: fromAddr.state,
          zip: fromAddr.zip,
          country: "US",
        },
        address_to: {
          name: "Recipient",
          street1: toAddr.street,
          city: toAddr.city,
          state: toAddr.state,
          zip: toAddr.zip,
          country: "US",
        },
        parcels: [{
          length: (parcel.length || 12).toString(),
          width: (parcel.width || 12).toString(),
          height: (parcel.height || 6).toString(),
          distance_unit: "in",
          weight: (parcel.weight || 1).toString(),
          mass_unit: "lb",
        }],
        async: false,
      };

      logger.info("Calling Shippo API with shipment data:", shipment);

      // Call Shippo API
      const response = await fetch("https://api.goshippo.com/shipments/", {
        method: "POST",
        headers: {
          "Authorization": `ShippoToken ${process.env.SHIPPO_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(shipment),
      });

      if (!response.ok) {
        const errorData = await response.text();
        logger.error("Shippo API error:", {
          status: response.status,
          error: errorData,
        });
        throw new Error(`Shippo API error: ${response.status}`);
      }

      const shippoData = await response.json();
      logger.info("Shippo API response:", shippoData);

      // Format rates for frontend
      const estimates = [];
      if (shippoData.rates && shippoData.rates.length > 0) {
        shippoData.rates.forEach((rate) => {
          if (rate.amount && parseFloat(rate.amount) > 0) {
            estimates.push({
              id: rate.object_id,
              serviceName: `${rate.provider} ${rate.servicelevel.name}`,
              price: parseFloat(rate.amount),
              estimatedDays: rate.estimated_days || 3,
              carrier: rate.provider,
              currency: rate.currency,
            });
          }
        });
      }

      // Sort by price (lowest first)
      estimates.sort((a, b) => a.price - b.price);

      // If no rates available, provide mock estimates
      if (estimates.length === 0) {
        logger.warn(
            "No shipping rates returned from Shippo, providing mock estimates",
        );
        estimates.push(
            {
              id: "mock_ground",
              serviceName: "Ground Shipping",
              price: 8.99,
              estimatedDays: 5,
              carrier: "USPS",
              currency: "USD",
            },
            {
              id: "mock_priority",
              serviceName: "Priority Shipping",
              price: 15.99,
              estimatedDays: 3,
              carrier: "USPS",
              currency: "USD",
            },
            {
              id: "mock_express",
              serviceName: "Express Shipping",
              price: 24.99,
              estimatedDays: 1,
              carrier: "FedEx",
              currency: "USD",
            },
        );
      }

      res.json({estimates});
    } catch (error) {
      logger.error("Error getting shipping rates:", error);
      res.status(500).json({error: error.message});
    }
  });
});
