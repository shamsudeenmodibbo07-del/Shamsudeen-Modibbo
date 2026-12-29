const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

const db = admin.firestore();

exports.activateLicense = functions.https.onRequest(async (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(204).send("");
  }

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "POST only" });
  }

  try {
    const { licenseKey, deviceId } = req.body;

    if (!licenseKey || !deviceId) {
      return res.status(400).json({
        success: false,
        message: "License key and device ID are required"
      });
    }

    const snapshot = await db.collection("customer_licenses")
      .where("key", "==", licenseKey.trim())
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({
        success: false,
        message: "Invalid license key"
      });
    }

    const doc = snapshot.docs[0];
    const license = doc.data();

    if (license.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "License is not active"
      });
    }

    if (license.expiresAt) {
      const expiry = license.expiresAt.toDate
        ? license.expiresAt.toDate()
        : new Date(license.expiresAt);

      if (expiry.getTime() < Date.now()) {
        return res.status(403).json({
          success: false,
          message: "License expired"
        });
      }
    }

    if (license.deviceId && license.deviceId !== deviceId) {
      return res.status(403).json({
        success: false,
        message: "License already activated on another device"
      });
    }

    if (!license.deviceId) {
      await doc.ref.update({
        deviceId: deviceId,
        activatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    return res.json({
      success: true,
      message: "License activated successfully",
      expiresAt: license.expiresAt || "Lifetime"
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
});
