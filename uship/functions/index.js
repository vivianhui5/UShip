const {onRequest} = require("firebase-functions/v2/https");
const {logger} = require("firebase-functions");
const admin = require("firebase-admin");
const cors = require("cors");
const stripe = require("stripe");

// Initialize Firebase Admin
admin.initializeApp();
const db = admin.firestore();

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

// Lazy initialize Stripe to avoid deployment issues
let stripeClient = null;
const getStripeClient = () => {
  if (!stripeClient && process.env.STRIPE_SECRET_KEY) {
    stripeClient = stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
};

// ===== STRIPE PAYMENT FUNCTIONS =====

exports.createStripeCustomer = onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      // Verify authentication
      const user = await verifyAuthToken(req);

      const {customerData} = req.body;

      // Input validation
      if (!customerData || typeof customerData !== "object") {
        return res.status(400).json({error: "Valid customer data is required"});
      }

      if (!customerData.email || typeof customerData.email !== "string" ||
          !customerData.email.includes("@")) {
        return res.status(400).json({error: "Valid email is required"});
      }

      if (!customerData.username || typeof customerData.username !== "string" ||
          customerData.username.length < 2) {
        return res.status(400).json({error: "Valid username is required"});
      }

      logger.info("Creating Stripe customer for user:", user.uid);

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      const customer = await stripe.customers.create({
        email: customerData.email,
        name: customerData.name,
        metadata: {
          firebaseUid: user.uid,
          ...customerData.metadata,
        },
      });

      // Save customer ID to customer document (uses 'customers' collection)
      await db.collection("customers").doc(user.uid).update({
        stripeCustomerId: customer.id,
      });

      res.json({customer});
    } catch (error) {
      logger.error("Error creating Stripe customer:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.createPaymentIntent = onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {amount, orderId, paymentMethodId} = req.body;

      // Input validation
      if (!amount || typeof amount !== "number" || amount <= 0) {
        return res.status(400).json({
          error: "Valid positive amount is required",
        });
      }

      if (!orderId || typeof orderId !== "string" || orderId.length < 1) {
        return res.status(400).json({error: "Valid orderId is required"});
      }

      if (paymentMethodId && typeof paymentMethodId !== "string") {
        return res.status(400).json({
          error: "Payment method ID must be a string",
        });
      }

      // Get user's Stripe customer ID from customers collection
      const customerDoc = await db.collection("customers").doc(user.uid).get();
      const customerData = customerDoc.data();

      if (!customerData || !customerData.stripeCustomerId) {
        return res.status(400).json({error: "No Stripe customer found"});
      }

      const paymentIntentData = {
        amount: Math.round(amount * 100), // Convert to cents
        currency: "usd",
        customer: customerData.stripeCustomerId,
        metadata: {
          orderId,
          firebaseUid: user.uid,
        },
        automatic_payment_methods: {
          enabled: true,
        },
      };

      if (paymentMethodId) {
        paymentIntentData.payment_method = paymentMethodId;
        paymentIntentData.confirmation_method = "automatic";
        paymentIntentData.confirm = true;
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      const paymentIntent = await stripe.paymentIntents.create(
          paymentIntentData,
      );

      res.json({paymentIntent});
    } catch (error) {
      logger.error("Error creating payment intent:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.addPaymentMethod = onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {paymentMethodId} = req.body;

      if (!paymentMethodId) {
        return res.status(400).json({error: "Payment method ID is required"});
      }

      // Get user's Stripe customer ID from customers collection
      const customerDoc = await db.collection("customers").doc(user.uid).get();
      const customerData = customerDoc.data();

      if (!customerData || !customerData.stripeCustomerId) {
        return res.status(400).json({error: "No Stripe customer found"});
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      // Attach payment method to customer
      const paymentMethod = await stripe.paymentMethods.attach(
          paymentMethodId,
          {customer: customerData.stripeCustomerId},
      );

      res.json({paymentMethod});
    } catch (error) {
      logger.error("Error adding payment method:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.getPaymentMethods = onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);

      // Get user's Stripe customer ID from customers collection
      const customerDoc = await db.collection("customers").doc(user.uid).get();
      const customerData = customerDoc.data();

      if (!customerData || !customerData.stripeCustomerId) {
        return res.status(400).json({error: "No Stripe customer found"});
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      const paymentMethods = await stripe.paymentMethods.list({
        customer: customerData.stripeCustomerId,
        type: "card",
      });

      // Format for frontend
      const cards = paymentMethods.data.map((pm) => ({
        id: pm.id,
        last4: pm.card.last4,
        brand: pm.card.brand,
        expMonth: pm.card.exp_month,
        expYear: pm.card.exp_year,
      }));

      res.json({paymentMethods: cards});
    } catch (error) {
      logger.error("Error getting payment methods:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.deletePaymentMethod = onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);
      const {paymentMethodId} = req.body;

      if (!paymentMethodId) {
        return res.status(400).json({error: "Payment method ID is required"});
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      await stripe.paymentMethods.detach(paymentMethodId);

      res.json({success: true});
    } catch (error) {
      logger.error("Error removing payment method:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// Re-export functions from other modules
const shippingFunctions = require("./shipping");
const orderFunctions = require("./orders");
const googleMapsFunctions = require("./googleMaps");
const reviewFunctions = require("./reviews");

// Export shipping functions
Object.keys(shippingFunctions).forEach((key) => {
  exports[key] = shippingFunctions[key];
});

// Export order functions
Object.keys(orderFunctions).forEach((key) => {
  exports[key] = orderFunctions[key];
});

// Export Google Maps functions
Object.keys(googleMapsFunctions).forEach((key) => {
  exports[key] = googleMapsFunctions[key];
});

// Export review functions
Object.keys(reviewFunctions).forEach((key) => {
  exports[key] = reviewFunctions[key];
});
