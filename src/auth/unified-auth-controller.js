import { JWTManager } from './jwt-manager.js';
import UnifiedAuthService from './unified-auth-service.js';
import { logger } from '../utils/logger.js';

/**
 * Unified Authentication Controller
 * Handles all auth operations for users and admins
 */

export class UnifiedAuthController {
  /**
   * Register new user
   */
  static async register(req, res) {
    try {
      const { username, email, password, confirmPassword } = req.body;
      const ipAddress = req.ip || 'unknown';

      const result = await UnifiedAuthService.register(
        username,
        email,
        password,
        confirmPassword
      );

      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: result.error,
        });
      }

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        userId: result.userId,
        user: result.user,
      });
    } catch (error) {
      logger.error('Registration error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Registration failed',
      });
    }
  }

  /**
   * Login user
   */
  static async login(req, res) {
    try {
      const { username, password } = req.body;
      const ipAddress = req.ip || 'unknown';

      logger.info('Login attempt received', { username, ipAddress });

      const result = await UnifiedAuthService.login(
        username,
        password,
        ipAddress
      );

      logger.info('Login result', { username, success: result.success });

      if (!result.success) {
        return res.status(401).json({
          success: false,
          error: result.error,
        });
      }

      res.status(200).json({
        success: true,
        token: result.token,
        user: result.user,
        role: result.role,
      });
    } catch (error) {
      logger.error('Login error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Login failed',
      });
    }
  }

  /**
   * Logout user
   */
  static logout(req, res) {
    try {
      const result = UnifiedAuthService.logout(
        req.user.userId,
        req.token,
        req.ip || 'unknown'
      );

      res.status(200).json(result);
    } catch (error) {
      logger.error('Logout error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Logout failed',
      });
    }
  }

  /**
   * Get current user
   */
  static getCurrentUser(req, res) {
    try {
      const user = UnifiedAuthService.getUserById(req.user.userId);

      if (!user) {
        return res.status(404).json({
          success: false,
          error: 'User not found',
        });
      }

      res.status(200).json({
        success: true,
        user: UnifiedAuthService._formatUserResponse(user),
      });
    } catch (error) {
      logger.error('Get current user error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to get user',
      });
    }
  }

  /**
   * Refresh token
   */
  static refreshToken(req, res) {
    try {
      const newToken = JWTManager.refreshToken(req.token);

      if (!newToken) {
        return res.status(401).json({
          success: false,
          error: 'Token refresh failed',
        });
      }

      // Update session
      const oldSession = UnifiedAuthService.getSession(req.token);
      if (oldSession) {
        UnifiedAuthService.terminateSession(req.token, req.user.userId);

        const sixMonthsFromNow = new Date(Date.now() + 24 * 60 * 60 * 1000);

        // Create new session
        const newSession = {
          ...oldSession,
          loginTime: new Date().toISOString(),
          expiresAt: sixMonthsFromNow.toISOString(),
        };

        // Note: This is a simplified approach. In production,
        // you'd store the new session properly in your session store
      }

      logger.info('Token refreshed', { userId: req.user.userId });

      res.status(200).json({
        success: true,
        token: newToken,
      });
    } catch (error) {
      logger.error('Token refresh error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Token refresh failed',
      });
    }
  }

  /**
   * Get current user's roles and permissions
   */
  static getUserRoleInfo(req, res) {
    try {
      const roleDefinition = UnifiedAuthService.getRoleDefinition(
        req.user.role
      );

      if (!roleDefinition) {
        return res.status(404).json({
          success: false,
          error: 'Role not found',
        });
      }

      res.status(200).json({
        success: true,
        role: req.user.role,
        definition: roleDefinition,
      });
    } catch (error) {
      logger.error('Get role info error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to get role info',
      });
    }
  }

  /**
   * Check if current user has permission
   */
  static checkPermission(req, res) {
    try {
      const { permission } = req.query;

      if (!permission) {
        return res.status(400).json({
          success: false,
          error: 'Permission parameter required',
        });
      }

      const hasPermission = UnifiedAuthService.hasPermission(
        req.user,
        permission
      );

      res.status(200).json({
        success: true,
        permission,
        hasPermission,
      });
    } catch (error) {
      logger.error('Check permission error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Permission check failed',
      });
    }
  }

  /**
   * Get all sessions (admin only)
   */
  static getSessions(req, res) {
    try {
      const sessions = UnifiedAuthService.getAllSessions();

      res.status(200).json({
        success: true,
        sessions,
        total: sessions.length,
      });
    } catch (error) {
      logger.error('Get sessions error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to get sessions',
      });
    }
  }

  /**
   * Terminate session (admin only)
   */
  static terminateSession(req, res) {
    try {
      const { token } = req.body;

      if (!token) {
        return res.status(400).json({
          success: false,
          error: 'Token required',
        });
      }

      const result = UnifiedAuthService.terminateSession(
        token,
        req.user.userId
      );

      res.status(200).json(result);
    } catch (error) {
      logger.error('Terminate session error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to terminate session',
      });
    }
  }

  /**
   * Get audit logs (admin only)
   */
  static getAuditLogs(req, res) {
    try {
      const { limit = 50, skip = 0, action, resource, userId, status } =
        req.query;

      const filters = {
        limit: Math.min(parseInt(limit) || 50, 500),
        skip: parseInt(skip) || 0,
      };

      if (action) filters.action = action;
      if (resource) filters.resource = resource;
      if (userId) filters.userId = userId;
      if (status) filters.status = status;

      const result = UnifiedAuthService.getAuditLogs(filters);

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      logger.error('Get audit logs error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to get audit logs',
      });
    }
  }

  /**
   * Get user statistics (admin only)
   */
  static getUserStats(req, res) {
    try {
      const stats = UnifiedAuthService.getUserStats();

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      logger.error('Get user stats error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to get user stats',
      });
    }
  }
}

export default UnifiedAuthController;
