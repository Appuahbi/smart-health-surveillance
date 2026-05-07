// routes/mlRoutes.js
const express = require('express');
const { predict, predictAsha, getLogs, confirmLog, exportTrainingData, mlStats, outbreakStatus } = require('../controllers/mlController');
const { protect }   = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const router = express.Router();

// ADMIN: manually trigger prediction (with full payload)
router.post('/predict',              protect, authorize('ADMIN'), predict);

// ASHA: auto-triggered on field report submission
router.post('/predict-asha',         protect, authorize('ASHA', 'ADMIN'), predictAsha);

// USER: check outbreak status for a district (read-only)
router.get('/outbreak-status',       protect, authorize('USER','ASHA','ADMIN'), outbreakStatus);

router.get('/logs',                  protect, authorize('ADMIN'), getLogs);
router.put('/logs/:id/confirm',      protect, authorize('ADMIN'), confirmLog);
router.get('/export-training-data',  protect, authorize('ADMIN'), exportTrainingData);
router.get('/stats',                 protect, authorize('ADMIN'), mlStats);

module.exports = router;
