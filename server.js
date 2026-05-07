// server.js — Main entry point for Smart Health Surveillance backend
// This file starts the Express server, connects to MongoDB, and registers all routes.

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const app = express();

// ─── MIDDLEWARE ──────────────────────────────────────────────────────────────
// helmet() adds security HTTP headers automatically
app.use(helmet());

// cors() allows our React frontend (on a different port) to talk to this backend
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// morgan('dev') logs every HTTP request to the terminal so you can debug
app.use(morgan('dev'));

// express.json() lets us read req.body as JSON (needed for POST requests)
app.use(express.json());

// ─── ROUTES ──────────────────────────────────────────────────────────────────
// We separate routes into their own files for clean code organisation
app.use('/api/auth',    require('./routes/authRoutes'));
app.use('/api/health',  require('./routes/healthRoutes'));
app.use('/api/asha',    require('./routes/ashaRoutes'));
app.use('/api/sensor',  require('./routes/sensorRoutes'));
app.use('/api/alerts',  require('./routes/alertRoutes'));
app.use('/api/ml',      require('./routes/mlRoutes'));
app.use('/api/admin',   require('./routes/adminRoutes'));

// Health check endpoint — Render/Railway uses this to verify the service is alive
app.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'Smart Health Surveillance API', timestamp: new Date() });
});

// ─── 404 HANDLER ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ msg: `Route ${req.method} ${req.path} not found` });
});

// ─── GLOBAL ERROR HANDLER ────────────────────────────────────────────────────
// Any unhandled error thrown in a route controller lands here
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ msg: 'Internal server error', error: err.message });
});

// ─── DATABASE CONNECTION & SERVER START ──────────────────────────────────────
const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('✅ MongoDB connected successfully');
    app.listen(PORT, () => {
      console.log(`🚀 Backend server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ MongoDB connection failed:', err.message);
    process.exit(1); // Exit the process if DB fails — no point running without data
  });
