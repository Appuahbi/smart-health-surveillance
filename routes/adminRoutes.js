// routes/adminRoutes.js
const express = require('express');
const { getAllUsers, updateUserRole, deactivateUser, dashboardStats } = require('../controllers/adminController');
const { protect }   = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const router = express.Router();

// All admin routes require ADMIN role
router.use(protect, authorize('ADMIN'));

router.get('/users',                 getAllUsers);
router.put('/users/:id/role',        updateUserRole);
router.put('/users/:id/deactivate',  deactivateUser);
router.get('/dashboard-stats',       dashboardStats);

module.exports = router;
