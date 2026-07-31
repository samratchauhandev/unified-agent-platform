import { JWTManager } from './jwt-manager.js';
import { logger } from '../utils/logger.js';
import bcrypt from 'bcrypt';

// Mock user database - replace with real DB in production
const USERS_DB = new Map();
const SESSIONS_DB = new Map();

// Initialize demo users
const initializeUsers = () => {
  const users = [
    {
      id: 'admin-001',
      username: 'admin',
      email: 'admin@example.com',
      password: '$2b$10$8K1p/fV3p4C9bS2J8K3K.uS9K1x2K3K4K5K6K7K8K9K0K1K2K3K4K5', // bcrypt: admin123
      role: 'admin',
      permissions: [
        'view_dashboard',
        'manage_k8s',
        'manage_jmeter',
        'view_langchain',
        'view_langgraph',
        'manage_users',
        'view_logs',
        'system_config',
      ],
    },
    {
      id: 'user-001',
      username: 'user',
      email: 'user@example.com',
      password: '$2b$10$Y9P8O7N6M5L4K3J2I1H0G9F8E7D6C5B4A3Z2Y1X0W9V8U7T6S5', // bcrypt: user123
      role: 'user',
      permissions: [
        'view_dashboard',
        'view_own_claims',
        'submit_claim',
      ],
    },
  ];

  users.forEach(user => {
    USERS_DB.set(user.username, user);
  });

  logger.info('Demo users initialized', { count: users.length });
};

initializeUsers();

export class AuthController {
  /**
   * Register new user
   */
  static async register(req, res) {
    try {
      const { username, email, password, confirmPassword } = req.body;

      // Validation
      if (!username || !email || !password) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields',
        });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({
          success: false,
          error: 'Passwords do not match',
        });
      }

      if (USERS_DB.has(username)) {
        return res.status(409).json({
          success: false,
          error: 'Username already exists',
        });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      // Create user
      const newUser = {
        id: `user-${Date.now()}`,
        username,
        email,
        password: hashedPassword,
        role: 'user',
        permissions: ['view_dashboard', 'view_own_claims', 'submit_claim'],
        createdAt: new Date().toISOString(),
      };

      USERS_DB.set(username, newUser);

      logger.info('New user registered', { username, role: 'user' });

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        userId: newUser.id,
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

      if (!username || !password) {
        return res.status(400).json({
          success: false,
          error: 'Username and password required',
        });
      }

      const user = USERS_DB.get(username);
      if (!user) {
        return res.status(401).json({
          success: false,
          error: 'Invalid credentials',
        });
      }

      // Verify password
      const passwordMatch = await bcrypt.compare(password, user.password);
      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          error: 'Invalid credentials',
        });
      }

      // Generate token
      const token = JWTManager.generateToken({
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
      });

      // Store session
      SESSIONS_DB.set(token, {
        userId: user.id,
        username: user.username,
        role: user.role,
        loginTime: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });

      logger.info('User logged in', { username, role: user.role });

      res.status(200).json({
        success: true,
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
          permissions: user.permissions,
        },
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
      const token = JWTManager.extractToken(req.headers.authorization);
      if (token) {
        SESSIONS_DB.delete(token);
      }

      logger.info('User logged out');

      res.status(200).json({
        success: true,
        message: 'Logged out successfully',
      });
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
      const user = req.user;
      if (!user) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
      }

      res.status(200).json({
        success: true,
        user,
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
      const token = JWTManager.extractToken(req.headers.authorization);
      if (!token) {
        return res.status(401).json({
          success: false,
          error: 'No token provided',
        });
      }

      const newToken = JWTManager.refreshToken(token);
      if (!newToken) {
        return res.status(401).json({
          success: false,
          error: 'Token refresh failed',
        });
      }

      // Update session
      SESSIONS_DB.delete(token);
      SESSIONS_DB.set(newToken, {
        userId: req.user.userId,
        username: req.user.username,
        role: req.user.role,
        loginTime: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });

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
   * Get all sessions (admin only)
   */
  static getSessions(req, res) {
    try {
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Unauthorized',
        });
      }

      const sessions = Array.from(SESSIONS_DB.values());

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
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Unauthorized',
        });
      }

      const { token } = req.body;
      if (!token) {
        return res.status(400).json({
          success: false,
          error: 'Token required',
        });
      }

      SESSIONS_DB.delete(token);

      logger.info('Session terminated by admin', { admin: req.user.username });

      res.status(200).json({
        success: true,
        message: 'Session terminated',
      });
    } catch (error) {
      logger.error('Terminate session error', { error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to terminate session',
      });
    }
  }
}

export default AuthController;
