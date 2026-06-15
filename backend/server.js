'use strict';

/**
 * Carbon Footprint Awareness Platform — Express Server
 *
 * Boot sequence:
 * 1. Load environment variables
 * 2. Connect to MongoDB
 * 3. Load emission factor cache (in-memory, O(1) per-request access)
 * 4. Mount middleware (security, logging, rate limiting)
 * 5. Mount routes
 * 6. Attach global error handler
 * 7. Start listening
 */

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const mongoSanitize = require('express-mongo-sanitize');

const { connectDB } = require('./config/db');
const { loadCache } = require('./config/emissionFactorCache');
const { errorHandler } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimiter');
const AppError = require('./utils/AppError');

// ─── Route modules ────────────────────────────────────────────────────────────
const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const activitiesRoutes = require('./routes/activities');
const weeklyRecordsRoutes = require('./routes/weeklyRecords');
const wrappedReportsRoutes = require('./routes/wrappedReports');
const emissionFactorsRoutes = require('./routes/emissionFactors');
const settlementRoutes = require('./routes/settlement');

// ─── App Setup ────────────────────────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 5000;

// ─── Security Middleware ──────────────────────────────────────────────────────

/**
 * Helmet: Sets HTTP security headers (spec §14.1)
 * CSP, HSTS, X-Frame-Options, X-Content-Type-Options, etc.
 */
app.use(helmet());

/**
 * CORS: Restrict to known frontend origins (spec §14.1 — no wildcard in production)
 */
const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, mobile apps, same-origin SSR)
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: Origin ${origin} is not allowed.`));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

/**
 * MongoDB Injection Prevention (spec §14.1):
 * Strips $ and . from user inputs to prevent NoSQL injection.
 */
app.use(mongoSanitize());

// ─── General Middleware ───────────────────────────────────────────────────────

/** Parse JSON bodies (limit 10kb to prevent body-bomb DoS) */
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

/** HTTP request logging (skip in test environment) */
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

/** General API rate limiter — applied to all /api/* routes (spec §14.1) */
app.use('/api', apiLimiter);

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), env: process.env.NODE_ENV });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/activities', activitiesRoutes);
app.use('/api/weekly-records', weeklyRecordsRoutes);
app.use('/api/wrapped-reports', wrappedReportsRoutes);
app.use('/api/emission-factors', emissionFactorsRoutes);
app.use('/api/settlement', settlementRoutes);

// ─── 404 Handler ─────────────────────────────────────────────────────────────

app.all('*', (req, res, next) => {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found.`, 404));
});

// ─── Global Error Handler ─────────────────────────────────────────────────────

app.use(errorHandler);

// ─── Boot Sequence ────────────────────────────────────────────────────────────

/**
 * Initialises DB and cache, then starts the HTTP server.
 * All startup failures are fatal — process exits with code 1.
 */
async function startServer() {
  try {
    // Step 1: Connect to MongoDB
    await connectDB();

    // Step 2: Load emission factor cache (spec §14.5 — in-memory after startup)
    await loadCache();

    // Step 3: Start listening
    const server = app.listen(PORT, () => {
      console.log(`\n🚀 Server running on port ${PORT} [${process.env.NODE_ENV}]`);
      console.log(`📡 Health check: http://localhost:${PORT}/health`);
      console.log(`📚 API base: http://localhost:${PORT}/api\n`);
    });

    // ── Graceful Shutdown ─────────────────────────────────────────────────────
    const gracefulShutdown = (signal) => {
      console.log(`\n⚠️  ${signal} received. Closing HTTP server…`);
      server.close(async () => {
        console.log('✅ HTTP server closed.');
        const { disconnectDB } = require('./config/db');
        await disconnectDB();
        process.exit(0);
      });

      // Force exit after 10s if server won't close
      setTimeout(() => {
        console.error('❌ Forced shutdown after 10s timeout.');
        process.exit(1);
      }, 10_000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason) => {
      console.error('❌ Unhandled Promise Rejection:', reason);
      server.close(() => process.exit(1));
    });

    return server;
  } catch (err) {
    console.error('❌ Server failed to start:', err.message);
    process.exit(1);
  }
}

startServer();

module.exports = app; // Export for supertest in integration tests
