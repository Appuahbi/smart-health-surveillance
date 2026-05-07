// controllers/adminController.js
const User = require('../models/User');
const HealthReport = require('../models/HealthReport');
const AshaReport   = require('../models/AshaReport');
const PredictionLog = require('../models/PredictionLog');
const Alert = require('../models/Alert');

// GET /api/admin/users
const getAllUsers = async (req, res) => {
  try {
    const { role, page = 1, limit = 20 } = req.query;
    const query = {};
    if (role) query.role = role.toUpperCase();
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const users = await User.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    const total = await User.countDocuments(query);

    res.json({ users, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// PUT /api/admin/users/:id/role
const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    if (!['USER', 'ASHA', 'ADMIN'].includes(role)) {
      return res.status(400).json({ msg: 'Invalid role.' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    if (!user) return res.status(404).json({ msg: 'User not found.' });
    res.json({ msg: 'Role updated.', user });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// PUT /api/admin/users/:id/deactivate
const deactivateUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );
    res.json({ msg: 'User deactivated.', user });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// GET /api/admin/dashboard-stats — all KPIs for admin dashboard
const dashboardStats = async (req, res) => {
  try {
    const [totalUsers, ashaWorkers, totalReports, totalPredictions,
           activeAlerts, highRiskPredictions] = await Promise.all([
      User.countDocuments({ role: 'USER', isActive: true }),
      User.countDocuments({ role: 'ASHA', isActive: true }),
      HealthReport.countDocuments(),
      PredictionLog.countDocuments(),
      Alert.countDocuments({ severity: { $in: ['high', 'critical'] }, createdAt: { $gte: new Date(Date.now() - 7*86400000) } }),
      PredictionLog.countDocuments({ predicted_risk: 1, confirmed_outbreak: { $ne: false } }),
    ]);

    // Village-level outbreak summary
    const villageRiskMap = await PredictionLog.aggregate([
      { $match: { predicted_risk: 1 } },
      { $group: { _id: '$village_code', count: { $sum: 1 }, avgConfidence: { $avg: '$confidence' } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]);

    res.json({
      totalUsers, ashaWorkers, totalReports, totalPredictions,
      activeAlerts, highRiskPredictions, villageRiskMap,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

module.exports = { getAllUsers, updateUserRole, deactivateUser, dashboardStats };
