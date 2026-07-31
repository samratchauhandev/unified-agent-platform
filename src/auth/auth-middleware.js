import { JWTManager } from './jwt-manager.js';
import { logger } from '../utils/logger.js';

/**
 * Middleware to verify JWT token
 */
export const authenticateToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = JWTManager.extractToken(authHeader);

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided',
      });
    }

    const decoded = JWTManager.verifyToken(token);
    if (!decoded) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
      });
    }

    req.user = decoded;
    req.token = token;
    next();
  } catch (error) {
    logger.error('Token authentication error', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Authentication failed',
    });
  }
};

/**
 * Middleware to check user role
 */
export const authorize = (allowedRoles = []) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
      }

      if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
        logger.warn('Unauthorized access attempt', {
          user: req.user.username,
          role: req.user.role,
          required: allowedRoles,
        });

        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions',
        });
      }

      next();
    } catch (error) {
      logger.error('Authorization error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Authorization failed',
      });
    }
  };
};

/**
 * Middleware to check permissions
 */
export const requirePermission = (permission) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
      }

      // For now, admins have all permissions
      if (req.user.role === 'admin') {
        return next();
      }

      // In production, check against user permissions
      const userPermissions = req.user.permissions || [];
      if (!userPermissions.includes(permission)) {
        logger.warn('Permission denied', {
          user: req.user.username,
          required: permission,
        });

        return res.status(403).json({
          success: false,
          error: `Permission denied: ${permission}`,
        });
      }

      next();
    } catch (error) {
      logger.error('Permission check error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Permission check failed',
      });
    }
  };
};

/**
 * Middleware for admin-only routes
 */
export const adminOnly = (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Not authenticated',
      });
    }

    if (req.user.role !== 'admin') {
      logger.warn('Admin-only access denied', {
        user: req.user.username,
        role: req.user.role,
      });

      return res.status(403).json({
        success: false,
        error: 'Admin access required',
      });
    }

    next();
  } catch (error) {
    logger.error('Admin check error', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Admin check failed',
    });
  }
};

export default {
  authenticateToken,
  authorize,
  requirePermission,
  adminOnly,
};
