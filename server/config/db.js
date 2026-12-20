const mongoose = require('mongoose');
const { ensureSeeded } = require('../utils/seed');
const { sanitizeErrorMessage } = require('./env');

let cached = globalThis.__mongooseCache;
if (!cached) {
  cached = globalThis.__mongooseCache = { conn: null, promise: null, listenersAttached: false };
}

const getMongoUri = () => {
  return (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim();
};

const attachListeners = () => {
  if (cached.listenersAttached) return;
  cached.listenersAttached = true;

  mongoose.connection.on('disconnected', () => {
    cached.conn = null;
    cached.promise = null;
  });

  mongoose.connection.on('error', (err) => {
    console.error(`[MongoDB Connection Error] ${sanitizeErrorMessage(err.message)}`);
    if (mongoose.connection.readyState !== 1) {
      cached.conn = null;
      cached.promise = null;
    }
  });
};

const connectDB = async ({ autoSeed = true } = {}) => {
  attachListeners();

  if (mongoose.connection.readyState === 1) {
    if (autoSeed) {
      await ensureSeeded().catch((err) => {
        console.error('[Seed Warning]', sanitizeErrorMessage(err.message));
      });
    }
    return mongoose.connection;
  }

  // If a previous connection dropped or is closing, clear stale promise so we reconnect cleanly
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    cached.conn = null;
    if (mongoose.connection.readyState === 3) {
      cached.promise = null;
    }
  }

  const configuredUri = getMongoUri();
  if (process.env.VERCEL && !configuredUri) {
    const err = new Error(
      'MONGODB_URI environment variable is not configured in Vercel Project Settings.'
    );
    err.statusCode = 503;
    err.expose = true;
    throw err;
  }

  const mongoUri = configuredUri || 'mongodb://127.0.0.1:27017/chemistry_lab_db';

  if (!cached.promise) {
    const isServerless = Boolean(process.env.VERCEL);
    cached.promise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: isServerless ? 8000 : 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: isServerless ? 5 : 10,
        minPoolSize: 0
      })
      .then((m) => {
        console.log(`[MongoDB] Database Connected: ${m.connection.host}/${m.connection.name}`);
        return m;
      })
      .catch((error) => {
        cached.promise = null;
        cached.conn = null;
        throw error;
      });
  }

  try {
    cached.conn = await cached.promise;
    if (autoSeed) {
      await ensureSeeded().catch((err) => {
        console.error('[Seed Warning]', sanitizeErrorMessage(err.message));
      });
    }
    return cached.conn;
  } catch (error) {
    const safeMsg = sanitizeErrorMessage(error.message);
    console.error(`[MongoDB Error] ${safeMsg}`);
    if (!process.env.VERCEL) {
      console.error('Tip: Make sure MongoDB service is running (e.g., net start MongoDB in an admin terminal).');
    }
    const dbErr = new Error(
      process.env.VERCEL
        ? 'Database connection failed. Please verify MONGODB_URI and Atlas network access (0.0.0.0/0).'
        : `Database connection failed: ${safeMsg}`
    );
    dbErr.statusCode = error.statusCode || 503;
    dbErr.expose = true;
    throw dbErr;
  }
};

module.exports = connectDB;
module.exports.getMongoUri = getMongoUri;
