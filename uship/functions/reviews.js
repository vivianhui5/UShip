const functions = require("firebase-functions");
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

// ===== SUBMIT DRIVER REVIEW =====

exports.submitDriverReview = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const decodedToken = await verifyAuthToken(req);
      const customerId = decodedToken.uid;

      const {
        driverId,
        orderId,
        rating,
        note = "",
      } = req.body;

      // Validation
      if (!driverId || !orderId || !rating) {
        return res.status(400).json({
          error: "driverId, orderId, and rating are required",
        });
      }

      if (typeof rating !== "number" || rating < 1 || rating > 5) {
        return res.status(400).json({
          error: "Rating must be a number between 1 and 5",
        });
      }

      if (note && typeof note !== "string") {
        return res.status(400).json({
          error: "Note must be a string",
        });
      }

      if (note && note.length > 500) {
        return res.status(400).json({
          error: "Note cannot exceed 500 characters",
        });
      }

      const db = admin.firestore();

      // Check if review already exists for this order
      const existingReviewQuery = await db
          .collection("reviews")
          .where("orderId", "==", orderId)
          .where("customerId", "==", customerId)
          .limit(1)
          .get();

      if (!existingReviewQuery.empty) {
        return res.status(400).json({
          error: "Review already exists for this order",
        });
      }

      // Check if the order exists and belongs to this customer
      const orderDoc = await db.collection("orders").doc(orderId).get();
      if (!orderDoc.exists) {
        return res.status(404).json({
          error: "Order not found",
        });
      }

      const orderData = orderDoc.data();
      if (orderData.customerId !== customerId) {
        return res.status(403).json({
          error: "Unauthorized: Order does not belong to this customer",
        });
      }

      // Verify the driver is assigned to this order
      if (orderData.driverId !== driverId) {
        return res.status(400).json({
          error: "Driver is not assigned to this order",
        });
      }

      // Check if the order is completed/delivered
      const validStatuses = ["delivered", "completed"];
      if (!validStatuses.includes(orderData.status)) {
        return res.status(400).json({
          error: "Can only review after order is delivered",
        });
      }

      logger.info(
          `Submitting review for driver ${driverId} by customer ${customerId}`,
      );

      // Use transaction to ensure data consistency
      const result = await db.runTransaction(async (transaction) => {
        // Get current driver data
        const driverRef = db.collection("drivers").doc(driverId);
        const driverDoc = await transaction.get(driverRef);

        let driverData = {};
        let currentAverage = 0;
        let currentTotal = 0;

        if (driverDoc.exists) {
          driverData = driverDoc.data();
          currentAverage = driverData.averageRating || 0;
          currentTotal = driverData.totalReviews || 0;
        }
        // If driver doesn't exist, we'll create it with initial values

        // Calculate new average rating
        const newTotal = currentTotal + 1;
        const newAverage = ((currentAverage * currentTotal) + rating) /
          newTotal;

        // Create review document
        const reviewRef = db.collection("reviews").doc();
        const reviewData = {
          id: reviewRef.id,
          customerId,
          driverId,
          orderId,
          rating,
          note: note.trim(),
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        // Update driver's rating statistics
        const driverUpdateData = {
          averageRating: Math.round(newAverage * 100) / 100,
          totalReviews: newTotal,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        // If this is the first review, set the initial timestamp
        if (currentTotal === 0) {
          driverUpdateData.firstReviewAt =
            admin.firestore.FieldValue.serverTimestamp();
        }

        // Update order to mark as reviewed
        const orderUpdateData = {
          reviewSubmitted: true,
          reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        // Execute all updates in transaction
        transaction.set(reviewRef, reviewData);

        // Create or update driver document
        if (driverDoc.exists) {
          transaction.update(driverRef, driverUpdateData);
        } else {
          // Create new driver document with initial data
          const newDriverData = {
            id: driverId,
            averageRating: driverUpdateData.averageRating,
            totalReviews: driverUpdateData.totalReviews,
            firstReviewAt: driverUpdateData.firstReviewAt,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          };
          transaction.set(driverRef, newDriverData);
        }

        transaction.update(orderDoc.ref, orderUpdateData);

        return {
          reviewId: reviewRef.id,
          newDriverAverage: driverUpdateData.averageRating,
          newDriverTotal: newTotal,
        };
      });

      logger.info(`Review submitted successfully: ${result.reviewId}`);
      logger.info(
          `Driver ${driverId} new average: ${result.newDriverAverage} ` +
          `(${result.newDriverTotal} reviews)`,
      );

      res.json({
        success: true,
        reviewId: result.reviewId,
        message: "Review submitted successfully",
        driverStats: {
          averageRating: result.newDriverAverage,
          totalReviews: result.newDriverTotal,
        },
      });
    } catch (error) {
      logger.error("Error submitting driver review:", error);

      if (error.message.includes("Driver not found")) {
        return res.status(404).json({error: "Driver not found"});
      }

      res.status(500).json({
        error: error.message || "Failed to submit review",
      });
    }
  });
});

// ===== GET DRIVER REVIEWS =====

exports.getDriverReviews = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      logger.info("🚀 getDriverReviews function called");

      await verifyAuthToken(req);
      logger.info("✅ Auth token verified");

      const {driverId, limit = 10, offset = 0} = req.query;
      logger.info(
          `📋 Query params: driverId=${driverId}, ` +
          `limit=${limit}, offset=${offset}`,
      );

      if (!driverId) {
        logger.error("❌ No driverId provided");
        return res.status(400).json({
          error: "driverId is required",
        });
      }

      const limitNum = parseInt(limit);
      const offsetNum = parseInt(offset);

      if (limitNum > 50) {
        logger.error("❌ Limit too high:", limitNum);
        return res.status(400).json({
          error: "Limit cannot exceed 50",
        });
      }

      const db = admin.firestore();
      logger.info("✅ Firestore initialized");

      // Get reviews for the driver
      logger.info("🔍 Querying reviews collection...");
      let query = db
          .collection("reviews")
          .where("driverId", "==", driverId)
          .orderBy("createdAt", "desc")
          .limit(limitNum);

      if (offsetNum > 0) {
        query = query.offset(offsetNum);
      }

      logger.info("📊 Executing Firestore query...");
      const reviewsSnapshot = await query.get();
      logger.info(`✅ Found ${reviewsSnapshot.docs.length} reviews`);
      const reviews = [];

      // Process reviews without customer data first to ensure
      // basic functionality works
      reviewsSnapshot.docs.forEach((doc) => {
        const reviewData = doc.data();
        reviews.push({
          id: doc.id,
          rating: reviewData.rating,
          note: reviewData.note,
          createdAt: reviewData.createdAt,
          orderId: reviewData.orderId,
          customerId: reviewData.customerId,
          customer: {
            // Default name, will be updated if customer data is available
            name: "Anonymous",
          },
        });
      });

      // Now try to enrich with customer data, but don't fail if it doesn't work
      try {
        await Promise.all(reviews.map(async (review) => {
          try {
            const customerDoc = await db
                .collection("customers")
                .doc(review.customerId)
                .get();

            if (customerDoc.exists) {
              const customerData = customerDoc.data();
              review.customer.name = customerData.fullName || "Anonymous";
            }
          } catch (error) {
            logger.warn(
                `Error fetching customer data for review ${review.id}:`,
                error,
            );
            // Keep the review with default "Anonymous" name
          }
        }));
      } catch (error) {
        logger.warn("Error enriching reviews with customer data:", error);
        // Continue with reviews that have default names
      }

      // Get driver stats
      const driverDoc = await db.collection("drivers").doc(driverId).get();
      const driverData = driverDoc.exists ? driverDoc.data() : {};

      const responseData = {
        success: true,
        reviews,
        stats: {
          averageRating: driverData.averageRating || 0,
          totalReviews: driverData.totalReviews || 0,
        },
        pagination: {
          limit: limitNum,
          offset: offsetNum,
          hasMore: reviews.length === limitNum, // Simple pagination check
        },
      };

      logger.info("📤 Sending response:", {
        reviewCount: reviews.length,
        driverStats: responseData.stats,
      });

      res.json(responseData);
    } catch (error) {
      logger.error("Error fetching driver reviews:", error);
      res.status(500).json({
        error: "Failed to fetch reviews",
      });
    }
  });
});

// ===== GET REVIEW ELIGIBILITY =====

exports.checkReviewEligibility = functions.https.onRequest(async (req, res) => {
  return corsHandler(req, res, async () => {
    try {
      const decodedToken = await verifyAuthToken(req);
      const customerId = decodedToken.uid;

      const {orderId} = req.query;

      if (!orderId) {
        return res.status(400).json({
          error: "orderId is required",
        });
      }

      const db = admin.firestore();

      // Check if order exists and belongs to customer
      const orderDoc = await db.collection("orders").doc(orderId).get();
      if (!orderDoc.exists) {
        return res.status(404).json({
          error: "Order not found",
        });
      }

      const orderData = orderDoc.data();
      if (orderData.customerId !== customerId) {
        return res.status(403).json({
          error: "Unauthorized: Order does not belong to this customer",
        });
      }

      // Check if already reviewed (for display purposes only)
      const existingReviewQuery = await db
          .collection("reviews")
          .where("orderId", "==", orderId)
          .where("customerId", "==", customerId)
          .limit(1)
          .get();

      const alreadyReviewed = !existingReviewQuery.empty;

      // Check if eligible for review (delivered/completed status)
      // Every delivered order is eligible for review
      const isEligible = (orderData.status === "delivered" ||
        orderData.status === "completed") &&
        !!orderData.driverId;

      res.json({
        success: true,
        eligible: isEligible,
        alreadyReviewed,
        orderStatus: orderData.status,
        driverId: orderData.driverId || null,
      });
    } catch (error) {
      logger.error("Error checking review eligibility:", error);
      res.status(500).json({
        error: "Failed to check review eligibility",
      });
    }
  });
});

