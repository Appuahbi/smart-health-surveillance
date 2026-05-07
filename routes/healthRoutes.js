// routes/healthRoutes.js
const express = require('express');
const { body } = require('express-validator');
const { submitReport, myHistory, communitySummary, diseaseNews, updateReport, deleteReport } = require('../controllers/healthController');
const { protect }   = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

const reportValidation = [
  body('symptoms').isArray({ min: 1 }).withMessage('At least one symptom required'),
  body('severity').isIn(['mild', 'moderate', 'severe']).withMessage('Invalid severity'),
  body('location').notEmpty().withMessage('Location required'),
  body('water_source').isIn(['tap', 'well', 'river', 'borehole', 'other']).withMessage('Invalid water source'),
];

router.post('/submit',           protect, authorize('USER', 'ASHA'), reportValidation, submitReport);
router.get('/my-history',        protect, myHistory);
router.get('/community-summary', protect, communitySummary);
router.get('/disease-news',      protect, diseaseNews);
router.put('/report/:id',        protect, authorize('USER', 'ASHA'), updateReport);
router.delete('/report/:id',     protect, authorize('USER', 'ASHA'), deleteReport);

module.exports = router;
