import axios from 'axios';
import { logger } from '../utils/logger.js';
import { db } from '../storage/database.js';

export class PaymentsAgent {
  constructor() {
    this.paymentApiUrl = process.env.PAYMENT_API_URL;
    this.paymentApiKey = process.env.PAYMENT_API_KEY;
  }

  async processPayment(input) {
    const { claimId, amount, paymentMethod } = input;

    logger.info('Payments agent: processing payment', { claimId, amount, paymentMethod });

    try {
      // Verify claim exists and is approved
      const claim = await db.getClaimById(claimId);

      if (!claim) {
        return { success: false, error: 'Claim not found' };
      }

      if (claim.status !== 'APPROVED') {
        return { success: false, error: `Claim status is ${claim.status}, expected APPROVED` };
      }

      // Call external payment service
      const paymentResult = await this.callPaymentService({
        claimId,
        amount,
        paymentMethod,
        recipient: claim.data.claimantName
      });

      if (!paymentResult.success) {
        throw new Error(paymentResult.error);
      }

      // Record payment in database
      const transaction = {
        id: `TXN-${Date.now()}`,
        claimId,
        amount,
        paymentMethod,
        status: 'COMPLETED',
        externalId: paymentResult.transactionId,
        timestamp: new Date()
      };

      await db.recordTransaction(transaction);

      // Update claim status
      await db.updateClaimStatus(claimId, 'PAID', {
        paymentId: transaction.id,
        paidAt: new Date()
      });

      return {
        success: true,
        transactionId: transaction.id,
        amount,
        status: 'COMPLETED',
        externalId: paymentResult.transactionId
      };
    } catch (error) {
      logger.error('Payment processing error', { claimId, error: error.message });

      // Record failed payment attempt
      await db.recordTransaction({
        id: `TXN-${Date.now()}`,
        claimId,
        amount,
        paymentMethod,
        status: 'FAILED',
        error: error.message,
        timestamp: new Date()
      });

      return { success: false, error: error.message };
    }
  }

  async callPaymentService(paymentData) {
    try {
      const response = await axios.post(
        `${this.paymentApiUrl}/process`,
        paymentData,
        {
          headers: {
            'Authorization': `Bearer ${this.paymentApiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      return {
        success: true,
        transactionId: response.data.transactionId,
        status: response.data.status
      };
    } catch (error) {
      logger.error('Payment service call failed', {
        error: error.message,
        status: error.response?.status
      });

      return {
        success: false,
        error: 'External payment service error'
      };
    }
  }

  async reconcilePayments() {
    logger.info('Payments agent: reconciling payments');

    try {
      // Get pending transactions
      const pending = await db.getPendingTransactions();

      const results = {
        success: 0,
        failed: 0,
        details: []
      };

      for (const txn of pending) {
        try {
          const status = await this.checkPaymentStatus(txn.externalId);

          if (status.status === 'COMPLETED' && txn.status !== 'COMPLETED') {
            await db.updateTransactionStatus(txn.id, 'COMPLETED');
            results.success++;
          } else if (status.status === 'FAILED' && txn.status !== 'FAILED') {
            await db.updateTransactionStatus(txn.id, 'FAILED');
            results.failed++;
          }

          results.details.push({
            transactionId: txn.id,
            newStatus: status.status
          });
        } catch (error) {
          logger.error('Reconciliation error for transaction', { txn: txn.id });
        }
      }

      return results;
    } catch (error) {
      logger.error('Reconciliation failed', { error: error.message });
      return { error: error.message };
    }
  }

  async checkPaymentStatus(externalId) {
    try {
      const response = await axios.get(
        `${this.paymentApiUrl}/status/${externalId}`,
        {
          headers: {
            'Authorization': `Bearer ${this.paymentApiKey}`
          },
          timeout: 5000
        }
      );

      return {
        status: response.data.status,
        amount: response.data.amount,
        timestamp: response.data.timestamp
      };
    } catch (error) {
      logger.error('Status check failed', { externalId, error: error.message });
      throw error;
    }
  }

  async requestRefund(claimId, reason) {
    logger.info('Payments agent: requesting refund', { claimId, reason });

    try {
      const transaction = await db.getTransactionByClaimId(claimId);

      if (!transaction) {
        return { success: false, error: 'No payment found for claim' };
      }

      const refundResult = await axios.post(
        `${this.paymentApiUrl}/refund`,
        {
          transactionId: transaction.externalId,
          amount: transaction.amount,
          reason
        },
        {
          headers: {
            'Authorization': `Bearer ${this.paymentApiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      await db.recordTransaction({
        id: `REFUND-${Date.now()}`,
        claimId,
        amount: transaction.amount,
        paymentMethod: transaction.paymentMethod,
        status: 'REFUND_INITIATED',
        refundReason: reason,
        originalTransactionId: transaction.id,
        timestamp: new Date()
      });

      return {
        success: true,
        refundId: refundResult.data.refundId,
        status: 'INITIATED'
      };
    } catch (error) {
      logger.error('Refund request error', { claimId, error: error.message });
      return { success: false, error: error.message };
    }
  }
}
