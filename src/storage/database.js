import { logger } from '../utils/logger.js';

// Mock database - replace with real database
const storage = {
  policies: new Map(),
  claims: new Map(),
  transactions: new Map(),
  conversations: new Map()
};

export const db = {
  async getPolicyById(policyId) {
    logger.debug('Getting policy', { policyId });

    // Mock data
    if (!storage.policies.has(policyId)) {
      storage.policies.set(policyId, {
        id: policyId,
        coverage: ['medical', 'water_damage', 'theft'],
        limits: {
          medical: 100000,
          water_damage: 50000,
          theft: 25000
        },
        deductibles: {
          medical: 500,
          water_damage: 1000,
          theft: 500
        },
        exclusions: ['war', 'terrorism']
      });
    }

    return storage.policies.get(policyId);
  },

  async getClaimById(claimId) {
    return storage.claims.get(claimId);
  },

  async updateClaimStatus(claimId, status, metadata = {}) {
    const claim = storage.claims.get(claimId);
    if (claim) {
      claim.status = status;
      claim.lastUpdated = new Date();
      Object.assign(claim, metadata);
    }
  },

  async recordTransaction(transaction) {
    storage.transactions.set(transaction.id, transaction);
    logger.info('Transaction recorded', { transactionId: transaction.id });
  },

  async getTransactionByClaimId(claimId) {
    for (const txn of storage.transactions.values()) {
      if (txn.claimId === claimId && txn.status === 'COMPLETED') {
        return txn;
      }
    }
    return null;
  },

  async getPendingTransactions() {
    const pending = [];
    for (const txn of storage.transactions.values()) {
      if (['PENDING', 'FAILED'].includes(txn.status)) {
        pending.push(txn);
      }
    }
    return pending;
  },

  async updateTransactionStatus(transactionId, status) {
    const txn = storage.transactions.get(transactionId);
    if (txn) {
      txn.status = status;
      txn.lastUpdated = new Date();
    }
  },

  async saveConversationTurn(turn) {
    if (!storage.conversations.has(turn.sessionId)) {
      storage.conversations.set(turn.sessionId, []);
    }

    storage.conversations.get(turn.sessionId).push(turn);
  },

  async getConversationHistory(sessionId) {
    const history = storage.conversations.get(sessionId) || [];
    return history.map(turn => ({
      role: turn.userMessage ? 'user' : 'assistant',
      content: turn.userMessage || turn.assistantResponse
    }));
  },

  // Claim state management
  async storeClaimState(claimId, state) {
    storage.claims.set(claimId, state);
  },

  async getClaimState(claimId) {
    return storage.claims.get(claimId);
  }
};
