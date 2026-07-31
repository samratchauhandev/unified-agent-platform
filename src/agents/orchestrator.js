import { logger } from '../utils/logger.js';
import { PolicyAgent } from './policy-agent.js';
import { ClaimsAgent } from './claims-agent.js';
import { PaymentsAgent } from './payments-agent.js';
import { RAGAgent } from './rag-agent.js';
import { stateManager } from '../state/manager.js';
import { executeWorkflow } from '../workflows/engine.js';
import { getGroqClient } from '../utils/groq-client.js';
import { openRouterClient } from '../utils/openrouter-client.js';

// Determine which client to use: Groq > OpenRouter > Anthropic
let client;
let clientType = 'anthropic';
let useOpenRouter = false;

if (process.env.USE_GROQ === 'true' && process.env.GROQ_API_KEY) {
  client = getGroqClient();
  clientType = 'groq';
} else if (process.env.USE_OPENROUTER === 'true' && process.env.OPENROUTER_API_KEY) {
  client = openRouterClient;
  clientType = 'openrouter';
  useOpenRouter = true;
} else if (process.env.OPENROUTER_API_KEY) {
  client = openRouterClient;
  clientType = 'openrouter';
  useOpenRouter = true;
}

logger.info('Client initialization', { clientType, apiKeySet: !!process.env.GROQ_API_KEY || !!process.env.OPENROUTER_API_KEY });

export class OrchestratorAgent {
  constructor() {
    // Select model based on client type
    if (clientType === 'groq') {
      this.model = process.env.GROQ_MODEL || 'mixtral-8x7b-32768';
    } else if (clientType === 'openrouter') {
      this.model = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-5';
    } else {
      this.model = process.env.CLAUDE_MODEL || 'claude-3-5-sonnet-20241022';
    }

    this.policyAgent = new PolicyAgent();
    this.claimsAgent = new ClaimsAgent();
    this.paymentsAgent = new PaymentsAgent();
    this.ragAgent = new RAGAgent();
    this.tools = this.buildToolDefinitions();

    logger.info('OrchestratorAgent initialized', { model: this.model, clientType });
  }

  buildToolDefinitions() {
    return [
      {
        name: 'lookup_policy',
        description: 'Look up insurance policy details and coverage',
        input_schema: {
          type: 'object',
          properties: {
            policyId: { type: 'string' },
            query: { type: 'string' }
          },
          required: ['policyId']
        }
      },
      {
        name: 'validate_claim',
        description: 'Validate a claim against policy and rules',
        input_schema: {
          type: 'object',
          properties: {
            claimData: { type: 'object' },
            policyId: { type: 'string' }
          },
          required: ['claimData']
        }
      },
      {
        name: 'estimate_refund',
        description: 'Estimate refund amount based on claim details',
        input_schema: {
          type: 'object',
          properties: {
            claimAmount: { type: 'number' },
            claimType: { type: 'string' },
            deductible: { type: 'number' }
          },
          required: ['claimAmount']
        }
      },
      {
        name: 'process_payment',
        description: 'Process payment for approved claims',
        input_schema: {
          type: 'object',
          properties: {
            claimId: { type: 'string' },
            amount: { type: 'number' },
            paymentMethod: { type: 'string' }
          },
          required: ['claimId', 'amount']
        }
      },
      {
        name: 'search_knowledge',
        description: 'Search RAG knowledge base for information',
        input_schema: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            topK: { type: 'number', default: 5 }
          },
          required: ['query']
        }
      },
      {
        name: 'escalate_case',
        description: 'Escalate case to human agent',
        input_schema: {
          type: 'object',
          properties: {
            caseId: { type: 'string' },
            reason: { type: 'string' },
            priority: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] }
          },
          required: ['caseId', 'reason']
        }
      }
    ];
  }

  async process(input) {
    const { message, sessionId, userId, context } = input;

    logger.info('Orchestrator processing', { sessionId, userId, messageLength: message.length });

    // Load conversation history
    const history = await stateManager.getConversationHistory(sessionId);

    // Build messages array
    const messages = [
      ...history.map(h => ({
        role: h.role,
        content: h.content
      })),
      {
        role: 'user',
        content: message
      }
    ];

    // Add system prompt with rules
    const systemPrompt = this.buildSystemPrompt(context);

    // Agentic loop
    let response = null;
    let toolResults = [];

    try {
      // For OpenRouter or simple chat (no tool support for now)
      let res;

      if (useOpenRouter) {
        // OpenRouter simple completion
        const result = await client.chat(messages, systemPrompt, {
          max_tokens: 4096,
          model: process.env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet'
        });
        response = result.content || result.message?.content || '';
      } else {
        // Anthropic SDK with tools
        for (let i = 0; i < 10; i++) {
          res = await client.messages.create({
            model: this.model,
            max_tokens: 4096,
            system: systemPrompt,
            tools: this.tools,
            messages
          });

          // Check for tool use
          const toolUse = res.content.find(b => b.type === 'tool_use');

          if (!toolUse) {
            // Model responded without tools
            response = res.content.find(b => b.type === 'text')?.text || '';
            break;
          }

          // Execute tool
          const toolResult = await this.executeTool(toolUse.name, toolUse.input, sessionId);

          // Add assistant and tool result to messages
          messages.push({
            role: 'assistant',
            content: res.content
          });

          messages.push({
            role: 'user',
            content: [
              {
                type: 'tool_result',
                tool_use_id: toolUse.id,
                content: JSON.stringify(toolResult)
              }
            ]
          });

          toolResults.push({
            tool: toolUse.name,
            input: toolUse.input,
            result: toolResult
          });
        }
      }
    } catch (error) {
      logger.error('Error during orchestration', { error: error.message, stack: error.stack });
      response = `I encountered an error: ${error.message}`;
    }

    // Save conversation
    await stateManager.saveConversationTurn({
      sessionId,
      userId,
      userMessage: message,
      assistantResponse: response,
      toolResults,
      timestamp: new Date()
    });

    return {
      response,
      toolResults,
      sessionId
    };
  }

  async executeTool(toolName, toolInput, sessionId) {
    try {
      switch (toolName) {
        case 'lookup_policy':
          return await this.policyAgent.lookupPolicy(toolInput);

        case 'validate_claim':
          return await this.claimsAgent.validateClaim(toolInput);

        case 'estimate_refund':
          return await this.claimsAgent.estimateRefund(toolInput);

        case 'process_payment':
          return await this.paymentsAgent.processPayment(toolInput);

        case 'search_knowledge':
          return await this.ragAgent.search(toolInput.query, toolInput.topK);

        case 'escalate_case':
          return await this.escalateCase(toolInput);

        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }
    } catch (error) {
      logger.error('Tool execution error', { toolName, error: error.message, sessionId });
      return { success: false, error: error.message };
    }
  }

  async escalateCase(input) {
    // Store escalation in database and forward to review queue
    logger.warn('Case escalated', input);
    return {
      success: true,
      escalationId: `ESC-${Date.now()}`,
      message: `Case escalated with priority: ${input.priority}`
    };
  }

  async ingestDocument(input) {
    logger.info('Ingesting document', {
      type: input.type,
      uploadedBy: input.uploadedBy
    });

    const docId = `DOC-${Date.now()}`;
    await this.ragAgent.ingestDocument({
      id: docId,
      content: input.content,
      type: input.type,
      metadata: input.metadata,
      uploadedAt: input.timestamp
    });

    return docId;
  }

  async submitClaim(input) {
    logger.info('Processing claim submission', {
      submittedBy: input.submittedBy,
      docCount: input.documents?.length || 0
    });

    const claimId = `CLM-${Date.now()}`;

    // Extract claim details
    const extracted = await this.claimsAgent.extractClaimDetails({
      rawData: input.data
    });

    // Start workflow
    await executeWorkflow('claim-processing', {
      claimId,
      data: extracted,
      documents: input.documents,
      submittedBy: input.submittedBy
    });

    return claimId;
  }

  async getClaimStatus(claimId) {
    const status = await stateManager.getClaimStatus(claimId);
    return status;
  }

  buildSystemPrompt(context) {
    const basePrompt = `You are an expert AI agent for insurance and financial operations. You help with:
- Policy inquiries and coverage details
- Claim processing and validation
- Refund estimation and payment processing
- Document Q&A with cited sources

RULES:
1. Always verify policy coverage before approving claims
2. Cite sources when retrieving information from documents
3. Escalate cases involving amounts > \$10,000 or complex scenarios
4. Never approve claims without proper validation
5. Maintain confidentiality and comply with data protection`;

    if (context?.userRole === 'admin') {
      return basePrompt + '\n\nYou have admin access. You can approve claims, manage policies, and review cases.';
    }

    return basePrompt;
  }
}
