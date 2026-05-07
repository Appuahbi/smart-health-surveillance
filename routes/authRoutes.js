// routes/authRoutes.js
// Maps HTTP method + URL to the correct controller function.
// express-validator rules run before the controller.

const express = require('express');
const { body } = require('express-validator');
const { register, login, getMe, changePassword } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Validation rules for registration
const registerValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('role')
    .optional()
    .isIn(['USER', 'ASHA'])
    .withMessage('Role must be USER or ASHA'),
];

const loginValidation = [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

// PUBLIC routes (no token needed)
router.post('/register', registerValidation, register);
router.post('/login',    loginValidation,    login);

// PROTECTED routes (token required — protect middleware runs first)
router.get('/me',             protect, getMe);
router.put('/change-password', protect, changePassword);

module.exports = router;
