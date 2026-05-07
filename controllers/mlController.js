// controllers/mlController.js
// This controller:
//   1. Receives ASHA-submitted data from the frontend
//   2. Calls the FastAPI ML service
//   3. Saves the prediction log to MongoDB
//   4. Appends ASHA data to toy_dataset.csv for future retraining
//   5. Triggers email/SMS if high risk
//   6. Returns result to frontend

const axios  = require('axios');
const path   = require('path');
const fs     = require('fs');
const PredictionLog = require('../models/PredictionLog');
const Alert         = require('../models/Alert');
const { sendEmailAlert } = require('../utils/mailer');
const { sendSMSAlert }   = require('../utils/smsHelper');

const ML_URL = () => process.env.ML_SERVICE_URL || 'http://localhost:8000';

// ─── Shared helper: call ML service + save log + send alerts ─────────────────
async function runPrediction(payload, userId) {
  const hasSensors  = payload.ph_level || payload.turbidity_ntu || payload.tds_ppm;
  const isSimulated = payload.is_simulated || false;
  const data_source = isSimulated ? 'simulated' : hasSensors ? 'with_sensors' : 'asha_only';

  let mlResult;
  try {
    const response = await axios.post(`${ML_URL()}/predict`, payload, { timeout: 15000 });
    mlResult = response.data;
  } catch (mlErr) {
    throw new Error('ML service unavailable. Please try again.');
  }

  const { outbreak_risk, confidence, flags, model_version } = mlResult;

  // Save prediction log (used for retraining later)
  const log = await PredictionLog.create({
    input_features:    payload,
    predicted_risk:    outbreak_risk,
    confidence,
    flags:             flags || [],
    data_source,
    model_version:     model_version || '1.0-xgboost',
    village_code:      payload.village_code,
    collection_period: payload.collection_period || 'weekly',
    period_start:      payload.period_start,
    period_end:        payload.period_end,
  });

  // Auto-alert if high risk
  if (outbreak_risk === 1 && confidence >= 0.65) {
    const alertTitle   = `⚠️ Outbreak Risk Detected — ${payload.village_code || 'Unknown Village'}`;
    const alertMessage = `ML model predicts outbreak risk with ${(confidence * 100).toFixed(1)}% confidence. Flags: ${flags?.join(', ') || 'none'}. Please verify and take action.`;
    try {
      await Alert.create({
        title:           alertTitle,
        message:         alertMessage,
        severity:        confidence >= 0.85 ? 'critical' : 'high',
        target_role:     'ALL',
        target_location: payload.village_code,
        source:          'ml_auto',
        sentBy:          userId,
      });
      await sendEmailAlert({ title: alertTitle, message: alertMessage, confidence, location: payload.village_code });
      await sendSMSAlert({ confidence, location: payload.village_code });
    } catch (notifyErr) {
      console.error('Notification error (non-blocking):', notifyErr.message);
    }
  }

  return { mlResult, log, data_source };
}

// ─── Append a row to the toy_dataset.csv for future retraining ───────────────
function appendToDataset(payload, outbreak_risk) {
  try {
    const CSV_PATH = path.join(__dirname, '../../ml-service/data/toy_dataset.csv');
    if (!fs.existsSync(CSV_PATH)) return; // skip if ML service not co-located

    const waterSourceMap = {
      tap: [1,0,0,0,0], well: [0,1,0,0,0],
      river: [0,0,1,0,0], borehole: [0,0,0,1,0], other: [0,0,0,0,1],
    };
    const wsType = payload.water_source_type || 'well';
    const row = [
      payload.rainfall_mm       ?? '',
      payload.temperature_c     ?? '',
      payload.flood_event       ?? '',
      payload.cases_reported    ?? '',
      payload.diarrhea_count    ?? '',
      payload.typhoid_count     ?? '',
      payload.cholera_count     ?? '',
      payload.sanitation_score  ?? '',
      payload.population_density ?? '',
      payload.ph_level          ?? '',
      payload.turbidity_ntu     ?? '',
      payload.tds_ppm           ?? '',
      wsType,
      outbreak_risk,
    ].join(',');

    fs.appendFileSync(CSV_PATH, '\n' + row, 'utf8');
    console.log(`✅ Appended to dataset: village=${payload.village_code} risk=${outbreak_risk}`);
  } catch (err) {
    console.error('Dataset append error (non-blocking):', err.message);
  }
}

// ─── POST /api/ml/predict — ADMIN triggers ML prediction ────────────────────
const predict = async (req, res) => {
  try {
    const { mlResult, log, data_source } = await runPrediction(req.body, req.user.id);
    res.json({ ...mlResult, log_id: log._id, data_source });
  } catch (err) {
    console.error('Predict error:', err);
    res.status(err.message.includes('ML service') ? 502 : 500).json({ msg: err.message });
  }
};

// ─── POST /api/ml/predict-asha — ASHA auto-trigger on field report submit ────
// This endpoint is called automatically after ASHA submits a field report.
// It also appends real incoming data to the toy_dataset.csv for future retraining.
const predictAsha = async (req, res) => {
  try {
    const { mlResult, log, data_source } = await runPrediction(req.body, req.user.id);

    // Append confirmed real data to toy dataset (label = ML-predicted risk for now;
    // admin can later confirm/deny via /logs/:id/confirm which overrides this)
    appendToDataset(req.body, mlResult.outbreak_risk);

    res.json({ ...mlResult, log_id: log._id, data_source });
  } catch (err) {
    console.error('PredictAsha error:', err);
    res.status(err.message.includes('ML service') ? 502 : 500).json({ msg: err.message });
  }
};

// ─── GET /api/ml/outbreak-status — USER checks outbreak status for district ──
const outbreakStatus = async (req, res) => {
  try {
    const { district } = req.query;
    if (!district) return res.status(400).json({ msg: 'district query param required' });

    // Find the most recent prediction log for any village in this district
    // Village codes follow PB-<DIST_CODE>-<NUM> pattern
    const logs = await PredictionLog.find({
      village_code: new RegExp(district.replace(/\s/g, ''), 'i'),
    }).sort({ createdAt: -1 }).limit(5);

    // Also search by district name in village_code (partial match for punjab codes)
    const DISTRICT_MAP = {
      'amritsar': 'PB-ASR', 'barnala': 'PB-BNL', 'bathinda': 'PB-BTI',
      'faridkot': 'PB-FDK', 'fatehgarh sahib': 'PB-FGS', 'fazilka': 'PB-FZK',
      'ferozepur': 'PB-FZR', 'gurdaspur': 'PB-GDP', 'hoshiarpur': 'PB-HSP',
      'jalandhar': 'PB-JLD', 'kapurthala': 'PB-KPT', 'ludhiana': 'PB-LDH',
      'mansa': 'PB-MNS', 'moga': 'PB-MGA', 'mohali': 'PB-MOH',
      'muktsar': 'PB-MKT', 'nawanshahr': 'PB-NWS', 'pathankot': 'PB-PKT',
      'patiala': 'PB-PTL', 'rupnagar': 'PB-RPN', 'sangrur': 'PB-SGR',
      'sbs nagar': 'PB-SBS', 'tarn taran': 'PB-TTN',
    };
    const districtKey = district.toLowerCase();
    const distCode    = DISTRICT_MAP[districtKey] || null;

    let finalLogs = logs;
    if (finalLogs.length === 0 && distCode) {
      finalLogs = await PredictionLog.find({ village_code: new RegExp(distCode, 'i') })
        .sort({ createdAt: -1 }).limit(5);
    }

    if (finalLogs.length === 0) {
      return res.json({ outbreak_risk: null, no_data: true, district });
    }

    // Return highest risk prediction from recent logs
    const highRisk = finalLogs.find(l => l.predicted_risk === 1);
    const latest   = finalLogs[0];
    const result   = highRisk || latest;

    res.json({
      outbreak_risk:      result.predicted_risk,
      confidence:         result.confidence,
      flags:              result.flags,
      latest_report_date: result.createdAt,
      district,
      no_data: false,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// ─── GET /api/ml/logs ────────────────────────────────────────────────────────
const getLogs = async (req, res) => {
  try {
    const page   = parseInt(req.query.page)  || 1;
    const limit  = parseInt(req.query.limit) || 20;
    const skip   = (page - 1) * limit;
    const filter = {};

    if (req.query.risk !== undefined)      filter.predicted_risk     = parseInt(req.query.risk);
    if (req.query.confirmed !== undefined) filter.confirmed_outbreak = req.query.confirmed === 'true';
    if (req.query.village)                 filter.village_code       = req.query.village.toUpperCase();

    const logs  = await PredictionLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);
    const total = await PredictionLog.countDocuments(filter);

    res.json({ logs, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// ─── PUT /api/ml/logs/:id/confirm ────────────────────────────────────────────
const confirmLog = async (req, res) => {
  try {
    const { confirmed } = req.body;
    const log = await PredictionLog.findByIdAndUpdate(
      req.params.id,
      { confirmed_outbreak: confirmed, confirmed_by: req.user.id, confirmed_at: new Date() },
      { new: true }
    );
    if (!log) return res.status(404).json({ msg: 'Log not found.' });

    // When admin confirms/denies, update the dataset row label for better retraining
    // (Append a corrected row with the admin's confirmed label)
    if (confirmed !== null && confirmed !== undefined && log.input_features) {
      appendToDataset(log.input_features, confirmed ? 1 : 0);
    }

    res.json({ msg: 'Log updated.', log });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// ─── GET /api/ml/export-training-data ────────────────────────────────────────
const exportTrainingData = async (req, res) => {
  try {
    const confirmedLogs = await PredictionLog.find({
      confirmed_outbreak: { $ne: null },
    }).select('input_features imputed_features confirmed_outbreak');

    const rows = confirmedLogs.map((log) => ({
      ...(log.imputed_features || log.input_features),
      outbreak_risk: log.confirmed_outbreak ? 1 : 0,
    }));

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=training_export.json');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// ─── GET /api/ml/stats ───────────────────────────────────────────────────────
const mlStats = async (req, res) => {
  try {
    const total      = await PredictionLog.countDocuments();
    const highRisk   = await PredictionLog.countDocuments({ predicted_risk: 1 });
    const confirmed  = await PredictionLog.countDocuments({ confirmed_outbreak: true });
    const unreviewed = await PredictionLog.countDocuments({ predicted_risk: 1, confirmed_outbreak: null });

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const trend = await PredictionLog.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        risk_count: { $sum: '$predicted_risk' },
        total: { $sum: 1 },
      }},
      { $sort: { _id: 1 } },
    ]);

    res.json({ total, highRisk, confirmed, unreviewed, trend });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

module.exports = { predict, predictAsha, getLogs, confirmLog, exportTrainingData, mlStats, outbreakStatus };
