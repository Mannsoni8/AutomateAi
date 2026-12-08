import mongoose from "mongoose";
import dns from "node:dns";
import { config } from "./env.js";
import userModel from "../model/user.model.js";

// Use public DNS resolvers to prevent ECONNREFUSED on MongoDB SRV record lookups
try {
  dns.setServers(["8.8.8.8", "8.8.4.4", "1.1.1.1"]);
} catch (dnsErr) {
  console.warn("Could not set custom DNS servers:", dnsErr.message);
}

/**
 * Safely migrate legacy non-sparse `firebaseUid_1` index to a partial unique index
 * without dropping the users collection or deleting existing user documents.
 */
export const ensureUserIndexes = async () => {
  try {
    const collection = userModel.collection;
    const indexes = await collection.indexes().catch(() => []);
    const legacyIndex = indexes.find((idx) => idx.name === "firebaseUid_1");

    if (
      legacyIndex &&
      legacyIndex.partialFilterExpression?.firebaseUid?.$type !== "string"
    ) {
      console.info("Migrating legacy firebaseUid_1 index to partial unique index...");
      await collection.dropIndex("firebaseUid_1");
    }

    // Remove explicit null firebaseUid fields so partial index & clean schema stay consistent
    await userModel.updateMany(
      { firebaseUid: null },
      { $unset: { firebaseUid: "" } },
    );

    await userModel.createIndexes();
  } catch (err) {
    console.warn("User index migration warning:", err.message);
  }
};

export const connectDB = async (retries = 5, delayMs = 3000) => {
  if (!config.MONGO_URI) {
    console.error("❌ FATAL: MONGO_URI is missing in environment variables!");
    return;
  }
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(config.MONGO_URI, {
        serverSelectionTimeoutMS: 10000,
      });
      console.info("Data base is connected");
      await ensureUserIndexes();
      return;
    } catch (error) {
      console.error(
        `❌ MongoDB connection attempt ${attempt}/${retries} failed:`,
        error.message,
      );
      if (attempt < retries) {
        console.info(`Retrying MongoDB connection in ${delayMs / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        console.error("❌ All MongoDB connection attempts failed.");
      }
    }
  }
};

mongoose.connection.on("disconnected", () => {
  console.warn("⚠️ MongoDB disconnected");
});

mongoose.connection.on("error", (err) => {
  console.error("❌ MongoDB runtime connection error:", err.message);
});
