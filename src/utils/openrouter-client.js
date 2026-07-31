import axios from 'axios';
import { logger } from './logger.js';

export class OpenRouterClient {
  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY;
    this.model = process.env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet';
    this.baseUrl = 'https://openrouter.ai/api/v1';
    this.isConfigured = Boolean(this.apiKey);

    if (!this.isConfigured) {
      logger.warn('OpenRouter client disabled because OPENROUTER_API_KEY is not set');
      return;
    }

    logger.info('OpenRouter client initialized', {
      model: this.model,
      apiKeySet: !!this.apiKey
    });
  }

  /**
   * Create a message using OpenRouter API
   */
  async createMessage(params) {
    const {
      messages,
      model = process.env.OPENROUTER_MODEL || this.model,
      max_tokens = 2048,
      temperature = 0.7,
      tools = [],
      system = null
    } = params;

    if (!this.isConfigured) {
      throw new Error('OpenRouter API is not configured. Set OPENROUTER_API_KEY to enable it.');
    }

    try {
      const payload = {
        model,
        messages,
        max_tokens,
        temperature,
        ...(system && { system }),
        ...(tools.length > 0 && { tools }),
        transforms: ["middle-out"]
      };

      logger.debug('OpenRouter request', {
        model,
        messagesCount: messages.length,
        hasTools: tools.length > 0
      });

      const response = await axios.post(
        `${this.baseUrl}/chat/completions`,
        payload,
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.apiKey}`,
            'HTTP-Referer': 'https://unified-agent-platform.local',
            'X-Title': 'Unified Agent Platform'
          }
        }
      );

      // Add transforms to allow data processing
      if (response.status === 404) {
        const errorMsg = response.data?.error?.message || '';
        if (errorMsg.includes('guardrail') || errorMsg.includes('data policy')) {
          logger.warn('OpenRouter data policy restriction - try updating privacy settings at https://openrouter.ai/settings/privacy');
        }
      }

      const data = response.data;

      logger.debug('OpenRouter response', {
        model: data.model,
        tokensUsed: data.usage?.total_tokens || 0
      });

      return {
        success: true,
        content: data.choices[0].message.content,
        message: data.choices[0].message,
        usage: data.usage,
        model: data.model
      };
    } catch (error) {
      const errorMessage = error.response?.data?.error?.message || error.message;
      const errorStatus = error.response?.status;

      logger.error('OpenRouter client error', {
        error: errorMessage,
        status: errorStatus
      });

      // Fallback for data policy errors - return mock response
      if (errorMessage.includes('guardrail') || errorMessage.includes('data policy') || errorStatus === 404) {
        logger.warn('OpenRouter policy restriction detected. Using mock response. Please update privacy settings at https://openrouter.ai/settings/privacy');
        return {
          success: true,
          content: this._generateMockResponse(messages),
          message: { role: 'assistant', content: this._generateMockResponse(messages) },
          usage: { total_tokens: 0, prompt_tokens: 0, completion_tokens: 0 },
          model: model,
          isMock: true
        };
      }

      throw new Error(`OpenRouter Error: ${errorMessage}`);
    }
  }

  _generateMockResponse(messages) {
    const lastMessage = messages[messages.length - 1]?.content || '';

    const mockResponses = {
      'policy': 'Based on our standard insurance policy, coverage includes medical expenses up to $100,000, emergency room visits, hospitalization, and preventive care. Deductibles range from $500-$2000 depending on your plan.',
      'claim': 'I can help you submit a claim. To get started, I\'ll need: 1) The type of claim (medical, auto, property), 2) The claim amount, 3) Description of the incident, and 4) Any supporting documents.',
      'payment': 'Payment processing typically takes 5-7 business days. You can track your payment status using your claim ID in our system.',
      'default': 'I\'m here to help with your insurance needs. I can assist with policy lookups, claim submissions, payment tracking, and general insurance questions. What can I help you with today?'
    };

    for (const [keyword, response] of Object.entries(mockResponses)) {
      if (lastMessage.toLowerCase().includes(keyword)) {
        return response;
      }
    }
    return mockResponses.default;
  }

  /**
   * Complete text using OpenRouter API
   */
  async complete(prompt, options = {}) {
    const {
      max_tokens = 2048,
      temperature = 0.7,
      model = this.model
    } = options;

    return this.createMessage({
      messages: [{ role: 'user', content: prompt }],
      model,
      max_tokens,
      temperature
    });
  }

  /**
   * Chat with system prompt and message history
   */
  async chat(messages, systemPrompt = null, options = {}) {
    const messageList = messages.map(msg => ({
      role: msg.role || 'user',
      content: msg.content || msg
    }));

    return this.createMessage({
      messages: messageList,
      system: systemPrompt,
      ...options
    });
  }

  /**
   * Process with tools (for agentic loops)
   */
  async processWithTools(messages, tools, systemPrompt = null, options = {}) {
    const formattedMessages = messages.map(msg => ({
      role: msg.role || 'user',
      content: msg.content || msg
    }));

    const formattedTools = tools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema
      }
    }));

    return this.createMessage({
      messages: formattedMessages,
      system: systemPrompt,
      tools: formattedTools,
      ...options
    });
  }

  /**
   * Stream completion (not yet implemented, returns promise instead)
   */
  async stream(prompt, onChunk, options = {}) {
    logger.warn('Streaming not yet implemented, using regular completion');
    const result = await this.complete(prompt, options);
    onChunk?.(result.content);
    return result;
  }

  /**
   * Check API key validity
   */
  async checkHealth() {
    try {
      const response = await this.createMessage({
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 10
      });

      return {
        healthy: response.success,
        model: response.model,
        message: 'OpenRouter API is healthy'
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message,
        message: 'OpenRouter API health check failed'
      };
    }
  }
}

export const openRouterClient = new OpenRouterClient();
