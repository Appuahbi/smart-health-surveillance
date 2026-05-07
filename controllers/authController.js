// controllers/authController.js
// Business logic for authentication.
// Controllers contain the actual logic; routes just wire URLs to controllers.

const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');

// ─── Helper: generate a JWT token ───────────────────────────────────────────
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },       // payload — what's stored inside the token
    process.env.JWT_SECRET,                   // secret key — keep this safe!
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// ─── POST /api/auth/register ─────────────────────────────────────────────────
const register = async (req, res) => {
  // express-validator runs validation on the request before this function.
  // validationResult() collects all errors.
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, email, password, role, phone, location } = req.body;

  try {
    // Check if email already exists
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ msg: 'Email already registered.' });
    }

    // Hash the password before storing
    const passwordHash = await User.hashPassword(password);

    // Create the user document in MongoDB
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: role || 'USER',   // default to USER if not specified
      phone,
      location,
    });

    // Generate JWT immediately so the user is logged in after registration
    const token = generateToken(user);

    res.status(201).json({
      msg: 'Registration successful!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        location: user.location,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ msg: 'Server error during registration.' });
  }
};

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { email, password } = req.body;

  try {
    // .select('+passwordHash') overrides the "select: false" in the schema
    // so we can check the password here
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      // Generic message — don't reveal whether email exists (security best practice)
      return res.status(401).json({ msg: 'Invalid credentials.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ msg: 'Account deactivated. Contact admin.' });
    }

    const passwordMatches = await user.comparePassword(password);
    if (!passwordMatches) {
      return res.status(401).json({ msg: 'Invalid credentials.' });
    }

    // Update lastLogin timestamp
    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user);

    res.json({
      msg: 'Login successful!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        location: user.location,
        phone: user.phone,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ msg: 'Server error during login.' });
  }
};

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
const getMe = async (req, res) => {
  try {
    // req.user.id comes from the JWT decoded in protect middleware
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ msg: 'User not found.' });
    }
    res.json({ user });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

// ─── PUT /api/auth/change-password ───────────────────────────────────────────
const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  try {
    const user = await User.findById(req.user.id).select('+passwordHash');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ msg: 'Current password is incorrect.' });
    }

    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();

    res.json({ msg: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ msg: 'Server error.' });
  }
};

module.exports = { register, login, getMe, changePassword };
