import { logger } from '../utils/logger.js';
import { db } from '../storage/database.js';

export class PolicyAgent {
  async lookupPolicy(input) {
    const { policyId, query } = input;

    logger.info('Policy agent: lookup', { policyId, query });

    try {
      // Query database for policy
      const policy = await db.getPolicyById(policyId);

      if (!policy) {
        return {
          success: false,
          error: `Policy ${policyId} not found`
        };
      }

      // If specific query, extract relevant details
      if (query) {
        const relevantDetails = this.extractRelevantDetails(policy, query);
        return {
          success: true,
          policyId,
          details: relevantDetails,
          fullPolicy: policy
        };
      }

      return {
        success: true,
        policy,
        coverage: policy.coverage,
        limits: policy.limits,
        deductibles: policy.deductibles,
        exclusions: policy.exclusions
      };
    } catch (error) {
      logger.error('Policy lookup error', { policyId, error: error.message });
      return { success: false, error: error.message };
    }
  }

  extractRelevantDetails(policy, query) {
    const queryLower = query.toLowerCase();
    const details = {};

    if (queryLower.includes('coverage')) {
      details.coverage = policy.coverage;
    }

    if (queryLower.includes('limit')) {
      details.limits = policy.limits;
    }

    if (queryLower.includes('deductible')) {
      details.deductibles = policy.deductibles;
    }

    if (queryLower.includes('exclusion')) {
      details.exclusions = policy.exclusions;
    }

    return details;
  }

  async validateCoverage(input) {
    const { policyId, claimType, claimAmount } = input;

    try {
      const policy = await db.getPolicyById(policyId);

      if (!policy) {
        return { valid: false, reason: 'Policy not found' };
      }

      // Check if claim type is covered
      if (!policy.coverage.includes(claimType)) {
        return { valid: false, reason: `Claim type '${claimType}' not covered` };
      }

      // Check limits
      const limit = policy.limits[claimType];
      if (claimAmount > limit) {
        return {
          valid: false,
          reason: `Claim amount ${claimAmount} exceeds limit ${limit}`,
          maxCoverage: limit
        };
      }

      return { valid: true, policy };
    } catch (error) {
      logger.error('Coverage validation error', { error: error.message });
      return { valid: false, reason: error.message };
    }
  }
}
