import { logger } from '../utils/logger.js';

const rateLimitStore = new Map();
const MAX_REQUESTS_PER_MINUTE = parseInt(process.env.RATE_LIMIT_RPM || '1000');

export function rateLimitMiddleware(req, res, next) {
  const userId = req.user?.id || req.ip;
  const now = Date.now();
  const windowStart = now - 60000;

  if (!rateLimitStore.has(userId)) {
    rateLimitStore.set(userId, []);
  }

  const requests = rateLimitStore.get(userId);
  const recentRequests = requests.filter(t => t > windowStart);

  if (recentRequests.length >= MAX_REQUESTS_PER_MINUTE) {
    logger.warn('Rate limit exceeded', { userId });
    return res.status(429).json({
      error: 'Too many requests',
      retryAfter: 60
    });
  }

  recentRequests.push(now);
  rateLimitStore.set(userId, recentRequests);

  next();
}

export function authMiddleware(req, res, next) {
  // Mock auth - replace with real authentication
  const token = req.headers.authorization?.split(' ')[1];

  if (!token && process.env.NODE_ENV === 'production') {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // For development, mock user
  req.user = {
    id: 'dev-user',
    role: 'user'
  };

  next();
}

export function loggingMiddleware(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('HTTP request', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration,
      userId: req.user?.id
    });
  });

  next();
}

export function errorHandler(err, req, res, next) {
  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    path: req.path
  });

  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
}
