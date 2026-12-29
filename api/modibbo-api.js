const express = require("express");
const admin = require("firebase-admin");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

const serviceAccount = JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// API health check
app.get("/", (req, res) => {
  res.json({
    service: "Modibbo Security",
    status: "online"
  });
});

// License activation
app.post("/activate", async (req, res) => {
  try {
    const { licenseKey, deviceId } = req.body;

    if (!licenseKey || !deviceId) {
      return res.status(400).json({
        success: false,
        message: "License key and device ID are required."
      });
    }

    const snapshot = await db
      .collection("customer_licenses")
      .where("licenseKey", "==", licenseKey)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({
        success: false,
        message: "Invalid license key."
      });
    }

    const doc = snapshot.docs[0];
    const license = doc.data();

    if (license.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "This license is not active."
      });
    }

    const expiry = license.expiresAt || license.expiry;

    if (expiry) {
      const expiryDate = expiry.toDate
        ? expiry.toDate()
        : new Date(expiry);

      if (isNaN(expiryDate.getTime()) || expiryDate < new Date()) {
        return res.status(403).json({
          success: false,
          message: "This license has expired."
        });
      }
    }

    if (license.deviceId && license.deviceId !== deviceId) {
      return res.status(403).json({
        success: false,
        message: "License is already activated on another device."
      });
    }

    if (!license.deviceId) {
      await doc.ref.update({
        deviceId: deviceId
      });
    }

    return res.json({
      success: true,
      message: "License activated successfully.",
      expiry: expiry || null
    });

  } catch (error) {
    console.error("Activation error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error. Please try again."
    });
  }
});

app.post("/validate", async (req, res) => {
  try {
    const { licenseKey, deviceId } = req.body;

    if (!licenseKey || !deviceId) {
      return res.status(400).json({
        success: false,
        message: "License key and device ID are required."
      });
    }

    const snapshot = await db
      .collection("customer_licenses")
      .where("licenseKey", "==", licenseKey)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({
        success: false,
        message: "Invalid license."
      });
    }

    const license = snapshot.docs[0].data();

    if (license.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "License is suspended or inactive."
      });
    }

    if (license.deviceId !== deviceId) {
      return res.status(403).json({
        success: false,
        message: "Device not authorized."
      });
    }

    const expiry = license.expiresAt || license.expiry;

    if (expiry) {
      const expiryDate = expiry.toDate
        ? expiry.toDate()
        : new Date(expiry);

      if (isNaN(expiryDate.getTime()) || expiryDate < new Date()) {
        return res.status(403).json({
          success: false,
          message: "License has expired."
        });
      }
    }

    return res.json({
      success: true,
      message: "License is valid."
    });

  } catch (error) {
    console.error("Validation error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error. Please try again."
    });
  }
});
const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Modibbo Security API running on port ${PORT}`);
});
