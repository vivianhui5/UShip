const functions = require("firebase-functions");
const {logger} = require("firebase-functions");
const admin = require("firebase-admin");
const cors = require("cors");
const stripe = require("stripe");

// Initialize CORS middleware
const corsHandler = cors({origin: true});

// Lazy initialize Stripe to avoid deployment issues
let stripeClient = null;
const getStripeClient = () => {
  if (!stripeClient && process.env.STRIPE_SECRET_KEY) {
    stripeClient = stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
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

const db = admin.firestore();

// Generate a 10-digit verification code
const generateVerificationCode = () => {
  return Math.floor(1000000000 + Math.random() * 9000000000).toString();
};

exports.createOrder = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const orderData = req.body;

      // Validate required fields
      if (!orderData.pickupAddress || !orderData.destinationAddress) {
        return res.status(400).json({
          error: "Pickup and destination addresses are required",
        });
      }

      // Generate verification code
      const verificationCode = generateVerificationCode();

      const order = {
        ...orderData,
        userId: user.uid,
        status: "pending",
        verificationCode: verificationCode,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      const orderRef = await db.collection("orders").add(order);

      res.json({orderId: orderRef.id, verificationCode: verificationCode, order});
    } catch (error) {
      logger.error("Error creating order:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.updateOrderStatus = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {orderId, status, updates} = req.body;

      if (!orderId || !status) {
        return res.status(400).json({
          error: "Order ID and status are required",
        });
      }

      const orderRef = db.collection("orders").doc(orderId);
      const orderDoc = await orderRef.get();

      if (!orderDoc.exists) {
        return res.status(404).json({error: "Order not found"});
      }

      const orderData = orderDoc.data();

      // Check if user is authorized to update this order
      if (orderData.userId !== user.uid &&
          orderData.driverId !== user.uid) {
        return res.status(403).json({
          error: "Unauthorized to update this order",
        });
      }

      const updateData = {
        status,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        ...updates,
      };

      await orderRef.update(updateData);

      res.json({success: true, orderId, status});
    } catch (error) {
      logger.error("Error updating order status:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.processOrderPayment = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {orderId, paymentMethodId, amount} = req.body;

      if (!orderId || !paymentMethodId || !amount) {
        return res.status(400).json({
          error: "Order ID, payment method, and amount are required",
        });
      }

      // Get order details
      const orderDoc = await db.collection("orders").doc(orderId).get();
      if (!orderDoc.exists) {
        return res.status(404).json({error: "Order not found"});
      }

      const orderData = orderDoc.data();
      if (orderData.userId !== user.uid) {
        return res.status(403).json({error: "Unauthorized"});
      }

      // Get user's Stripe customer ID
      const userDoc = await db.collection("users").doc(user.uid).get();
      const userData = userDoc.data();

      if (!userData || !userData.stripeCustomerId) {
        return res.status(400).json({error: "No Stripe customer found"});
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(500).json({error: "Stripe not configured"});
      }

      // Create and confirm payment intent
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amount * 100),
        currency: "usd",
        customer: userData.stripeCustomerId,
        payment_method: paymentMethodId,
        confirmation_method: "automatic",
        confirm: true,
        metadata: {
          orderId,
          firebaseUid: user.uid,
          type: "delivery_payment",
        },
        description: `BoxRides delivery payment for order ${orderId}`,
      });

      if (paymentIntent.status === "succeeded") {
        // Update order with payment info
        await db.collection("orders").doc(orderId).update({
          paymentStatus: "paid",
          paymentIntentId: paymentIntent.id,
          paidAmount: amount,
          paidAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        res.json({success: true, paymentIntent});
      } else {
        throw new Error(`Payment failed with status: ${paymentIntent.status}`);
      }
    } catch (error) {
      logger.error("Error processing order payment:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.getUserOrders = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);

      const ordersRef = db.collection("orders");
      const userOrdersQuery = ordersRef.where("userId", "==", user.uid);
      const driverOrdersQuery = ordersRef.where("driverId", "==", user.uid);

      const [userOrders, driverOrders] = await Promise.all([
        userOrdersQuery.get(),
        driverOrdersQuery.get(),
      ]);

      const orders = [];

      userOrders.forEach((doc) => {
        orders.push({id: doc.id, ...doc.data(), role: "customer"});
      });

      driverOrders.forEach((doc) => {
        orders.push({id: doc.id, ...doc.data(), role: "driver"});
      });

      // Sort by creation date (newest first)
      orders.sort((a, b) => {
        const dateA = (a.createdAt && a.createdAt.toDate()) || new Date(0);
        const dateB = (b.createdAt && b.createdAt.toDate()) || new Date(0);
        return dateB - dateA;
      });

      res.json({orders});
    } catch (error) {
      logger.error("Error getting user orders:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.getAllOrders = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      await verifyAuthToken(req);

      const ordersRef = db.collection("orders");
      const querySnapshot = await ordersRef.get();
      const orders = [];

      querySnapshot.forEach((doc) => {
        orders.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      // Sort by creation date (newest first)
      orders.sort((a, b) => {
        const dateA = (a.createdAt && a.createdAt.toDate()) || new Date(0);
        const dateB = (b.createdAt && b.createdAt.toDate()) || new Date(0);
        return dateB - dateA;
      });

      res.json({orders});
    } catch (error) {
      logger.error("Error getting all orders:", error);
      res.status(500).json({error: error.message});
    }
  });
});

exports.assignDriverToOrder = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {orderId, driverInfo} = req.body;

      if (!orderId || !driverInfo) {
        return res.status(400).json({
          error: "Order ID and driver info are required",
        });
      }

      const orderRef = db.collection("orders").doc(orderId);
      const orderDoc = await orderRef.get();

      if (!orderDoc.exists) {
        return res.status(404).json({error: "Order not found"});
      }

      const orderData = orderDoc.data();

      // Only allow the driver themselves to assign themselves,
      // or the customer to assign a driver
      if (user.uid !== driverInfo.driverId &&
          user.uid !== orderData.userId) {
        return res.status(403).json({error: "Unauthorized"});
      }

      // Update order with driver assignment
      await orderRef.update({
        driverId: driverInfo.driverId,
        driverName: driverInfo.driverName,
        driverEmail: driverInfo.driverEmail,
        driverPhone: driverInfo.driverPhone,
        status: "assigned",
        assignedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      res.json({success: true, orderId, driverId: driverInfo.driverId});
    } catch (error) {
      logger.error("Error assigning driver to order:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ===== CANCEL ORDER =====

exports.cancelOrder = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const user = await verifyAuthToken(req);
      const {orderId} = req.body;

      if (!orderId) {
        return res.status(400).json({
          error: "Order ID is required",
        });
      }

      const orderRef = db.collection("orders").doc(orderId);
      const orderDoc = await orderRef.get();

      if (!orderDoc.exists) {
        return res.status(404).json({error: "Order not found"});
      }

      const orderData = orderDoc.data();

      // Only allow the customer who created the order to cancel it
      if (user.uid !== orderData.userId) {
        return res.status(403).json({error: "Unauthorized: Only the customer can cancel this order"});
      }

      // Check if order can be cancelled (only pending or accepted orders)
      if (!["pending", "accepted"].includes(orderData.status)) {
        return res.status(400).json({error: "Cannot cancel an order that is already picked up, in transit, or delivered"});
      }

      // Client will notify driver via messaging service after successful cancellation
      if (orderData.driverId || (orderData.acceptedBy && orderData.acceptedBy.driverId)) {
        // no-op on server
      }

      // Update order status to cancelled instead of deleting
      await orderRef.update({
        status: "cancelled",
        cancelledAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      console.log(`✅ Order ${orderId} status updated to cancelled`);

      res.json({success: true, message: "Order cancelled successfully"});
    } catch (error) {
      logger.error("Error cancelling order:", error);
      res.status(500).json({error: error.message});
    }
  });
});
