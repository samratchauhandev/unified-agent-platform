import express from 'express';
import {
  authenticateToken,
  adminOnly,
  requirePermission,
  requirePermissions,
  auditOperation,
  rateLimitByUser,
} from '../auth/unified-auth-middleware.js';
import { MonitoringController } from '../admin/monitoring-controller.js';

const router = express.Router();

/**
 * Admin monitoring routes - all require authentication and admin role
 * These endpoints allow admins to monitor Kubernetes, JMeter, LangChain, and LangGraph
 */

/**
 * Kubernetes Monitoring
 */
router.get(
  '/k8s/status',
  authenticateToken,
  adminOnly,
  requirePermission('manage_k8s'),
  rateLimitByUser(50),
  auditOperation('view_k8s_status', 'kubernetes'),
  (req, res) => MonitoringController.getK8sStatus(req, res)
);

/**
 * JMeter Performance Testing
 */
router.get(
  '/jmeter/status',
  authenticateToken,
  adminOnly,
  requirePermission('manage_jmeter'),
  rateLimitByUser(50),
  auditOperation('view_jmeter_status', 'jmeter'),
  (req, res) => MonitoringController.getJMeterStatus(req, res)
);

/**
 * LangChain Chains Monitoring
 */
router.get(
  '/langchain/status',
  authenticateToken,
  adminOnly,
  requirePermission('view_langchain'),
  rateLimitByUser(50),
  auditOperation('view_langchain_status', 'langchain'),
  (req, res) => MonitoringController.getLangChainStatus(req, res)
);

/**
 * LangGraph Workflows Monitoring
 */
router.get(
  '/langgraph/status',
  authenticateToken,
  adminOnly,
  requirePermission('view_langgraph'),
  rateLimitByUser(50),
  auditOperation('view_langgraph_status', 'langgraph'),
  (req, res) => MonitoringController.getLangGraphStatus(req, res)
);

/**
 * Complete Admin Dashboard
 * Returns consolidated view of all monitoring data
 */
router.get(
  '/dashboard',
  authenticateToken,
  adminOnly,
  requirePermissions(['manage_k8s', 'manage_jmeter']),
  rateLimitByUser(50),
  auditOperation('view_dashboard', 'admin'),
  (req, res) => MonitoringController.getAdminDashboard(req, res)
);

/**
 * System Health Check
 * Shows overall system status including services and resources
 */
router.get(
  '/health',
  authenticateToken,
  adminOnly,
  requirePermission('manage_system'),
  rateLimitByUser(100),
  auditOperation('check_system_health', 'system'),
  (req, res) => MonitoringController.getSystemHealth(req, res)
);

/**
 * Audit Logs
 * Shows all system activities for compliance and debugging
 */
router.get(
  '/audit-logs',
  authenticateToken,
  adminOnly,
  requirePermission('view_logs'),
  rateLimitByUser(50),
  (req, res) => MonitoringController.getAuditLogs(req, res)
);

/**
 * Admin Info Endpoint
 * Returns information about admin capabilities and accessible resources
 */
router.get(
  '/info',
  authenticateToken,
  adminOnly,
  rateLimitByUser(100),
  (req, res) => {
    try {
      res.status(200).json({
        success: true,
        data: {
          role: 'admin',
          canAccess: [
            'kubernetes',
            'jmeter',
            'langchain',
            'langgraph',
            'system',
            'audit',
            'users',
          ],
          permissions: [
            'manage_k8s',
            'manage_jmeter',
            'view_langchain',
            'view_langgraph',
            'manage_users',
            'view_logs',
            'system_config',
            'view_audit_logs',
          ],
          endpoints: {
            kubernetes: '/api/admin/k8s/status',
            jmeter: '/api/admin/jmeter/status',
            langchain: '/api/admin/langchain/status',
            langgraph: '/api/admin/langgraph/status',
            dashboard: '/api/admin/dashboard',
            health: '/api/admin/health',
            auditLogs: '/api/admin/audit-logs',
          },
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Failed to get admin info',
      });
    }
  }
);

export default router;
