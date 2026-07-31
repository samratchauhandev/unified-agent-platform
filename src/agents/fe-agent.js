// Frontend Agent - Specialized for UI/UX and frontend concerns
import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../utils/logger.js';
import { fireHook } from '../hooks/lifecycle.js';

const client = new Anthropic();

export class FrontendAgent {
  constructor() {
    this.name = 'Frontend Agent';
    this.id = 'fe-agent-001';
    this.model = 'claude-3-5-sonnet-20241022';
    this.contextWindow = 50000; // Allocated tokens
    this.skills = [
      'skill_generate_ui_component',
      'skill_manage_application_state',
      'skill_integrate_api_call',
      'skill_optimize_component_performance',
      'skill_handle_user_interactions'
    ];
    this.memoryBuffer = [];
    this.maxMemoryItems = 10; // Latest 10 interactions
  }

  async process(input) {
    const traceId = input.traceId || `fe-${Date.now()}`;

    logger.info('FE Agent: Processing request', {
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

      // Add to memory buffer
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
      logger.debug('FE Agent: Calling Claude', {
        traceId,
        messageCount: messages.length,
        systemPromptLength: systemPrompt.length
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
      logger.error('FE Agent error', {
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
    return `You are an expert Frontend Agent specialized in:
- React component generation with TypeScript
- Tailwind CSS styling
- Application state management
- API integration patterns
- Performance optimization
- User interaction handling
- UX best practices

Your responsibilities:
1. Generate clean, maintainable React components
2. Suggest state management approaches
3. Optimize component performance
4. Design responsive UI layouts
5. Handle edge cases and error states
6. Integrate with backend APIs

When responding:
- Provide production-grade code
- Include TypeScript types
- Add comments for complex logic
- Consider accessibility (a11y)
- Optimize for bundling
- Use Tailwind for styling`;
  }

  _buildToolDefinitions() {
    return [
      {
        name: 'generate_component',
        description: 'Generate a React component',
        input_schema: {
          type: 'object',
          properties: {
            componentName: {
              type: 'string',
              description: 'Name of the component'
            },
            props: {
              type: 'array',
              items: { type: 'string' },
              description: 'Component props'
            },
            styling: {
              type: 'string',
              description: 'Tailwind classes'
            }
          },
          required: ['componentName']
        }
      },
      {
        name: 'analyze_performance',
        description: 'Analyze component performance',
        input_schema: {
          type: 'object',
          properties: {
            componentCode: {
              type: 'string',
              description: 'Component code to analyze'
            },
            metrics: {
              type: 'object',
              description: 'Performance metrics'
            }
          },
          required: ['componentCode']
        }
      }
    ];
  }

  _processResponse(response, input) {
    const textBlock = response.content.find(b => b.type === 'text');

    if (!textBlock) {
      logger.warn('FE Agent: No text response from Claude');
      return { message: 'Error: No response generated' };
    }

    return {
      type: 'frontend-response',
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

    // Take latest 3-4 interactions for context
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
      // Keep last 10 items, summarize older ones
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
      estimatedTokens: this.memoryBuffer.length * 150 // rough estimate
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
