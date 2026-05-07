// models/SensorData.js
// IoT sensor readings (ESP32). Currently simulated since no physical sensors deployed.
// is_simulated flag distinguishes real sensor data from test/fake data.

const mongoose = require('mongoose');

const sensorDataSchema = new mongoose.Schema(
  {
    device_id: {
      type: String,
      required: true,
      trim: true,
    },
    ph: {
      type: Number,
      min: 0,
      max: 14,
      // null is allowed — sensor may malfunction
    },
    turbidity: {
      type: Number,
      min: 0,
      max: 1000,   // NTU — values above 1000 are physically implausible
    },
    temperature: {
      type: Number,
      min: 0,
      max: 100,    // Celsius
    },
    tds: {
      type: Number,
      min: 0,
      max: 2000,   // Total Dissolved Solids in ppm
    },
    location: {
      type: String,
      trim: true,
    },
    // IMPORTANT: always set this to true when pushing test/synthetic data
    is_simulated: {
      type: Boolean,
      default: false,
    },
    // Which ASHA village does this sensor belong to? (for cross-checking)
    village_code: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

sensorDataSchema.index({ device_id: 1, createdAt: -1 });

module.exports = mongoose.model('SensorData', sensorDataSchema);
