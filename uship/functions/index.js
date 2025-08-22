const functions = require("firebase-functions");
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
  if (!stripeClient) {
    // Use Firebase Functions config instead of process.env
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY ||
        (admin.apps.length > 0 ?
            (admin.functions().config().stripe &&
             admin.functions().config().stripe
                 .secret_key) :
            null);

    if (!stripeSecretKey) {
      logger.error(
          "Stripe secret key not found in environment or Firebase config");
      return null;
    }

    try {
      stripeClient = stripe(stripeSecretKey);
      logger.info("Stripe client initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize Stripe client:", error);
      return null;
    }
  }
  return stripeClient;
};

// ===== STRIPE PAYMENT FUNCTIONS =====

exports.createStripeCustomer = functions.https.onRequest(async (req, res) => {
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

      if (!customerData.fullName || typeof customerData.fullName !== "string" ||
        customerData.fullName.length < 2) {
        return res.status(400).json({error: "Valid full name is required"});
      }

      logger.info("Creating Stripe customer for user:", user.uid);

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      const customer = await stripe.customers.create({
        email: customerData.email,
        name: customerData.fullName, // Use fullName as the name for Stripe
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

exports.createPaymentIntent = functions.https.onRequest(async (req, res) => {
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

exports.addPaymentMethod = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {paymentMethodId} = req.body;

      // Input validation - allow null for removing default,
      //  or valid string for setting
      // default
      if (paymentMethodId !== null &&
          (!paymentMethodId || typeof paymentMethodId !== "string")) {
        return res.status(400).json({
          error: "Valid paymentMethodId is required",
        });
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

      // Attach the payment method to the customer
      logger.info("Attaching payment method to customer:", paymentMethodId);
      const paymentMethod = await stripe.paymentMethods.attach(
          paymentMethodId,
          {customer: customerData.stripeCustomerId},
      );

      logger.info("Payment method attached to customer:", {
        id: paymentMethod.id,
        customer: paymentMethod.customer,
      });

      res.json({paymentMethod});
    } catch (error) {
      logger.error("Error adding payment method:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.createSetupIntent = functions.https.onRequest(async (req, res) => {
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

      // Create SetupIntent for the customer
      logger.info("Creating SetupIntent for customer:",
          customerData.stripeCustomerId);
      const setupIntent = await stripe.setupIntents.create({
        customer: customerData.stripeCustomerId,
        usage: "off_session",
        payment_method_types: ["card"],
      });

      logger.info("SetupIntent created:", {
        id: setupIntent.id,
        client_secret: setupIntent.client_secret,
        customer: setupIntent.customer,
      });

      res.json({
        clientSecret: setupIntent.client_secret,
        setupIntentId: setupIntent.id,
      });
    } catch (error) {
      logger.error("Error creating SetupIntent:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.getPaymentMethods = functions.https.onRequest(async (req, res) => {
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

      // Get customer to check default payment method
      const customer = await stripe.customers.retrieve(
          customerData.stripeCustomerId,
      );
      const defaultPaymentMethodId = customer.invoice_settings &&
          customer.invoice_settings
              .default_payment_method;

      // Format for frontend
      const cards = paymentMethods.data.map((pm) => ({
        id: pm.id,
        last4: pm.card.last4,
        brand: pm.card.brand,
        expMonth: pm.card.exp_month,
        expYear: pm.card.exp_year,
        isDefault: pm.id === defaultPaymentMethodId,
      }));

      res.json({paymentMethods: cards});
    } catch (error) {
      logger.error("Error getting payment methods:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.setDefaultPaymentMethod = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {paymentMethodId} = req.body;

      // Allow null for removing default, or valid string for setting default
      if (paymentMethodId !== null &&
          (!paymentMethodId || typeof paymentMethodId !== "string")) {
        return res.status(400).json({
          error: "Valid payment method ID is required",
        });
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

      // Set or remove the default payment method for the customer
      const updateData = paymentMethodId ?
          {invoice_settings: {default_payment_method: paymentMethodId}} :
          {invoice_settings: {default_payment_method: null}};

      await stripe.customers.update(customerData.stripeCustomerId, updateData);

      if (paymentMethodId) {
        logger.info("Default payment method set:", paymentMethodId);
      } else {
        logger.info("Default payment method removed");
      }
      res.json({success: true});
    } catch (error) {
      logger.error("Error setting default payment method:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.deletePaymentMethod = functions.https.onRequest(async (req, res) => {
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

// ===== EMAIL VERIFICATION FUNCTIONS =====

exports.sendVerificationCode = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const {email} = req.body;

      // Input validation
      if (!email || typeof email !== "string" || !email.includes("@")) {
        return res.status(400).json({error: "Valid email is required"});
      }

      logger.info("Sending verification code to:", email);

      // Generate a random 6-digit code
      const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
      // Store the code in Firestore with expiration (5 minutes)
      const verificationRef = db.collection("emailVerifications").doc(email);
      await verificationRef.set({
        code: verificationCode,
        email: email,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
        attempts: 0,
      });

      // Send verification email using Firebase Admin SDK
      try {
        const mailOptions = {
          from: `"BoxRides" <noreply@${process.env.GMAIL_USER || "uship-4a210.appspotmail.com"}>`,
          to: email,
          subject: "Verify Your Email - BoxRides",
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #434fa8; margin: 0;">BoxRides</h1>
                <p style="color: #666; font-size: 18px; margin: 10px 0;">Email Verification</p>
              </div>
              
              <div style="background-color: #f8f9fa; padding: 30px; border-radius: 10px; margin-bottom: 30px;">
                <h2 style="color: #333; margin: 0 0 20px 0;">Your verification code is:</h2>
                <div style="background-color: #434fa8; color: white; font-size: 32px; font-weight: bold; padding: 20px; border-radius: 8px; text-align: center; letter-spacing: 5px; margin: 20px 0;">
                  ${verificationCode}
                </div>
                <p style="color: #666; margin: 0; text-align: center;">
                  This code will expire in 5 minutes
                </p>
              </div>
              
              <div style="text-align: center; color: #666; font-size: 14px;">
                <p>If you didn't request this code, please ignore this email.</p>
                <p>© 2024 UShip. All rights reserved.</p>
              </div>
            </div>
          `,
        };

        // Use Gmail for email sending
        let emailSent = false;

        try {
          logger.info("Attempting to send email via Gmail with updated config...");
          const nodemailer = require("nodemailer");
          const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
              user: functions.config().gmail ? functions.config().gmail.user : "vivianhui05@gmail.com",
              pass: functions.config().gmail ? functions.config().gmail.password : null,
            },
          });

          // Update from address to use Gmail
          const gmailMailOptions = {
            ...mailOptions,
            from: "vivianhui05@gmail.com", // Use your Gmail address
          };

          await transporter.sendMail(gmailMailOptions);
          emailSent = true;
          logger.info("✅ Email sent successfully via Gmail");
        } catch (gmailError) {
          logger.error("❌ Gmail error:", gmailError);
          logger.error("❌ Gmail error details:", {
            message: gmailError.message,
            code: gmailError.code,
            response: gmailError.response || "No response",
          });
        }

        // Fallback: log the code for development/testing
        if (!emailSent) {
          logger.info(`📧 Verification code for ${email}: ${verificationCode}`);
          logger.warn("⚠️ No email service configured or all services failed. Code logged above for testing purposes.");
        }

        logger.info("Verification email sent successfully to:", email);
      } catch (emailError) {
        logger.error("Error sending verification email:", emailError);
        // Don't fail the request if email fails - just log it
        // In production, you might want to handle this differently
      }

      res.json({
        success: true,
        message: "Verification code sent to your email",
      });
    } catch (error) {
      logger.error("Error sending verification code:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.verifyEmailCode = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const {email, code} = req.body;

      // Debug logging
      logger.info("Received verification request:", {email, code, codeType: typeof code, codeLength: code ? code.length : "undefined"});

      // Input validation
      if (!email || typeof email !== "string" || !email.includes("@")) {
        return res.status(400).json({error: "Valid email is required"});
      }
      if (!code || typeof code !== "string" || code.length !== 6) {
        logger.error("Code validation failed:", {code, codeType: typeof code, codeLength: code ? code.length : "undefined"});
        return res.status(400).json({error: "Valid 6-digit code is required"});
      }

      logger.info("Verifying code for:", email);

      // Get the verification record
      const verificationRef = db.collection("emailVerifications").doc(email);
      const verificationDoc = await verificationRef.get();

      if (!verificationDoc.exists) {
        return res.status(400).json({error: "No verification code found for this email"});
      }

      const verificationData = verificationDoc.data();

      // Check if code has expired
      if (new Date() > verificationData.expiresAt.toDate()) {
        await verificationRef.delete();
        return res.status(400).json({error: "Verification code has expired"});
      }

      // Check if too many attempts
      if (verificationData.attempts >= 3) {
        await verificationRef.delete();
        return res.status(400).json({error: "Too many failed attempts. Please request a new code."});
      }

      // Check if code matches
      if (verificationData.code !== code) {
        // Increment attempts
        await verificationRef.update({
          attempts: verificationData.attempts + 1,
        });
        return res.status(400).json({error: "Invalid verification code"});
      }

      // Code is valid - mark email as verified
      await verificationRef.update({
        verified: true,
        verifiedAt: new Date(),
      });

      logger.info("Email verified successfully for:", email);

      res.json({
        success: true,
        message: "Email verified successfully",
      });
    } catch (error) {
      logger.error("Error verifying email code:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// Re-export functions from other modules
const orderFunctions = require("./orders");
const googleMapsFunctions = require("./googleMaps");
const reviewFunctions = require("./reviews");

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
