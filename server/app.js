const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

if (!process.env.VERCEL) {
  dotenv.config({ path: path.join(__dirname, '.env') });
}

const connectDB = require('./config/db');
const { isProduction, sanitizeErrorMessage } = require('./config/env');
const errorHandler = require('./middleware/error');

// Route imports
const authRoutes = require('./routes/authRoutes');
const experimentRoutes = require('./routes/experimentRoutes');
const chemicalRoutes = require('./routes/chemicalRoutes');
const equipmentRoutes = require('./routes/equipmentRoutes');
const quizRoutes = require('./routes/quizRoutes');
const reportRoutes = require('./routes/reportRoutes');
const classroomRoutes = require('./routes/classroomRoutes');
const resourceRoutes = require('./routes/resourceRoutes');
const adminRoutes = require('./routes/adminRoutes');
const uploadRoutes = require('./routes/uploadRoutes');

const app = express();

// Trust Vercel / reverse-proxy headers (required for express-rate-limit & req.ip)
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false
}));

// Safe CORS setup supporting localhost, comma-separated CLIENT_URL, and Vercel preview/prod domains
const normalizeOrigin = (url) => (url ? url.trim().replace(/\/+$/, '') : '');

const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const vercelOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ''
].filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    'http://localhost:5000',
    'http://127.0.0.1:5000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...envOrigins,
    ...vercelOrigins
  ])
);

const corsOptionsDelegate = (req, callback) => {
  const origin = normalizeOrigin(req.headers.origin);
  const reqHost = req.headers['x-forwarded-host'] || req.headers.host;

  let isSameHost = false;
  if (origin && reqHost) {
    try {
      const originHost = new URL(origin).host;
      isSameHost = reqHost.split(',').map((h) => h.trim()).includes(originHost);
    } catch (_) {
      isSameHost = false;
    }
  }

  const isAllowedVercelFallback =
    !process.env.CLIENT_URL && origin && origin.endsWith('.vercel.app');

  if (
    !origin ||
    process.env.NODE_ENV === 'development' ||
    allowedOrigins.includes('*') ||
    allowedOrigins.includes(origin) ||
    isSameHost ||
    isAllowedVercelFallback
  ) {
    callback(null, {
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      maxAge: 86400
    });
  } else {
    const err = new Error(`CORS policy: Origin ${origin} is not allowed`);
    err.statusCode = 403;
    err.expose = true;
    callback(err);
  }
};

app.use(cors(corsOptionsDelegate));
app.options('*', cors(corsOptionsDelegate));

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Dev logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Serve persistent uploaded files from MongoDB (with local disk fallback outside Vercel)
app.get('/uploads/:filename', async (req, res, next) => {
  try {
    await connectDB({ autoSeed: false });
    return uploadRoutes.serveUploadedFile(req, res, next);
  } catch (err) {
    return next(err);
  }
});

// Rate limiting for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this IP, please try again after 15 minutes' }
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);

// API root summary (does not block on DB)
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'online',
    system: '3D Chemistry Virtual Laboratory API',
    realtime: !process.env.VERCEL,
    health: '/api/health'
  });
});

// Health check endpoint (actively probes DB and reports accurate HTTP status)
app.get('/api/health', async (req, res) => {
  const readyStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  let dbError = null;
  const dbConfigured = Boolean(connectDB.getMongoUri()) || !process.env.VERCEL;

  if (mongoose.connection.readyState !== 1 && dbConfigured) {
    try {
      await connectDB({ autoSeed: false });
    } catch (err) {
      dbError = sanitizeErrorMessage(err.message);
    }
  } else if (!dbConfigured) {
    dbError = 'MONGODB_URI is not configured in Vercel Environment Variables.';
  }

  const stateCode = mongoose.connection.readyState;
  const connected = stateCode === 1;
  const jwtConfigured = Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) || !isProduction();

  res.status(connected ? 200 : 503).json({
    status: connected ? 'online' : 'degraded',
    system: '3D Chemistry Virtual Laboratory API',
    environment: process.env.VERCEL ? 'vercel-serverless' : process.env.NODE_ENV || 'development',
    realtime: !process.env.VERCEL,
    auth: {
      jwtConfigured
    },
    database: {
      configured: dbConfigured,
      connected,
      state: readyStates[stateCode] || 'unknown',
      ...(dbError ? { error: dbError } : {})
    },
    timestamp: new Date()
  });
});

// Ensure MongoDB is connected before handling API data routes (serverless safe)
app.use('/api', async (req, res, next) => {
  if (req.method === 'OPTIONS') {
    return next();
  }
  try {
    await connectDB();
    next();
  } catch (err) {
    res.status(err.statusCode || 503).json({
      success: false,
      message: sanitizeErrorMessage(err.message) || 'Database service unavailable. Check MONGODB_URI configuration.'
    });
  }
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/experiments', experimentRoutes);
app.use('/api/chemicals', chemicalRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/classroom', classroomRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/upload', uploadRoutes);

// Return JSON 404 for unknown API endpoints
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`
  });
});

// Serve static frontend build from client/dist when running Express directly outside Vercel
const clientDistPath = path.join(__dirname, '../client/dist');

if (!process.env.VERCEL && fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));

  // Fallback to index.html for client-side React Router navigation
  app.get('*', (req, res, next) => {
    if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/uploads')) {
      return next();
    }
    const indexPath = path.join(clientDistPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      status: 'online',
      system: '3D Chemistry Virtual Laboratory API',
      mode: process.env.VERCEL ? 'vercel-serverless' : process.env.NODE_ENV || 'development',
      realtime: !process.env.VERCEL,
      health: '/api/health'
    });
  });
}

// Centralized error handler
app.use(errorHandler);

module.exports = app;
