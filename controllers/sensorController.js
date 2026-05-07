// controllers/sensorController.js
const SensorData = require('../models/SensorData');

// POST /api/sensor/reading — accepts ESP32 push OR simulated data
const submitReading = async (req, res) => {
  try {
    // Simple API-key check for IoT devices (not JWT — devices can't do OAuth)
    const apiKey = req.headers['x-api-key'];
    if (apiKey !== process.env.SENSOR_API_KEY && process.env.NODE_ENV !== 'development') {
      return res.status(401).json({ msg: 'Invalid API key.' });
    }

    const { device_id, ph, turbidity, temperature, tds, location, village_code, is_simulated } = req.body;

    // Validate sensor ranges before storing
    if (ph !== undefined && (ph < 0 || ph > 14)) {
      return res.status(400).json({ msg: 'pH must be between 0 and 14.' });
    }
    if (turbidity !== undefined && turbidity > 1000) {
      return res.status(400).json({ msg: 'Turbidity exceeds max (1000 NTU).' });
    }

    const reading = await SensorData.create({
      device_id, ph, turbidity, temperature, tds,
      location, village_code,
      is_simulated: is_simulated || false,
    });

    res.status(201).json({ msg: 'Reading stored.', reading });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error.' });
  }
};

// GET /api/sensor/latest — Admin sees latest readings per device
const latestReadings = async (req, res) => {
  try {
    // Get most recent reading per device_id
    const readings = await SensorData.aggregate([
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$device_id', latest: { $first: '$$ROOT' } } },
      { $replaceRoot: { newRoot: '$latest' } },
    ]);
    res.json({ readings });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// GET /api/sensor/history/:deviceId — trend data for charts
const deviceHistory = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const days = parseInt(req.query.days) || 7;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const readings = await SensorData.find({
      device_id: deviceId,
      createdAt: { $gte: since },
    }).sort({ createdAt: 1 });

    res.json({ readings });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

module.exports = { submitReading, latestReadings, deviceHistory };
