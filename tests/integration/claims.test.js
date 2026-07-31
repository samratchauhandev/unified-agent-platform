import { describe, it, expect, beforeAll } from '@jest/globals';

describe('Claims Integration', () => {
  let claimsAgent;

  beforeAll(() => {
    // Setup test claim agent
  });

  describe('Claim Validation', () => {
    it('should validate valid claims', async () => {
      const result = await claimsAgent.validateClaim({
        claimData: {
          claimType: 'medical',
          claimAmount: 5000,
          description: 'Medical procedure',
          incidentDate: new Date().toISOString(),
          claimantName: 'John Doe'
        }
      });

      expect(result.passed).toBe(true);
    });

    it('should reject invalid amounts', async () => {
      const result = await claimsAgent.validateClaim({
        claimData: {
          claimAmount: -1000
        }
      });

      expect(result.passed).toBe(false);
      expect(result.checks.amount).toBeDefined();
    });

    it('should flag missing fields', async () => {
      const result = await claimsAgent.validateClaim({
        claimData: {
          claimType: 'medical'
          // missing other required fields
        }
      });

      expect(result.passed).toBe(false);
      expect(result.checks.fields).toContain('Missing');
    });

    it('should warn on old claims', async () => {
      const oldDate = new Date();
      oldDate.setFullYear(oldDate.getFullYear() - 2);

      const result = await claimsAgent.validateClaim({
        claimData: {
          claimType: 'medical',
          claimAmount: 1000,
          description: 'Old claim',
          incidentDate: oldDate.toISOString(),
          claimantName: 'John Doe'
        }
      });

      expect(result.checks.period).toContain('Warning');
    });
  });

  describe('Refund Estimation', () => {
    it('should estimate refund correctly', async () => {
      const result = await claimsAgent.estimateRefund({
        claimAmount: 10000,
        claimType: 'medical',
        deductible: 500
      });

      expect(result.success).toBe(true);
      expect(result.estimated_refund).toBeLessThanOrEqual(10000);
      expect(result.estimated_refund).toBeGreaterThan(0);
    });

    it('should apply coverage factors', async () => {
      const medicalResult = await claimsAgent.estimateRefund({
        claimAmount: 10000,
        claimType: 'medical'
      });

      const theftResult = await claimsAgent.estimateRefund({
        claimAmount: 10000,
        claimType: 'theft'
      });

      // Medical has higher coverage than theft
      expect(medicalResult.estimated_refund).toBeGreaterThan(theftResult.estimated_refund);
    });

    it('should not exceed maximum refund', async () => {
      const result = await claimsAgent.estimateRefund({
        claimAmount: 500000,
        claimType: 'medical'
      });

      expect(result.estimated_refund).toBeLessThanOrEqual(100000);
    });

    it('should handle zero deductible', async () => {
      const result = await claimsAgent.estimateRefund({
        claimAmount: 5000,
        claimType: 'medical'
      });

      expect(result.success).toBe(true);
      expect(result.deductible).toBe(0);
    });
  });

  describe('Claim Extraction', () => {
    it('should extract claim details from raw data', async () => {
      const result = await claimsAgent.extractClaimDetails({
        rawData: {
          type: 'medical',
          amount: '5000',
          description: 'Emergency room'
        }
      });

      expect(result.success).toBe(true);
      expect(result.extracted).toBeDefined();
    });
  });

  describe('Risk Identification', () => {
    it('should identify high-value claims as risk', async () => {
      const claim = {
        refundEstimate: 150000,
        data: { incidentDate: new Date().toISOString() }
      };

      const risks = claimsAgent.identifyRisks(claim);

      expect(risks).toContain('High value claim');
    });

    it('should flag missing documents', async () => {
      const claim = {
        refundEstimate: 1000,
        data: { incidentDate: new Date().toISOString() },
        documents: []
      };

      const risks = claimsAgent.identifyRisks(claim);

      expect(risks).toContain('No supporting documents');
    });

    it('should detect late filings', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 40);

      const claim = {
        refundEstimate: 1000,
        data: { incidentDate: oldDate.toISOString() },
        documents: ['doc1']
      };

      const risks = claimsAgent.identifyRisks(claim);

      expect(risks).toContain('Late filing');
    });
  });
});
