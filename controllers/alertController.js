// controllers/alertController.js
const Alert = require('../models/Alert');
const { sendEmailAlert } = require('../utils/mailer');
const { sendSMSAlert }   = require('../utils/smsHelper');

// POST /api/alerts — ADMIN sends an alert
const sendAlert = async (req, res) => {
  try {
    const { title, message, severity, target_role, target_location } = req.body;
    if (!title || !message) return res.status(400).json({ msg: 'Title and message are required.' });

    const alert = await Alert.create({
      title, message, severity,
      target_role: target_role || 'ALL',
      target_location,
      source: 'manual',
      sentBy: req.user.id,
    });

    if (severity === 'high' || severity === 'critical') {
      try {
        await sendEmailAlert({ title, message, severity, location: target_location });
        alert.email_sent = true;
        await alert.save();
      } catch (emailErr) {
        console.error('Email failed (non-blocking):', emailErr.message);
      }
    }

    res.status(201).json({ msg: 'Alert sent.', alert });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

// GET /api/alerts — returns alerts relevant to the logged-in user's role
const getAlerts = async (req, res) => {
  try {
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip  = (page - 1) * limit;

    const query = {
      $or: [
        { target_role: req.user.role },
        { target_role: 'ALL' },
      ],
    };

    const alerts = await Alert.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('sentBy', 'name');

    const total = await Alert.countDocuments(query);

    res.json({ alerts, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// PUT /api/alerts/:id/read — mark alert as read
const markRead = async (req, res) => {
  try {
    await Alert.findByIdAndUpdate(req.params.id, {
      $addToSet: { read_by: req.user.id },
    });
    res.json({ msg: 'Marked as read.' });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// PUT /api/alerts/:id — ADMIN updates an alert
const updateAlert = async (req, res) => {
  try {
    const { title, message, severity, target_role, target_location } = req.body;
    const alert = await Alert.findById(req.params.id);
    if (!alert) return res.status(404).json({ msg: 'Alert not found.' });

    if (title)           alert.title           = title;
    if (message)         alert.message         = message;
    if (severity)        alert.severity        = severity;
    if (target_role)     alert.target_role     = target_role;
    if (target_location !== undefined) alert.target_location = target_location;

    await alert.save();
    res.json({ msg: 'Alert updated.', alert });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

// DELETE /api/alerts/:id — ADMIN deletes an alert
const deleteAlert = async (req, res) => {
  try {
    const alert = await Alert.findByIdAndDelete(req.params.id);
    if (!alert) return res.status(404).json({ msg: 'Alert not found.' });
    res.json({ msg: 'Alert deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

module.exports = { sendAlert, getAlerts, markRead, updateAlert, deleteAlert };
