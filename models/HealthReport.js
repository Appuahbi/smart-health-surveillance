// models/HealthReport.js
// Stores symptom reports submitted by common users (role: USER)

const mongoose = require('mongoose');

const healthReportSchema = new mongoose.Schema(
  {
    // Reference to the User who submitted this report
    // mongoose.Schema.Types.ObjectId is how you link two collections
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',           // "ref" tells Mongoose which model to populate from
      required: true,
    },
    symptoms: {
      type: [String],        // array of strings
      enum: ['diarrhea', 'nausea', 'vomiting', 'fever', 'stomach_pain',
             'headache', 'jaundice', 'typhoid', 'cholera', 'dysentery'],
      required: true,
    },
    severity: {
      type: String,
      enum: ['mild', 'moderate', 'severe'],
      required: true,
    },
    duration_days: {
      type: Number,
      min: 0,
      max: 365,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    water_source: {
      type: String,
      enum: ['tap', 'well', 'river', 'borehole', 'other'],
      required: true,
    },
    // sourceType distinguishes how the data entered the system
    // This is CRITICAL for the inconsistency tracking layer
    sourceType: {
      type: String,
      enum: ['user_submitted', 'asha_collected', 'sensor_augmented'],
      default: 'user_submitted',
    },
    // geo coordinates (optional — for future map visualisation)
    coordinates: {
      lat: Number,
      lng: Number,
    },
  },
  { timestamps: true }
);

// Index on userId + createdAt for fast "my history" queries
healthReportSchema.index({ userId: 1, createdAt: -1 });
// Index on location for community-level aggregation queries
healthReportSchema.index({ location: 1, createdAt: -1 });

module.exports = mongoose.model('HealthReport', healthReportSchema);
