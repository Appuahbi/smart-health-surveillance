// models/PredictionLog.js
// Every ML prediction is stored here permanently.
// Two purposes:
//   1. Auditability — admin can see every prediction ever made
//   2. Retraining data — confirmed outbreaks become labelled training data

const mongoose = require('mongoose');

const predictionLogSchema = new mongoose.Schema(
  {
    // The raw data submitted by ASHA (as-is, before imputation)
    input_features: {
      type: Object,
      required: true,
    },
    // The features after sensor imputation (what the model actually saw)
    imputed_features: {
      type: Object,
    },
    // ML output
    predicted_risk: {
      type: Number,  // 0 or 1
      required: true,
    },
    confidence: {
      type: Number,  // float 0.0 – 1.0
      required: true,
    },
    // Array of warning strings from the inconsistency handler
    // e.g. ["SENSOR_IMPUTED: ph_level=7.2", "CONFLICT: ASHA says clear water but turbidity > 10 NTU"]
    flags: {
      type: [String],
      default: [],
    },
    // Where did this data come from?
    data_source: {
      type: String,
      enum: ['asha_only', 'with_sensors', 'simulated'],
      default: 'asha_only',
    },
    model_version: {
      type: String,
      default: '1.0-xgboost',
    },
    // Admin manually confirms whether this was a real outbreak
    // null = not yet reviewed, true = confirmed outbreak, false = false alarm
    confirmed_outbreak: {
      type: Boolean,
      default: null,
    },
    confirmed_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    confirmed_at: {
      type: Date,
    },
    // Which village/location was this prediction for?
    village_code: {
      type: String,
    },
    // ── PER YOUR REQUIREMENT: Track data accumulation over time ─────────────
    // This tells us the collection_period of the ASHA report that triggered this
    collection_period: {
      type: String,
      enum: ['weekly', 'monthly', 'annual'],
      default: 'weekly',
    },
    period_start: { type: Date },
    period_end:   { type: Date },
  },
  { timestamps: true }
);

// Index for admin logs view (newest first)
predictionLogSchema.index({ createdAt: -1 });
// Index for retraining export (only confirmed ones)
predictionLogSchema.index({ confirmed_outbreak: 1, createdAt: -1 });

module.exports = mongoose.model('PredictionLog', predictionLogSchema);
