import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../utils/logger.js';
import { db } from '../storage/database.js';

const client = new Anthropic();

export class ClaimsAgent {
  async extractClaimDetails(input) {
    const { rawData } = input;

    logger.info('Claims agent: extracting details');

    try {
      const response = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        system: `You are a claims extraction expert. Extract structured claim data from raw inputs.
Return JSON with: claimType, claimAmount, description, incidentDate, claimantName, documents.`,
        messages: [
          {
            role: 'user',
            content: `Extract claim details from: ${JSON.stringify(rawData)}`
          }
        ]
      });

      const textContent = response.content.find(b => b.type === 'text');
      const extracted = JSON.parse(textContent.text);

      return {
        success: true,
        extracted
      };
    } catch (error) {
      logger.error('Claim extraction error', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async validateClaim(input) {
    const { claimData, policyId } = input;

    logger.info('Claims agent: validating claim');

    try {
      // Get policy coverage
      const policy = policyId ? await db.getPolicyById(policyId) : null;

      // Apply validation rules
      const validation = {
        passed: true,
        checks: {}
      };

      // Check 1: Amount validation
      if (claimData.claimAmount <= 0 || claimData.claimAmount > 1000000) {
        validation.passed = false;
        validation.checks.amount = 'Invalid amount';
      } else {
        validation.checks.amount = 'Valid';
      }

      // Check 2: Required fields
      const requiredFields = ['claimType', 'description', 'incidentDate', 'claimantName'];
      const missing = requiredFields.filter(f => !claimData[f]);

      if (missing.length > 0) {
        validation.passed = false;
        validation.checks.fields = `Missing: ${missing.join(', ')}`;
      } else {
        validation.checks.fields = 'All required fields present';
      }

      // Check 3: Policy coverage (if provided)
      if (policy) {
        const covered = policy.coverage.includes(claimData.claimType);
        if (!covered) {
          validation.passed = false;
          validation.checks.coverage = `Claim type not covered by policy`;
        } else {
          validation.checks.coverage = 'Covered by policy';
        }
      }

      // Check 4: Incident within policy period
      const incidentDate = new Date(claimData.incidentDate);
      const now = new Date();

      if (incidentDate > now) {
        validation.passed = false;
        validation.checks.period = 'Incident date is in future';
      } else if (now - incidentDate > 1000 * 60 * 60 * 24 * 365) {
        validation.checks.period = 'Warning: Claim is over 1 year old';
      } else {
        validation.checks.period = 'Within valid period';
      }

      return validation;
    } catch (error) {
      logger.error('Claim validation error', { error: error.message });
      return { passed: false, error: error.message };
    }
  }

  async estimateRefund(input) {
    const { claimAmount, claimType, deductible } = input;

    logger.info('Claims agent: estimating refund', { claimAmount, claimType });

    try {
      // Base calculation: amount - deductible
      let refundAmount = Math.max(0, claimAmount - (deductible || 0));

      // Apply claim-type specific adjustments
      const adjustments = {
        water_damage: 0.9, // 90% coverage
        fire_damage: 0.95,
        theft: 0.85,
        medical: 1.0, // Full coverage
        trip_cancellation: 0.8 // 80% coverage
      };

      const factor = adjustments[claimType] || 1.0;
      refundAmount = refundAmount * factor;

      // Cap at reasonable limits
      const maxRefund = 100000;
      refundAmount = Math.min(refundAmount, maxRefund);

      return {
        success: true,
        original: claimAmount,
        deductible: deductible || 0,
        coverage_factor: factor,
        estimated_refund: Math.round(refundAmount * 100) / 100,
        breakdown: {
          after_deductible: Math.max(0, claimAmount - (deductible || 0)),
          after_coverage: Math.round(refundAmount * 100) / 100
        }
      };
    } catch (error) {
      logger.error('Refund estimation error', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async reviewClaim(claimId) {
    logger.info('Claims agent: reviewing claim', { claimId });

    try {
      const claim = await db.getClaimById(claimId);

      if (!claim) {
        return { success: false, error: 'Claim not found' };
      }

      // Compile review
      const review = {
        claimId,
        status: claim.status,
        validation: claim.validation,
        refundEstimate: claim.refundEstimate,
        recommendedAction: this.determineAction(claim),
        riskFlags: this.identifyRisks(claim),
        reviewDate: new Date()
      };

      return review;
    } catch (error) {
      logger.error('Claim review error', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  determineAction(claim) {
    if (!claim.validation?.passed) {
      return 'REJECT_INVALID';
    }

    if (claim.refundEstimate > 50000) {
      return 'ESCALATE_HIGH_VALUE';
    }

    if (claim.riskFlags?.length > 0) {
      return 'ESCALATE_REVIEW';
    }

    return 'APPROVE';
  }

  identifyRisks(claim) {
    const risks = [];

    if (claim.data?.incidentDate) {
      const age = Date.now() - new Date(claim.data.incidentDate).getTime();
      if (age > 30 * 24 * 60 * 60 * 1000) {
        risks.push('Late filing');
      }
    }

    if (claim.refundEstimate > 100000) {
      risks.push('High value claim');
    }

    if (!claim.documents || claim.documents.length === 0) {
      risks.push('No supporting documents');
    }

    return risks;
  }
}
