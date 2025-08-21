const functions = require("firebase-functions");
const {logger} = require("firebase-functions");
const admin = require("firebase-admin");
const cors = require("cors");

// Initialize CORS middleware
const corsHandler = cors({origin: true});

// Helper function to get Google Maps API key
const getGoogleMapsApiKey = () => {
  return process.env.GOOGLE_MAPS_API_KEY ||
    (functions.config().google && functions.config().google.maps_api_key);
};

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

// ===== GOOGLE MAPS DISTANCE MATRIX API =====

exports.getDistanceMatrixV2 = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);
      const {origins, destinations, units = "imperial"} = req.body;

      if (!origins || !destinations) {
        return res.status(400).json({
          error: "Origins and destinations are required",
        });
      }

      const apiKey = getGoogleMapsApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: "Google Maps API key not configured",
        });
      }

      // Format origins and destinations for the API
      const originsStr = Array.isArray(origins) ?
        origins.map((o) => `${o.lat},${o.lon}`).join("|") :
        `${origins.lat},${origins.lon}`;

      const destinationsStr = Array.isArray(destinations) ?
        destinations.map((d) => `${d.lat},${d.lon}`).join("|") :
        `${destinations.lat},${destinations.lon}`;

      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?units=${units}&origins=${originsStr}&destinations=${destinationsStr}&key=${apiKey}`;

      logger.info("Calling Google Distance Matrix API...");

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok || data.status !== "OK") {
        logger.error("Google Distance Matrix API error:", {
          status: response.status,
          apiStatus: data.status,
          error: data.error_message,
        });
        return res.status(500).json({
          error: data.error_message || "Google Maps API error",
        });
      }

      // Process and format the response
      const results = [];
      if (data.rows && data.rows.length > 0) {
        data.rows.forEach((row, originIndex) => {
          if (row.elements) {
            row.elements.forEach((element, destIndex) => {
              if (element.status === "OK") {
                results.push({
                  originIndex,
                  destinationIndex: destIndex,
                  distance: {
                    value: element.distance.value,
                    text: element.distance.text,
                    // Convert meters to miles
                    miles: element.distance.value / 1609.34,
                  },
                  duration: {
                    value: element.duration.value,
                    text: element.duration.text,
                    // Convert seconds to minutes
                    minutes: element.duration.value / 60,
                  },
                });
              } else {
                results.push({
                  originIndex,
                  destinationIndex: destIndex,
                  status: element.status,
                  error: "Route not found",
                });
              }
            });
          }
        });
      }

      res.json({
        status: "OK",
        results,
        rawResponse: data, // Include raw response for debugging
      });
    } catch (error) {
      logger.error("Error calling Distance Matrix API:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ===== GOOGLE PLACES AUTOCOMPLETE API =====

exports.addressAutocompleteV2 = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);
      const {query, maxResults = 5, country = "us"} = req.body;

      if (!query || query.length < 3) {
        return res.json({predictions: []});
      }

      const apiKey = getGoogleMapsApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: "Google Maps API key not configured",
        });
      }

      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&components=country:${country}&key=${apiKey}`;

      logger.info("Calling Google Places Autocomplete API...");

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        logger.error("Google Places API error:", {
          status: response.status,
          error: data,
        });
        return res.status(500).json({
          error: "Google Places API error",
        });
      }

      if (data.status === "OK" && data.predictions) {
        // Limit results
        const predictions = data.predictions.slice(0, maxResults);
        res.json({
          status: "OK",
          predictions: predictions.map((p) => ({
            place_id: p.place_id,
            description: p.description,
            structured_formatting: p.structured_formatting,
            types: p.types,
          })),
        });
      } else if (data.status === "ZERO_RESULTS") {
        res.json({
          status: "ZERO_RESULTS",
          predictions: [],
        });
      } else {
        logger.error(
            "Google Places API returned error:",
            data.status,
            data.error_message,
        );
        res.status(500).json({
          error: data.error_message || "Google Places API error",
        });
      }
    } catch (error) {
      logger.error("Error calling Places Autocomplete API:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ===== GOOGLE PLACES DETAILS API =====

exports.getPlaceDetailsV2 = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);
      const {placeId, fields = "geometry,formatted_address"} = req.body;

      if (!placeId) {
        return res.status(400).json({
          error: "Place ID is required",
        });
      }

      const apiKey = getGoogleMapsApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: "Google Maps API key not configured",
        });
      }

      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=${fields}&key=${apiKey}`;

      logger.info("Calling Google Places Details API...");

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        logger.error("Google Places Details API error:", {
          status: response.status,
          error: data,
        });
        return res.status(500).json({
          error: "Google Places Details API error",
        });
      }

      if (data.status === "OK" && data.result) {
        const result = {
          place_id: placeId,
          formatted_address: data.result.formatted_address,
        };

        // Add geometry if available
        if (data.result.geometry && data.result.geometry.location) {
          result.geometry = {
            location: {
              lat: data.result.geometry.location.lat,
              lng: data.result.geometry.location.lng,
            },
          };
        }

        res.json({
          status: "OK",
          result,
        });
      } else {
        logger.error(
            "Google Places Details API returned error:",
            data.status,
            data.error_message,
        );
        res.status(500).json({
          error: data.error_message || "Google Places Details API error",
        });
      }
    } catch (error) {
      logger.error("Error calling Places Details API:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ===== COMBINED ADDRESS SEARCH WITH COORDINATES =====

exports.searchAddressesWithCoordsV2 = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);
      const {
        query,
        maxResults = 5,
        country = "us",
      } = req.body;

      // Input validation
      if (!query || typeof query !== "string") {
        return res.status(400).json({error: "Query must be a valid string"});
      }

      if (query.length < 3) {
        logger.info(
            `Query too short: "${query}" (length: ${query.length})`,
        );
        return res.json({addresses: []});
      }

      if (query.length > 200) {
        return res.status(400).json({
          error: "Query too long (max 200 characters)",
        });
      }

      if (typeof maxResults !== "number" || maxResults < 1 || maxResults > 20) {
        return res.status(400).json({
          error: "maxResults must be between 1 and 20",
        });
      }

      if (typeof country !== "string" || !/^[a-z]{2}$/.test(country)) {
        return res.status(400).json({
          error: "Country must be a valid 2-letter code",
        });
      }

      const apiKey = getGoogleMapsApiKey();
      if (!apiKey) {
        logger.error("GOOGLE_MAPS_API_KEY environment variable not found");
        return res.status(500).json({
          error: "Google Maps API key not configured",
        });
      }

      logger.info(
          `Searching for addresses with query: "${query}", ` +
          `country: ${country}, ` +
          `maxResults: ${maxResults}`,
      );
      logger.info(
          `Using API key: ${apiKey ?
            "API key loaded" : "API key missing"}`,
      );

      // Step 1: Get autocomplete predictions
      const autocompleteUrl =
        `https://maps.googleapis.com/maps/api/place/autocomplete/json?` +
        `input=${encodeURIComponent(query)}&` +
        `components=country:${country}&` +
        `key=${apiKey}`;

      logger.info(
          `Making Google Places autocomplete request: ${
            autocompleteUrl.replace(
                apiKey,
                "API_KEY_HIDDEN",
            )
          }`,
      );
      const autocompleteResponse = await fetch(autocompleteUrl);
      const autocompleteData = await autocompleteResponse.json();

      logger.info(
          `Google Places API response status: ${autocompleteData.status}`,
      );
      logger.info(
          `Google Places API predictions count: ${
            autocompleteData.predictions ?
              autocompleteData.predictions.length : 0
          }`,
      );

      if (autocompleteData.status !== "OK") {
        logger.warn(
            `Google Places API returned status: ${autocompleteData.status}, ` +
            `error: ${autocompleteData.error_message || "No error message"}`,
        );
      }

      if (autocompleteData.status !== "OK" || !autocompleteData.predictions) {
        return res.json({addresses: []});
      }

      // Step 2: Get detailed information for each prediction
      const detailedAddresses = await Promise.all(
          autocompleteData.predictions
              .slice(0, maxResults)
              .map(async (prediction) => {
                try {
                  const detailUrl =
                    `https://maps.googleapis.com/maps/api/place/details/json?` +
                    `place_id=${prediction.place_id}&` +
                    `fields=geometry,formatted_address&` +
                    `key=${apiKey}`;
                  const detailResponse = await fetch(detailUrl);
                  const detailData = await detailResponse.json();

                  if (
                    detailData.status === "OK" &&
                detailData.result &&
                detailData.result.geometry
                  ) {
                    return {
                      display_name: prediction.description,
                      lat: detailData.result.geometry.location.lat,
                      lon: detailData.result.geometry.location.lng,
                      place_id: prediction.place_id,
                      formatted_address: detailData.result.formatted_address,
                    };
                  }
                  return null;
                } catch (error) {
                  logger.error(
                      "Error getting place details for:",
                      prediction.place_id,
                      error,
                  );
                  return null;
                }
              }),
      );

      const validAddresses = detailedAddresses.filter((addr) => addr !== null);

      res.json({
        status: "OK",
        addresses: validAddresses,
      });
    } catch (error) {
      logger.error("Error in combined address search:", error);
      res.status(500).json({error: error.message});
    }
  });
});
