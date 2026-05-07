// routes/sensorRoutes.js
const express = require('express');
const { submitReading, latestReadings, deviceHistory } = require('../controllers/sensorController');
const { protect }   = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const router = express.Router();

router.post('/reading',          submitReading);                           // API-key protected inside controller
router.get('/latest',            protect, authorize('ADMIN'), latestReadings);
router.get('/history/:deviceId', protect, authorize('ADMIN'), deviceHistory);

module.exports = router;
