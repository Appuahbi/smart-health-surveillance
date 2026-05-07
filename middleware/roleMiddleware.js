// middleware/roleMiddleware.js
// This middleware runs AFTER protect middleware.
// It checks if the logged-in user has one of the allowed roles.
// Usage in routes: router.get('/admin-only', protect, authorize('ADMIN'), controller)

const authorize = (...roles) => {
  // Returns a middleware function (this is a "higher-order function" / "closure")
  return (req, res, next) => {
    if (!req.user) {
      // This shouldn't happen if protect runs first, but safety check
      return res.status(401).json({ msg: 'Not authenticated.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        msg: `Access denied. Required role: ${roles.join(' or ')}. Your role: ${req.user.role}`,
      });
    }

    next();
  };
};

module.exports = { authorize };
