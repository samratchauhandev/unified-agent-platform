// Backend Agent - Specialized for APIs, databases, and business logic
import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../utils/logger.js';
import { fireHook } from '../hooks/lifecycle.js';

const client = new Anthropic();

export class BackendAgent {
  constructor() {
    this.name = 'Backend Agent';
    this.id = 'be-agent-001';
    this.model = 'claude-3-5-sonnet-20241022';
    this.contextWindow = 50000; // Allocated tokens
    this.skills = [
      'skill_design_api_endpoint',
      'skill_implement_business_logic',
      'skill_setup_database_schema',
      'skill_implement_authentication',
      'skill_handle_error_gracefully'
    ];
    this.memoryBuffer = [];
    this.maxMemoryItems = 10;
  }

  async process(input) {
    const traceId = input.traceId || `be-${Date.now()}`;

    logger.info('BE Agent: Processing request', {
      traceId,
      inputType: input.type,
      taskDescription: input.description?.substring(0, 100)
    });

    try {
      // Fire pre-execution hook
      const augmentedInput = await fireHook('before-agent-execution', {
        agent: this,
        input,
        traceId
      });

      // Add to memory
      this.memoryBuffer.push({
        timestamp: Date.now(),
        input,
        phase: 'processing'
      });
      this._trimMemory();

      // Build system prompt
      const systemPrompt = this._buildSystemPrompt();

      // Prepare messages
      const messages = [
        ...this._formatMemoryAsContext(),
        { role: 'user', content: input.description }
      ];

      // Call Claude
      logger.debug('BE Agent: Calling Claude', {
        traceId,
        messageCount: messages.length
      });

      const response = await client.messages.create({
        model: this.model,
        max_tokens: 4000,
        system: systemPrompt,
        tools: this._buildToolDefinitions(),
        messages
      });

      // Process response
      let result = this._processResponse(response, input);

      // Store in memory
      this.memoryBuffer.push({
        timestamp: Date.now(),
        output: result,
        phase: 'completed'
      });
      this._trimMemory();

      // Fire post-execution hook
      result = await fireHook('after-agent-execution', {
        agent: this,
        output: result,
        traceId,
        metrics: { tokensUsed: response.usage.output_tokens }
      });

      return {
        success: true,
        agent: this.name,
        result,
        traceId
      };

    } catch (error) {
      logger.error('BE Agent error', {
        error: error.message,
        traceId,
        stack: error.stack
      });

      return {
        success: false,
        agent: this.name,
        error: error.message,
        traceId
      };
    }
  }

  _buildSystemPrompt() {
    return `You are an expert Backend Agent specialized in:
- RESTful API design and implementation
- GraphQL schema design
- Database architecture and optimization
- Authentication and authorization
- Error handling and resilience
- Business logic implementation
- Performance optimization
- Security best practices

Your responsibilities:
1. Design scalable API endpoints
2. Implement complex business logic
3. Design efficient database schemas
4. Secure sensitive operations
5. Handle errors gracefully
6. Optimize queries and database access
7. Implement caching strategies

When responding:
- Provide production-grade code
- Include input validation
- Add comprehensive error handling
- Consider security implications
- Document API contracts
- Include database transactions
- Plan for scalability`;
  }

  _buildToolDefinitions() {
    return [
      {
        name: 'create_api_endpoint',
        description: 'Design a new API endpoint',
        input_schema: {
          type: 'object',
          properties: {
            method: {
              type: 'string',
              enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
              description: 'HTTP method'
            },
            path: {
              type: 'string',
              description: 'Endpoint path'
            },
            description: {
              type: 'string',
              description: 'Endpoint description'
            }
          },
          required: ['method', 'path']
        }
      },
      {
        name: 'design_database_schema',
        description: 'Design database schema',
        input_schema: {
          type: 'object',
          properties: {
            entities: {
              type: 'array',
              items: { type: 'string' },
              description: 'Entity names'
            },
            relationships: {
              type: 'array',
              items: { type: 'string' },
              description: 'Entity relationships'
            }
          },
          required: ['entities']
        }
      },
      {
        name: 'implement_business_logic',
        description: 'Implement business logic',
        input_schema: {
          type: 'object',
          properties: {
            logicName: {
              type: 'string',
              description: 'Business logic name'
            },
            requirements: {
              type: 'array',
              items: { type: 'string' },
              description: 'Requirements'
            }
          },
          required: ['logicName']
        }
      }
    ];
  }

  _processResponse(response, input) {
    const textBlock = response.content.find(b => b.type === 'text');

    if (!textBlock) {
      logger.warn('BE Agent: No text response from Claude');
      return { message: 'Error: No response generated' };
    }

    return {
      type: 'backend-response',
      content: textBlock.text,
      stopReason: response.stop_reason,
      inputEcho: {
        type: input.type,
        description: input.description?.substring(0, 50)
      }
    };
  }

  _formatMemoryAsContext() {
    if (this.memoryBuffer.length === 0) return [];

    const recentMemory = this.memoryBuffer.slice(-4);
    const summary = recentMemory
      .map((m, i) => `[Interaction ${i}]: ${m.phase} - ${m.input?.type || m.output?.type}`)
      .join('\n');

    return [
      {
        role: 'user',
        content: `Context from previous interactions:\n${summary}`
      }
    ];
  }

  _trimMemory() {
    if (this.memoryBuffer.length > this.maxMemoryItems) {
      const toSummarize = this.memoryBuffer.slice(0, -this.maxMemoryItems);

      const summary = {
        timestamp: toSummarize[0].timestamp,
        type: 'summary',
        count: toSummarize.length,
        description: `${toSummarize.length} earlier interactions summarized`
      };

      this.memoryBuffer = [summary, ...this.memoryBuffer.slice(-this.maxMemoryItems)];
    }
  }

  getMemoryUsage() {
    return {
      itemsStored: this.memoryBuffer.length,
      maxItems: this.maxMemoryItems,
      estimatedTokens: this.memoryBuffer.length * 150
    };
  }

  getStats() {
    return {
      agent: this.name,
      id: this.id,
      contextWindow: this.contextWindow,
      skills: this.skills,
      memoryUsage: this.getMemoryUsage()
    };
  }
}
