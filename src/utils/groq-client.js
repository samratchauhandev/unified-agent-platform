import axios from 'axios';
import { logger } from './logger.js';

export class GroqClient {
  constructor() {
    this.apiKey = process.env.GROQ_API_KEY;
    this.model = process.env.GROQ_MODEL || 'mixtral-8x7b-32768';
    this.baseUrl = 'https://api.groq.com/openai/v1';

    if (!this.apiKey) {
      throw new Error('GROQ_API_KEY is not set in environment');
    }

    logger.info('Groq client initialized', {
      model: this.model,
      apiKeySet: !!this.apiKey
    });
  }

  /**
   * Create a message using Groq API
   */
  async createMessage(params) {
    const {
      messages,
      model = process.env.GROQ_MODEL || this.model,
      max_tokens = 2048,
      temperature = 0.7,
      tools = [],
      system = null
    } = params;

    try {
      const payload = {
        model,
        messages,
        max_tokens,
        temperature,
        ...(system && { system }),
        ...(tools.length > 0 && { tools })
      };

      logger.debug('Groq request', {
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
            'Authorization': `Bearer ${this.apiKey}`
          }
        }
      );

      const data = response.data;

      logger.debug('Groq response', {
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

      logger.error('Groq client error', {
        error: errorMessage,
        status: errorStatus
      });

      throw new Error(`Groq Error: ${errorMessage}`);
    }
  }

  /**
   * Complete text using Groq API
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
        message: 'Groq API is healthy'
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message,
        message: 'Groq API health check failed'
      };
    }
  }
}

let _groqClient = null;

export function getGroqClient() {
  if (!_groqClient) {
    _groqClient = new GroqClient();
  }
  return _groqClient;
}
