import express from 'express';
import { AuthController } from '../auth/auth-controller.js';
import { authenticateToken } from '../auth/auth-middleware.js';

const router = express.Router();

/**
 * Public authentication routes
 */

// Register new user
router.post('/register', (req, res) => AuthController.register(req, res));

// Login
router.post('/login', (req, res) => AuthController.login(req, res));

/**
 * Protected routes
 */

// Logout
router.post('/logout', authenticateToken, (req, res) =>
  AuthController.logout(req, res)
);

// Get current user
router.get('/me', authenticateToken, (req, res) =>
  AuthController.getCurrentUser(req, res)
);

// Refresh token
router.post('/refresh', authenticateToken, (req, res) =>
  AuthController.refreshToken(req, res)
);

// Get all sessions (admin only)
router.get('/sessions', authenticateToken, (req, res) =>
  AuthController.getSessions(req, res)
);

// Terminate session (admin only)
router.post('/sessions/terminate', authenticateToken, (req, res) =>
  AuthController.terminateSession(req, res)
);

export default router;
