// middleware/authMiddleware.js
// This middleware runs BEFORE a route controller.
// It checks if the request has a valid JWT token.
// If valid: attaches req.user = { id, role } and calls next()
// If invalid: returns 401 Unauthorized immediately

const jwt = require('jsonwebtoken');
const User = require('../models/User');

// protect — verifies JWT and loads user onto req
const protect = async (req, res, next) => {
  try {
    // Tokens are sent in the Authorization header as: "Bearer <token>"
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ msg: 'No token provided. Please login.' });
    }

    const token = authHeader.split(' ')[1];

    // jwt.verify() throws an error if token is expired or invalid
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Optionally check the user still exists (they might have been deactivated)
    const user = await User.findById(decoded.id).select('-passwordHash');
    if (!user || !user.isActive) {
      return res.status(401).json({ msg: 'User no longer active. Please contact admin.' });
    }

    req.user = decoded; // { id, role, iat, exp }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ msg: 'Session expired. Please login again.' });
    }
    return res.status(401).json({ msg: 'Invalid token. Please login again.' });
  }
};

module.exports = { protect };
