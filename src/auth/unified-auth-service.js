import { JWTManager } from './jwt-manager.js';
import { logger } from '../utils/logger.js';
import bcrypt from 'bcrypt';

/**
 * Unified Authentication Service
 * Centralized auth layer for users and admins with role-based access control
 */

const USERS_DB = new Map();
const SESSIONS_DB = new Map();
const AUDIT_LOGS_DB = [];

// Define role-permission matrix
const ROLE_PERMISSIONS = {
  user: {
    id: 'user',
    name: 'Regular User',
    permissions: [
      'view_dashboard',
      'view_own_claims',
      'view_own_profile',
      'submit_claim',
      'update_own_profile',
    ],
    canAccess: ['dashboard', 'claims', 'profile'],
    description: 'Regular user with limited access',
  },
  admin: {
    id: 'admin',
    name: 'System Administrator',
    permissions: [
      'view_dashboard',
      'manage_k8s',
      'manage_jmeter',
      'view_langchain',
      'view_langgraph',
      'manage_users',
      'view_logs',
      'system_config',
      'view_audit_logs',
      'manage_sessions',
      'view_all_claims',
      'manage_system',
    ],
    canAccess: [
      'dashboard',
      'k8s',
      'jmeter',
      'langchain',
      'langgraph',
      'users',
      'audit',
      'system',
      'claims',
    ],
    description: 'Full system access - can manage all resources',
    isAdmin: true,
  },
};

// Initialize demo users
const initializeUsers = () => {
  const users = [
    {
      id: 'admin-001',
      username: 'admin',
      email: 'admin@example.com',
      password: '$2b$10$/zrys.9SvSkQgmYmMTCZO.bQCkPNzGrMzUf7MdYzv2CJgoECAZY9a', // bcrypt: admin123
      role: 'admin',
      status: 'active',
      createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
      lastLogin: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'user-001',
      username: 'user',
      email: 'user@example.com',
      password: '$2b$10$253ZPjiSfhR/0kgzjC7zoOvR4uzXwgIdoCbmrUbpCnGXp1anOi/zC', // bcrypt: user123
      role: 'user',
      status: 'active',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      lastLogin: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    },
  ];

  users.forEach(user => {
    USERS_DB.set(user.username, user);
  });

  logger.info('Unified auth service initialized', { count: users.length });
};

initializeUsers();

export class UnifiedAuthService {
  /**
   * Get role definition with permissions
   */
  static getRoleDefinition(role) {
    return ROLE_PERMISSIONS[role] || null;
  }

  /**
   * Check if user has permission
   */
  static hasPermission(user, permission) {
    const roleDefinition = ROLE_PERMISSIONS[user.role];
    if (!roleDefinition) return false;
    return roleDefinition.permissions.includes(permission);
  }

  /**
   * Check if user can access resource
   */
  static canAccessResource(user, resource) {
    const roleDefinition = ROLE_PERMISSIONS[user.role];
    if (!roleDefinition) return false;
    return roleDefinition.canAccess.includes(resource);
  }

  /**
   * Check if user is admin
   */
  static isAdmin(user) {
    const roleDefinition = ROLE_PERMISSIONS[user.role];
    return roleDefinition && roleDefinition.isAdmin === true;
  }

  /**
   * Get user by username
   */
  static getUser(username) {
    return USERS_DB.get(username) || null;
  }

  /**
   * Get user by ID
   */
  static getUserById(userId) {
    for (const user of USERS_DB.values()) {
      if (user.id === userId) {
        return user;
      }
    }
    return null;
  }

  /**
   * Create audit log entry
   */
  static createAuditLog(action, resource, userId, details = {}, status = 'success') {
    const auditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      action,
      resource,
      userId,
      username: this.getUserById(userId)?.username || 'unknown',
      details,
      status,
      ipAddress: details.ipAddress || 'unknown',
    };

    AUDIT_LOGS_DB.push(auditLog);

    // Keep only last 1000 logs in memory
    if (AUDIT_LOGS_DB.length > 1000) {
      AUDIT_LOGS_DB.shift();
    }

    logger.info('Audit log created', {
      action,
      resource,
      userId,
      status,
    });

    return auditLog;
  }

  /**
   * Get audit logs with filtering
   */
  static getAuditLogs(filters = {}) {
    let logs = [...AUDIT_LOGS_DB];

    if (filters.userId) {
      logs = logs.filter(log => log.userId === filters.userId);
    }

    if (filters.action) {
      logs = logs.filter(log => log.action === filters.action);
    }

    if (filters.resource) {
      logs = logs.filter(log => log.resource === filters.resource);
    }

    if (filters.status) {
      logs = logs.filter(log => log.status === filters.status);
    }

    // Sort by timestamp descending (newest first)
    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Pagination
    const skip = filters.skip || 0;
    const limit = filters.limit || 50;

    return {
      logs: logs.slice(skip, skip + limit),
      total: logs.length,
      pagination: { skip, limit },
    };
  }

  /**
   * Register new user
   */
  static async register(username, email, password, confirmPassword) {
    // Validation
    if (!username || !email || !password) {
      return {
        success: false,
        error: 'Missing required fields: username, email, password',
      };
    }

    if (username.length < 3) {
      return {
        success: false,
        error: 'Username must be at least 3 characters',
      };
    }

    if (password.length < 6) {
      return {
        success: false,
        error: 'Password must be at least 6 characters',
      };
    }

    if (password !== confirmPassword) {
      return {
        success: false,
        error: 'Passwords do not match',
      };
    }

    if (USERS_DB.has(username)) {
      return {
        success: false,
        error: 'Username already exists',
      };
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
      status: 'active',
      createdAt: new Date().toISOString(),
      lastLogin: null,
    };

    USERS_DB.set(username, newUser);

    this.createAuditLog('user_registered', 'users', newUser.id, {
      username,
      email,
    });

    logger.info('New user registered', { username, role: 'user' });

    return {
      success: true,
      message: 'User registered successfully',
      userId: newUser.id,
      user: this._formatUserResponse(newUser),
    };
  }

  /**
   * Login user
   */
  static async login(username, password, ipAddress = 'unknown') {
    // Validation
    if (!username || !password) {
      return {
        success: false,
        error: 'Username and password required',
      };
    }

    const user = USERS_DB.get(username);
    if (!user) {
      this.createAuditLog('login_attempt', 'auth', 'unknown', {
        username,
        ipAddress,
      }, 'failed');

      return {
        success: false,
        error: 'Invalid credentials',
      };
    }

    // Check user status
    if (user.status !== 'active') {
      this.createAuditLog('login_attempt', 'auth', user.id, {
        username,
        ipAddress,
        reason: 'user_inactive',
      }, 'failed');

      return {
        success: false,
        error: 'User account is inactive',
      };
    }

    // Verify password
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      this.createAuditLog('login_attempt', 'auth', user.id, {
        username,
        ipAddress,
      }, 'failed');

      return {
        success: false,
        error: 'Invalid credentials',
      };
    }

    // Generate token
    const token = JWTManager.generateToken({
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
    });

    // Update last login
    user.lastLogin = new Date().toISOString();

    // Store session
    SESSIONS_DB.set(token, {
      userId: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      loginTime: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      ipAddress,
    });

    this.createAuditLog('login', 'auth', user.id, {
      username,
      ipAddress,
    });

    logger.info('User logged in', {
      username,
      role: user.role,
      ipAddress,
    });

    return {
      success: true,
      token,
      user: this._formatUserResponse(user),
      role: ROLE_PERMISSIONS[user.role],
    };
  }

  /**
   * Logout user
   */
  static logout(userId, token, ipAddress = 'unknown') {
    try {
      if (token) {
        SESSIONS_DB.delete(token);
      }

      this.createAuditLog('logout', 'auth', userId, {
        ipAddress,
      });

      logger.info('User logged out', { userId, ipAddress });

      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      logger.error('Logout error', { error: error.message });
      return {
        success: false,
        error: 'Logout failed',
      };
    }
  }

  /**
   * Verify and get session
   */
  static getSession(token) {
    return SESSIONS_DB.get(token) || null;
  }

  /**
   * Get all sessions
   */
  static getAllSessions() {
    return Array.from(SESSIONS_DB.values());
  }

  /**
   * Terminate session
   */
  static terminateSession(token, adminId) {
    const session = SESSIONS_DB.get(token);
    if (!session) {
      return {
        success: false,
        error: 'Session not found',
      };
    }

    SESSIONS_DB.delete(token);

    this.createAuditLog('session_terminated', 'auth', adminId, {
      terminatedUserId: session.userId,
      terminatedUsername: session.username,
    });

    logger.info('Session terminated by admin', {
      admin: this.getUserById(adminId)?.username,
      user: session.username,
    });

    return {
      success: true,
      message: 'Session terminated',
    };
  }

  /**
   * Get user stats for admin
   */
  static getUserStats() {
    const users = Array.from(USERS_DB.values());
    const sessions = this.getAllSessions();

    return {
      totalUsers: users.length,
      activeUsers: users.filter(u => u.status === 'active').length,
      adminUsers: users.filter(u => u.role === 'admin').length,
      regularUsers: users.filter(u => u.role === 'user').length,
      activeSessions: sessions.length,
      users: users.map(u => ({
        id: u.id,
        username: u.username,
        email: u.email,
        role: u.role,
        status: u.status,
        createdAt: u.createdAt,
        lastLogin: u.lastLogin,
      })),
    };
  }

  /**
   * Format user response (exclude password)
   */
  static _formatUserResponse(user) {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
      lastLogin: user.lastLogin,
      permissions: ROLE_PERMISSIONS[user.role]?.permissions || [],
    };
  }
}

export default UnifiedAuthService;
