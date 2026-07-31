import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger.js';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const TOKEN_EXPIRY = process.env.TOKEN_EXPIRY || '24h';

export class JWTManager {
  /**
   * Generate JWT token for user
   */
  static generateToken(user) {
    try {
      const payload = {
        userId: user.id,
        email: user.email,
        role: user.role, // 'user' or 'admin'
        username: user.username,
      };

      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
      logger.info('Token generated', { userId: user.id, role: user.role });
      return token;
    } catch (error) {
      logger.error('Token generation failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Verify and decode JWT token
   */
  static verifyToken(token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      return decoded;
    } catch (error) {
      logger.error('Token verification failed', { error: error.message });
      return null;
    }
  }

  /**
   * Check if token is valid
   */
  static isTokenValid(token) {
    try {
      jwt.verify(token, JWT_SECRET);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Refresh token
   */
  static refreshToken(token) {
    const decoded = this.verifyToken(token);
    if (!decoded) {
      return null;
    }

    return this.generateToken({
      id: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      username: decoded.username,
    });
  }

  /**
   * Extract token from Bearer header
   */
  static extractToken(authHeader) {
    if (!authHeader) return null;
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }
    return parts[1];
  }
}

export default JWTManager;
