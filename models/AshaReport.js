// models/AshaReport.js
// ASHA (Accredited Social Health Activist) field reports
// ASHA workers visit households weekly and collect this data.
// Per your requirement: we now store collection_period to track weekly → monthly → annual rollups

const mongoose = require('mongoose');

const caseEntrySchema = new mongoose.Schema({
  age_group: { type: String, enum: ['child', 'adult', 'elderly'], required: true },
  symptom:   { type: String, required: true },
  count:     { type: Number, min: 0, required: true },
}, { _id: false }); // _id: false — sub-documents don't need their own IDs

const ashaReportSchema = new mongoose.Schema(
  {
    ashaId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    village_code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,   // standardise: 'up-lkn-042' → 'UP-LKN-042'
    },
    households_visited: {
      type: Number,
      min: 0,
      required: true,
    },
    cases: [caseEntrySchema],  // array of sub-documents using the schema above

    water_quality_obs: {
      type: String,
      enum: ['clear', 'turbid', 'coloured', 'odorous'],
      required: true,
    },
    sanitation_obs: {
      type: String,
      enum: ['good', 'moderate', 'poor'],
      required: true,
    },
    // ── PER YOUR REQUIREMENT: Track the time period this report covers ──────
    // ASHA submits weekly but admin can roll up to monthly/annual
    collection_period: {
      type: String,
      enum: ['weekly', 'monthly', 'annual'],
      default: 'weekly',
    },
    // The actual date range this submission covers
    period_start: { type: Date, required: true },
    period_end:   { type: Date, required: true },

    // Free-text notes from ASHA worker
    notes: { type: String, maxlength: 1000 },

    // Has this report been reviewed by admin?
    reviewed: { type: Boolean, default: false },
    reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Index for village trend queries
ashaReportSchema.index({ village_code: 1, period_start: -1 });
ashaReportSchema.index({ ashaId: 1, createdAt: -1 });

module.exports = mongoose.model('AshaReport', ashaReportSchema);
