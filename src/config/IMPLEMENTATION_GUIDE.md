# Implementation Guide - Steps 6-9: Isolation, Delegation, Context & Config

## Step 6: Isolation Context for Sub-Agents

### Isolation Strategy
Each sub-agent runs in an isolated context to prevent:
- Context pollution (agent A's data affecting agent B)
- Memory leaks (unbounded growth)
- Security issues (unauthorized data access)
- Cascading failures

### Implementation

```javascript
// context/isolation.js
export class IsolationContext {
  constructor(agentId) {
    this.agentId = agentId;
    this.sandbox = this._createSandbox();
    this.memory = new Map();
    this.permissions = this._getAgentPermissions();
  }

  _createSandbox() {
    return {
      workdir: `/tmp/sandbox/${this.agentId}`,
      maxMemory: 50 * 1024 * 1024, // 50MB
      maxCpuTime: 30000, // 30s
      allowedApis: this._getAllowedApiCalls(),
      timeout: 30000
    };
  }

  _getAgentPermissions() {
    const permissions = {
      'fe-agent-001': {
        canRead: ['frontend', 'components', 'config'],
        canWrite: ['uploads/ui'],
        canExecute: ['npm:react', 'npm:tailwind'],
        canCall: ['backend-api']
      },
      'be-agent-001': {
        canRead: ['backend', 'db-schemas', 'config'],
        canWrite: ['logs', 'uploads/data'],
        canExecute: ['docker', 'db-migrations'],
        canCall: ['external-apis']
      }
    };
    return permissions[this.agentId] || {};
  }

  enforcePermission(resource, action) {
    const allowed = this.permissions[action]?.includes(resource);
    if (!allowed) {
      throw new Error(`Permission denied: ${action} on ${resource}`);
    }
  }
}
```

## Step 7: Delegation

### Delegation Pattern

```javascript
// orchestrator/delegation.js
export class DelegationManager {
  constructor() {
    this.agents = new Map();
    this.queue = [];
    this.activeTasksperAgent = new Map();
  }

  async delegate(task, preferences = {}) {
    // 1. Route to appropriate agent
    const agentId = this._selectAgent(task, preferences);
    const agent = this.agents.get(agentId);

    if (!agent) {
      throw new Error(`Agent not found: ${agentId}`);
    }

    // 2. Create task context
    const taskContext = {
      id: `task-${Date.now()}`,
      agent: agentId,
      task: task.description,
      priority: task.priority || 'normal',
      traceId: task.traceId,
      createdAt: Date.now(),
      deadline: task.deadline || Date.now() + 30000
    };

    // 3. Queue if agent busy
    if (this._isAgentBusy(agentId)) {
      this.queue.push(taskContext);
      return { status: 'queued', position: this.queue.length };
    }

    // 4. Delegate to agent
    return await this._executeTask(agent, taskContext);
  }

  _selectAgent(task, preferences) {
    // Route based on task type
    if (task.type === 'frontend' || task.type === 'ui') {
      return 'fe-agent-001';
    } else if (task.type === 'backend' || task.type === 'api') {
      return 'be-agent-001';
    } else if (task.type === 'quality' || task.type === 'review') {
      return 'p3-triage-001';
    }
    return preferences.preferredAgent || 'fe-agent-001';
  }

  _isAgentBusy(agentId) {
    const activeTasks = this.activeTasksperAgent.get(agentId) || 0;
    return activeTasks > 0; // Max 1 concurrent task per agent
  }

  async _executeTask(agent, taskContext) {
    this.activeTasksperAgent.set(
      taskContext.agent,
      (this.activeTasksperAgent.get(taskContext.agent) || 0) + 1
    );

    try {
      const result = await agent.process({
        description: taskContext.task,
        type: taskContext.type,
        traceId: taskContext.traceId
      });

      return {
        success: true,
        taskId: taskContext.id,
        agent: taskContext.agent,
        result,
        executionTime: Date.now() - taskContext.createdAt
      };
    } finally {
      // Decrement active task count
      this.activeTasksperAgent.set(
        taskContext.agent,
        this.activeTasksperAgent.get(taskContext.agent) - 1
      );

      // Process queued tasks
      if (this.queue.length > 0) {
        const nextTask = this.queue.shift();
        await this.delegate(nextTask);
      }
    }
  }
}
```

## Step 8: Context Trimming (12-15% Corpus Rule)

### Memory Management

```javascript
// memory/context-manager.js
export class ContextManager {
  constructor(maxContextTokens = 50000) {
    this.maxTokens = maxContextTokens;
    this.currentTokens = 0;
    this.buffer = [];
    this.summary = null;
    this.summaryThreshold = maxContextTokens * 0.15; // 15%
  }

  addToContext(message, estimatedTokens) {
    this.buffer.push({
      timestamp: Date.now(),
      message,
      tokens: estimatedTokens
    });

    this.currentTokens += estimatedTokens;
    this._enforceTokenBudget();
  }

  _enforceTokenBudget() {
    if (this.currentTokens > this.maxTokens) {
      // Strategy: Keep last N messages, + summary
      const keepMessages = 10; // Last 8-10 prompts
      
      if (this.buffer.length > keepMessages) {
        // Summarize old messages (exceeds 15% threshold)
        const toSummarize = this.buffer.slice(0, -keepMessages);
        const newSummary = this._generateSummary(toSummarize);
        
        // Replace old messages with summary
        this.buffer = this.buffer.slice(-keepMessages);
        this.summary = newSummary;
        
        // Recalculate tokens
        this.currentTokens = this._calculateTokens();
      }
    }
  }

  _generateSummary(messages) {
    return {
      count: messages.length,
      timeSpan: `${new Date(messages[0].timestamp).toISOString()} to ${new Date(messages[messages.length-1].timestamp).toISOString()}`,
      keyPoints: messages
        .slice(0, 3) // Key points from first few
        .map(m => m.message.substring(0, 100))
        .join('; '),
      tokensSaved: messages.reduce((s, m) => s + m.tokens, 0)
    };
  }

  _calculateTokens() {
    let total = this.buffer.reduce((s, m) => s + m.tokens, 0);
    if (this.summary) {
      total += this.summary.count * 10; // Estimate for summary
    }
    return total;
  }

  getMemoryState() {
    return {
      currentTokens: this.currentTokens,
      maxTokens: this.maxTokens,
      utilizationPercent: (this.currentTokens / this.maxTokens * 100).toFixed(2),
      bufferedMessages: this.buffer.length,
      hasSummary: !!this.summary,
      summaryThreshold: this.summaryThreshold
    };
  }

  formatContextForClaude() {
    const context = [];

    if (this.summary) {
      context.push({
        role: 'user',
        content: `Previous context summary: ${this.summary.count} interactions from ${this.summary.timeSpan}. Key points: ${this.summary.keyPoints}`
      });
    }

    // Add recent messages
    this.buffer.forEach(item => {
      context.push(item.message);
    });

    return context;
  }
}
```

## Step 9: Reusable Setup & Configuration

### Scalable Configuration

```javascript
// config/scalable-setup.js
export const AGENT_CONFIG = {
  agents: [
    {
      id: 'fe-agent-001',
      name: 'Frontend Agent',
      type: 'specialized',
      contextWindow: 50000,
      maxConcurrent: 1,
      skills: ['ui-generation', 'state-management', 'api-integration'],
      model: 'claude-3-5-sonnet-20241022',
      timeout: 30000
    },
    {
      id: 'be-agent-001',
      name: 'Backend Agent',
      type: 'specialized',
      contextWindow: 50000,
      maxConcurrent: 1,
      skills: ['api-design', 'db-schema', 'business-logic'],
      model: 'claude-3-5-sonnet-20241022',
      timeout: 30000
    },
    {
      id: 'p3-triage-001',
      name: 'P3 Triage Agent',
      type: 'quality',
      contextWindow: 40000,
      maxConcurrent: 1,
      skills: ['quality-review', 'escalation', 'reporting'],
      model: 'claude-3-5-sonnet-20241022',
      timeout: 20000
    }
  ],
  
  memory: {
    maxHistoryItems: 10,
    summaryThreshold: 0.15, // 15%
    contextWindowPerAgent: 50000,
    cacheStrategy: 'lru' // least-recently-used
  },

  delegation: {
    maxQueueSize: 100,
    taskTimeout: 30000,
    retryPolicy: {
      maxRetries: 3,
      backoffMultiplier: 1.5
    }
  },

  isolation: {
    enabled: true,
    sandboxType: 'worktree',
    maxMemoryPerAgent: 50 * 1024 * 1024,
    maxCpuTimePerAgent: 30000
  },

  observability: {
    tracing: true,
    metrics: true,
    logging: true,
    logLevel: 'info'
  }
};

export class ConfigurationManager {
  constructor() {
    this.config = AGENT_CONFIG;
    this.agents = new Map();
    this.initializeAgents();
  }

  initializeAgents() {
    this.config.agents.forEach(agentConfig => {
      // Create agent instances
      this.agents.set(agentConfig.id, {
        ...agentConfig,
        status: 'initialized',
        createdAt: Date.now()
      });
    });
  }

  getAgentConfig(agentId) {
    return this.agents.get(agentId);
  }

  updateAgentConfig(agentId, updates) {
    const existing = this.agents.get(agentId);
    this.agents.set(agentId, { ...existing, ...updates });
  }

  validateConfiguration() {
    const issues = [];

    // Validate agent configs
    this.config.agents.forEach(agent => {
      if (!agent.id || !agent.name) {
        issues.push(`Agent missing id or name`);
      }
      if (agent.contextWindow > 200000) {
        issues.push(`Agent ${agent.id} context window exceeds limit`);
      }
    });

    // Validate memory config
    if (this.config.memory.summaryThreshold < 0.1 || this.config.memory.summaryThreshold > 0.2) {
      issues.push(`Summary threshold should be between 10-20%`);
    }

    return {
      valid: issues.length === 0,
      issues
    };
  }

  getScalingRecommendations() {
    return {
      if_more_load: 'Add more specialized agents for specific domains',
      if_latency_high: 'Increase context window or use longer timeouts',
      if_errors_high: 'Review isolation policies and error handling',
      memory_optimization: 'Reduce context window per agent or increase summary threshold',
      if_errors_cascading: 'Implement better inter-agent isolation'
    };
  }
}
```

## Integration Summary

These four components work together:

1. **Isolation** (Step 6): Sandboxes agents independently
2. **Delegation** (Step 7): Routes tasks and manages queues
3. **Context Trimming** (Step 8): Manages memory efficiently within 15% rule
4. **Configuration** (Step 9): Provides reusable, scalable setup

### Usage Example

```javascript
const config = new ConfigurationManager();
const delegation = new DelegationManager();
const contextManager = new ContextManager(50000);
const isolationContext = new IsolationContext('fe-agent-001');

// Delegate task
const result = await delegation.delegate({
  description: 'Generate a React button component',
  type: 'frontend',
  priority: 'normal',
  traceId: 'trace-123'
});

// Check memory
console.log(contextManager.getMemoryState());
```

This enables scalable, isolated, managed multi-agent orchestration!
