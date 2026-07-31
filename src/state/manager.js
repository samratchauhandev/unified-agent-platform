import { db } from '../storage/database.js';
import { logger } from '../utils/logger.js';

export const stateManager = {
  async getConversationHistory(sessionId) {
    return await db.getConversationHistory(sessionId);
  },

  async saveConversationTurn(turn) {
    return await db.saveConversationTurn(turn);
  },

  async updateClaimState(claimId, updates) {
    logger.info('Updating claim state', { claimId, ...updates });

    const current = await db.getClaimState(claimId) || { id: claimId };
    const updated = { ...current, ...updates };

    await db.storeClaimState(claimId, updated);
  },

  async getClaimStatus(claimId) {
    const claim = await db.getClaimState(claimId);

    if (!claim) {
      return {
        claimId,
        status: 'NOT_FOUND'
      };
    }

    return {
      claimId,
      status: claim.status,
      stage: claim.stage,
      createdAt: claim.createdAt,
      lastUpdated: claim.lastUpdated,
      progress: this.calculateProgress(claim)
    };
  },

  calculateProgress(claim) {
    const stages = [
      'submission',
      'extraction',
      'validation',
      'policy_check',
      'refund_estimation',
      'decision',
      'completed'
    ];

    const currentIndex = stages.indexOf(claim.stage || 'submission');
    return Math.round((currentIndex / (stages.length - 1)) * 100);
  }
};
