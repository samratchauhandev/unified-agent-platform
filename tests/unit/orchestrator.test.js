import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { OrchestratorAgent } from '../../src/agents/orchestrator.js';

describe('OrchestratorAgent', () => {
  let orchestrator;

  beforeEach(() => {
    orchestrator = new OrchestratorAgent();
  });

  describe('Tool Definitions', () => {
    it('should define all required tools', () => {
      const tools = orchestrator.tools;

      const expectedTools = [
        'lookup_policy',
        'validate_claim',
        'estimate_refund',
        'process_payment',
        'search_knowledge',
        'escalate_case'
      ];

      expectedTools.forEach(name => {
        expect(tools.some(t => t.name === name)).toBe(true);
      });
    });

    it('should have valid input schemas', () => {
      orchestrator.tools.forEach(tool => {
        expect(tool.input_schema).toBeDefined();
        expect(tool.input_schema.type).toBe('object');
        expect(tool.input_schema.properties).toBeDefined();
      });
    });
  });

  describe('System Prompt', () => {
    it('should build system prompt with base rules', () => {
      const prompt = orchestrator.buildSystemPrompt({});

      expect(prompt).toContain('expert AI agent');
      expect(prompt).toContain('RULES');
      expect(prompt).toContain('verify policy coverage');
    });

    it('should add admin permissions when role is admin', () => {
      const prompt = orchestrator.buildSystemPrompt({ userRole: 'admin' });

      expect(prompt).toContain('admin access');
    });
  });

  describe('Tool Execution', () => {
    it('should handle lookup_policy tool', async () => {
      const result = await orchestrator.executeTool(
        'lookup_policy',
        { policyId: 'POL-123' },
        'session-1'
      );

      expect(result.success).toBeDefined();
    });

    it('should return error for unknown tool', async () => {
      const result = await orchestrator.executeTool(
        'unknown_tool',
        {},
        'session-1'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown tool');
    });
  });

  describe('Claim Submission', () => {
    it('should generate claim ID', async () => {
      const claimId = await orchestrator.submitClaim({
        data: { claimType: 'medical', claimAmount: 1000 },
        documents: [],
        submittedBy: 'user-1'
      });

      expect(claimId).toMatch(/^CLM-\d+$/);
    });
  });

  describe('Document Ingestion', () => {
    it('should generate document ID', async () => {
      const docId = await orchestrator.ingestDocument({
        content: 'Policy details...',
        type: 'text',
        metadata: {},
        uploadedBy: 'user-1'
      });

      expect(docId).toMatch(/^DOC-\d+$/);
    });
  });
});
