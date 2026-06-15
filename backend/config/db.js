'use strict';

const mongoose = require('mongoose');

/** @type {boolean} */
let isConnected = false;

/**
 * Establishes a connection to MongoDB using the MONGODB_URI environment variable.
 * Implements basic retry logic (3 attempts, 5 s delay between retries).
 *
 * This function is idempotent — calling it when already connected is a no-op.
 *
 * @returns {Promise<void>}
 * @throws {Error} if all connection attempts fail
 */
async function connectDB() {
  if (isConnected) return;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not set. Check your .env file.');
  }

  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 5_000;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await mongoose.connect(uri, {
        // Recommended options for production Mongoose 8+
        serverSelectionTimeoutMS: 10_000, // Give up selecting a server after 10s
        socketTimeoutMS: 45_000,          // Close sockets after 45s of inactivity
      });

      isConnected = true;
      console.log(`[DB] Connected to MongoDB (attempt ${attempt}/${MAX_RETRIES})`);
      return;
    } catch (err) {
      console.error(`[DB] Connection attempt ${attempt}/${MAX_RETRIES} failed:`, err.message);

      if (attempt === MAX_RETRIES) {
        throw new Error(`[DB] Could not connect to MongoDB after ${MAX_RETRIES} attempts: ${err.message}`);
      }

      console.log(`[DB] Retrying in ${RETRY_DELAY_MS / 1000}s…`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

/**
 * Closes the MongoDB connection. Used primarily during graceful shutdown and in tests.
 *
 * @returns {Promise<void>}
 */
async function disconnectDB() {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
  console.log('[DB] Disconnected from MongoDB.');
}

module.exports = { connectDB, disconnectDB };
