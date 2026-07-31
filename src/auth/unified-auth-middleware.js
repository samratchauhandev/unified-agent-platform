import { JWTManager } from './jwt-manager.js';
import UnifiedAuthService from './unified-auth-service.js';
import { logger } from '../utils/logger.js';

/**
 * Unified Authentication Middleware
 * Provides consistent auth and authorization across all endpoints
 */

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
        code: 'NO_TOKEN',
      });
    }

    const decoded = JWTManager.verifyToken(token);
    if (!decoded) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
        code: 'INVALID_TOKEN',
      });
    }

    // Verify session still exists
    const session = UnifiedAuthService.getSession(token);
    if (!session) {
      return res.status(401).json({
        success: false,
        error: 'Session not found or expired',
        code: 'SESSION_EXPIRED',
      });
    }

    // Check if session has expired
    if (new Date(session.expiresAt) < new Date()) {
      UnifiedAuthService.terminateSession(token, decoded.userId);
      return res.status(401).json({
        success: false,
        error: 'Session expired',
        code: 'SESSION_EXPIRED',
      });
    }

    // Attach user info and token to request
    req.user = decoded;
    req.token = token;
    req.session = session;

    next();
  } catch (error) {
    logger.error('Token authentication error', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Authentication failed',
      code: 'AUTH_ERROR',
    });
  }
};

/**
 * Middleware to check if user is authenticated (optional auth)
 */
export const optionalAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = JWTManager.extractToken(authHeader);

    if (token) {
      const decoded = JWTManager.verifyToken(token);
      if (decoded) {
        const session = UnifiedAuthService.getSession(token);
        if (session && new Date(session.expiresAt) > new Date()) {
          req.user = decoded;
          req.token = token;
          req.session = session;
        }
      }
    }

    next();
  } catch (error) {
    logger.error('Optional auth error', { error: error.message });
    next();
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
          code: 'NOT_AUTHENTICATED',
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
          code: 'INSUFFICIENT_PERMISSIONS',
          requiredRoles: allowedRoles,
        });
      }

      next();
    } catch (error) {
      logger.error('Authorization error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Authorization failed',
        code: 'AUTH_ERROR',
      });
    }
  };
};

/**
 * Middleware to check specific permission
 */
export const requirePermission = (permission) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
          code: 'NOT_AUTHENTICATED',
        });
      }

      if (!UnifiedAuthService.hasPermission(req.user, permission)) {
        logger.warn('Permission denied', {
          user: req.user.username,
          required: permission,
        });

        return res.status(403).json({
          success: false,
          error: `Permission denied: ${permission}`,
          code: 'PERMISSION_DENIED',
          requiredPermission: permission,
        });
      }

      next();
    } catch (error) {
      logger.error('Permission check error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Permission check failed',
        code: 'AUTH_ERROR',
      });
    }
  };
};

/**
 * Middleware for multiple permissions (requires ALL)
 */
export const requirePermissions = (permissions = []) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
          code: 'NOT_AUTHENTICATED',
        });
      }

      const missingPermissions = permissions.filter(
        p => !UnifiedAuthService.hasPermission(req.user, p)
      );

      if (missingPermissions.length > 0) {
        logger.warn('Multiple permissions denied', {
          user: req.user.username,
          missing: missingPermissions,
        });

        return res.status(403).json({
          success: false,
          error: 'Missing required permissions',
          code: 'PERMISSION_DENIED',
          missingPermissions,
        });
      }

      next();
    } catch (error) {
      logger.error('Permission check error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Permission check failed',
        code: 'AUTH_ERROR',
      });
    }
  };
};

/**
 * Middleware to check resource access
 */
export const requireResourceAccess = (resource) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
          code: 'NOT_AUTHENTICATED',
        });
      }

      if (!UnifiedAuthService.canAccessResource(req.user, resource)) {
        logger.warn('Resource access denied', {
          user: req.user.username,
          resource,
        });

        return res.status(403).json({
          success: false,
          error: `Cannot access resource: ${resource}`,
          code: 'RESOURCE_ACCESS_DENIED',
          resource,
        });
      }

      next();
    } catch (error) {
      logger.error('Resource access check error', {
        error: error.message,
      });
      res.status(500).json({
        success: false,
        error: 'Resource access check failed',
        code: 'AUTH_ERROR',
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
        code: 'NOT_AUTHENTICATED',
      });
    }

    if (!UnifiedAuthService.isAdmin(req.user)) {
      logger.warn('Admin-only access denied', {
        user: req.user.username,
        role: req.user.role,
      });

      return res.status(403).json({
        success: false,
        error: 'Admin access required',
        code: 'ADMIN_REQUIRED',
      });
    }

    next();
  } catch (error) {
    logger.error('Admin check error', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Admin check failed',
      code: 'AUTH_ERROR',
    });
  }
};

/**
 * Middleware to ensure user owns resource (for self-service endpoints)
 */
export const ownsResource = (resourceIdParam = 'userId') => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
          code: 'NOT_AUTHENTICATED',
        });
      }

      const resourceId = req.params[resourceIdParam] || req.body[resourceIdParam];
      const isAdmin = UnifiedAuthService.isAdmin(req.user);

      if (!isAdmin && resourceId !== req.user.userId) {
        logger.warn('Resource ownership check failed', {
          user: req.user.userId,
          attemptedResource: resourceId,
        });

        return res.status(403).json({
          success: false,
          error: 'You can only access your own resources',
          code: 'RESOURCE_OWNER_REQUIRED',
        });
      }

      next();
    } catch (error) {
      logger.error('Resource ownership check error', {
        error: error.message,
      });
      res.status(500).json({
        success: false,
        error: 'Resource ownership check failed',
        code: 'AUTH_ERROR',
      });
    }
  };
};

/**
 * Middleware to audit operations
 */
export const auditOperation = (action, resource) => {
  return (req, res, next) => {
    const originalSend = res.send;

    res.send = function(data) {
      const statusCode = res.statusCode;
      const isSuccess = statusCode >= 200 && statusCode < 300;

      if (req.user) {
        UnifiedAuthService.createAuditLog(
          action,
          resource,
          req.user.userId,
          {
            method: req.method,
            path: req.path,
            statusCode,
            ipAddress: req.ip || 'unknown',
          },
          isSuccess ? 'success' : 'failed'
        );
      }

      res.send = originalSend;
      return originalSend.call(this, data);
    };

    next();
  };
};

/**
 * Middleware to rate limit by user
 */
export const rateLimitByUser = (maxRequests = 100, windowMs = 60000) => {
  const userRequests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next();
    }

    const userId = req.user.userId;
    const now = Date.now();
    const userKey = `${userId}-${Math.floor(now / windowMs)}`;

    if (!userRequests.has(userKey)) {
      userRequests.set(userKey, 0);
    }

    const count = userRequests.get(userKey) + 1;
    userRequests.set(userKey, count);

    if (count > maxRequests) {
      logger.warn('Rate limit exceeded', { userId, limit: maxRequests });
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please try again later.',
        code: 'RATE_LIMIT_EXCEEDED',
      });
    }

    // Cleanup old entries
    if (userRequests.size > 10000) {
      const oldestTime = now - windowMs * 2;
      for (const [key] of userRequests) {
        const [, time] = key.split('-');
        if (parseInt(time) < Math.floor(oldestTime / windowMs)) {
          userRequests.delete(key);
        }
      }
    }

    next();
  };
};

export default {
  authenticateToken,
  optionalAuth,
  authorize,
  requirePermission,
  requirePermissions,
  requireResourceAccess,
  adminOnly,
  ownsResource,
  auditOperation,
  rateLimitByUser,
};
