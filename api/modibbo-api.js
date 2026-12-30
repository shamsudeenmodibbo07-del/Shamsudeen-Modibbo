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

function getExpiry(license) {
  const expiry = license.expiresAt || license.expiry;

  if (!expiry) return null;

  const date = expiry.toDate
    ? expiry.toDate()
    : new Date(expiry);

  if (isNaN(date.getTime())) {
    return false;
  }

  return date;
}

async function findLicense(licenseKey) {
  const collections = ["licenses", "customer_licenses"];

  for (const name of collections) {
    const snapshot = await db
      .collection(name)
      .where("licenseKey", "==", licenseKey)
      .limit(1)
      .get();

    if (!snapshot.empty) {
      return snapshot.docs[0];
    }
  }

  return null;
}

// Health check
app.get("/", (req, res) => {
  res.json({
    service: "Modibbo Security",
    status: "online"
  });
});

// Activate license
app.post("/activate", async (req, res) => {
  try {
    const { licenseKey, deviceId } = req.body;

    if (!licenseKey || !deviceId) {
      return res.status(400).json({
        success: false,
        message: "License key and device ID are required."
      });
    }

    const doc = await findLicense(licenseKey.trim());

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Invalid license key."
      });
    }

    const license = doc.data();

    if (license.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "This license is not active."
      });
    }

    const expiry = getExpiry(license);

    if (expiry === false || (expiry && expiry < new Date())) {
      return res.status(403).json({
        success: false,
        message: "This license has expired."
      });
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
      expiry: expiry ? expiry.toISOString() : null
    });

  } catch (error) {
    console.error("Activation error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error. Please try again."
    });
  }
});

// Validate saved license
app.post("/validate", async (req, res) => {
  try {
    const { licenseKey, deviceId } = req.body;

    if (!licenseKey || !deviceId) {
      return res.status(400).json({
        success: false,
        message: "License key and device ID are required."
      });
    }

    const doc = await findLicense(licenseKey.trim());

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Invalid license."
      });
    }

    const license = doc.data();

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

    const expiry = getExpiry(license);

    if (expiry === false || (expiry && expiry < new Date())) {
      return res.status(403).json({
        success: false,
        message: "License has expired."
      });
    }

    return res.json({
      success: true,
      message: "License is valid.",
      expiry: expiry ? expiry.toISOString() : null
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
