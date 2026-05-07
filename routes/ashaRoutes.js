// routes/ashaRoutes.js
const express = require('express');
const { submitReport, villageTrends, myReports, updateReport, deleteReport } = require('../controllers/ashaController');
const { protect }   = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const router = express.Router();

router.post('/submit',         protect, authorize('ASHA'), submitReport);
router.get('/village-trends',  protect, authorize('ASHA', 'ADMIN'), villageTrends);
router.get('/my-reports',      protect, authorize('ASHA'), myReports);
router.put('/report/:id',      protect, authorize('ASHA'), updateReport);
router.delete('/report/:id',   protect, authorize('ASHA'), deleteReport);

module.exports = router;
