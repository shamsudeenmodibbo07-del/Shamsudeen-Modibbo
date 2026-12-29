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

app.get("/", (req, res) => {
  res.json({ service: "Modibbo Security", status: "online" });
});

app.post("/activate", async (req, res) => {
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

    const result = await db.runTransaction(async (transaction) => {
      const freshDoc = await transaction.get(doc.ref);
      const license = freshDoc.data();

      if (license.status !== "active") {
        throw new Error("License is not active");
      }

      if (license.expiresAt) {
        const expiry = license.expiresAt.toDate
          ? license.expiresAt.toDate()
          : new Date(license.expiresAt);

        if (expiry.getTime() <= Date.now()) {
          throw new Error("License expired");
        }
      }

      if (license.deviceId && license.deviceId !== deviceId) {
        throw new Error("License already activated on another device");
      }

      if (!license.deviceId) {
        transaction.update(doc.ref, {
          deviceId,
          activatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      }

      return {
        success: true,
        expiresAt: license.expiresAt || "Lifetime"
      };
    });

    res.json(result);

  } catch (error) {
    res.status(403).json({
      success: false,
      message: error.message
    });
  }
});

const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("Modibbo Security API running on port " + PORT);
});
