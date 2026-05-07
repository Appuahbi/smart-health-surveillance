// routes/alertRoutes.js
const express = require('express');
const { sendAlert, getAlerts, markRead, updateAlert, deleteAlert } = require('../controllers/alertController');
const { protect }   = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const router = express.Router();

router.post('/',          protect, authorize('ADMIN'), sendAlert);
router.get('/',           protect, getAlerts);
router.put('/:id/read',   protect, markRead);
router.put('/:id',        protect, authorize('ADMIN'), updateAlert);
router.delete('/:id',     protect, authorize('ADMIN'), deleteAlert);

module.exports = router;
