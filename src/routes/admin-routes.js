import express from 'express';
import { authenticateToken, adminOnly } from '../auth/auth-middleware.js';
import { MonitoringController } from '../admin/monitoring-controller.js';

const router = express.Router();

/**
 * Admin monitoring routes - all require authentication and admin role
 */

// Kubernetes status
router.get('/k8s/status', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getK8sStatus(req, res)
);

// JMeter test results
router.get('/jmeter/status', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getJMeterStatus(req, res)
);

// LangChain chains status
router.get('/langchain/status', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getLangChainStatus(req, res)
);

// LangGraph workflows status
router.get('/langgraph/status', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getLangGraphStatus(req, res)
);

// Complete admin dashboard
router.get('/dashboard', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getAdminDashboard(req, res)
);

// System health check
router.get('/health', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getSystemHealth(req, res)
);

// Audit logs
router.get('/audit-logs', authenticateToken, adminOnly, (req, res) =>
  MonitoringController.getAuditLogs(req, res)
);

export default router;
