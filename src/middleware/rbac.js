/**
 * Role-based access control middleware.
 * Usage: rbac('admin') or rbac('admin', 'user')
 */
function rbac(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient permissions.' });
    }

    return next();
  };
}

module.exports = rbac;
