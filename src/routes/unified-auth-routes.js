import express from 'express';
import UnifiedAuthController from '../auth/unified-auth-controller.js';
import {
  authenticateToken,
  authorize,
  adminOnly,
  requirePermission,
  auditOperation,
  rateLimitByUser,
} from '../auth/unified-auth-middleware.js';

const router = express.Router();

/**
 * Public authentication endpoints
 */

// Register new user
router.post('/register', auditOperation('register', 'users'), (req, res) =>
  UnifiedAuthController.register(req, res)
);

// Login
router.post('/login', auditOperation('login', 'auth'), (req, res) =>
  UnifiedAuthController.login(req, res)
);

/**
 * Protected routes (authenticated users)
 */

// Logout
router.post(
  '/logout',
  authenticateToken,
  rateLimitByUser(50),
  auditOperation('logout', 'auth'),
  (req, res) => UnifiedAuthController.logout(req, res)
);

// Get current user
router.get('/me', authenticateToken, rateLimitByUser(100), (req, res) =>
  UnifiedAuthController.getCurrentUser(req, res)
);

// Refresh token
router.post(
  '/refresh',
  authenticateToken,
  rateLimitByUser(50),
  auditOperation('refresh_token', 'auth'),
  (req, res) => UnifiedAuthController.refreshToken(req, res)
);

// Get current user's role and permissions
router.get(
  '/me/role',
  authenticateToken,
  rateLimitByUser(100),
  (req, res) => UnifiedAuthController.getUserRoleInfo(req, res)
);

// Check if user has specific permission
router.get(
  '/me/check-permission',
  authenticateToken,
  rateLimitByUser(200),
  (req, res) => UnifiedAuthController.checkPermission(req, res)
);

/**
 * Admin-only endpoints
 */

// Get all sessions
router.get(
  '/admin/sessions',
  authenticateToken,
  adminOnly,
  rateLimitByUser(50),
  (req, res) => UnifiedAuthController.getSessions(req, res)
);

// Terminate session
router.post(
  '/admin/sessions/terminate',
  authenticateToken,
  adminOnly,
  rateLimitByUser(50),
  auditOperation('terminate_session', 'auth'),
  (req, res) => UnifiedAuthController.terminateSession(req, res)
);

// Get audit logs
router.get(
  '/admin/audit-logs',
  authenticateToken,
  adminOnly,
  rateLimitByUser(50),
  (req, res) => UnifiedAuthController.getAuditLogs(req, res)
);

// Get user statistics
router.get(
  '/admin/users/stats',
  authenticateToken,
  adminOnly,
  rateLimitByUser(50),
  (req, res) => UnifiedAuthController.getUserStats(req, res)
);

export default router;
