# Hooks Configuration & Lifecycle Management

## Hooks Overview

Hooks are lifecycle events that trigger at specific points in agent execution. They enable:
- Pre-processing: Validate, enrich, transform inputs
- Post-processing: Format, store, notify about outputs
- Error handling: Recovery, retry logic
- Observability: Tracing, metrics, logging
- Security: Validation, sanitization, rate limiting

## Lifecycle Hooks Map

```
Request Received
    ↓
Request Validation Hook
    ↓
Agent Selection Routing
    ↓
Before-Agent-Execution Hook
    ↓
Skill Resolution
    ↓
Before-Skill-Execution Hook
    ↓
Skill Execution
    ↓
After-Skill-Execution Hook
    ↓
Response Aggregation
    ↓
After-Agent-Execution Hook
    ↓
Quality Review (Triage)
    ↓
Response Formatting Hook
    ↓
Cache/Store Hook
    ↓
Send Response
```

## Hook Definitions

### Pre-Request Hooks

#### hook_validate_request_input
```javascript
{
  trigger: 'before-request-processing',
  priority: 1000,  // Higher = earlier
  timeout: 500,
  function: async (request) => {
    // Validate request format
    // Check required fields
    // Verify authentication
    // Apply rate limiting
    return validatedRequest;
  }
}
```

#### hook_enrich_request_context
```javascript
{
  trigger: 'before-request-processing',
  priority: 900,
  function: async (request) => {
    // Add user metadata
    // Load session data
    // Set tracing context
    // Add feature flags
    return enrichedRequest;
  }
}
```

### Agent Execution Hooks

#### hook_before_agent_execution
```javascript
{
  trigger: 'before-agent-execution',
  priority: 500,
  agents: ['all'],  // or specific agents
  function: async (agent, input, context) => {
    // Log agent invocation
    // Initialize memory
    // Set up isolation
    // Start performance timer
    return augmentedContext;
  }
}
```

#### hook_after_agent_execution
```javascript
{
  trigger: 'after-agent-execution',
  priority: 400,
  agents: ['all'],
  function: async (agent, output, context) => {
    // Log results
    // Capture metrics (latency, tokens)
    // Store in cache
    // Trigger notifications
    return processedOutput;
  }
}
```

### Skill Execution Hooks

#### hook_before_skill_execution
```javascript
{
  trigger: 'before-skill-execution',
  priority: 300,
  function: async (skill, input) => {
    // Validate skill input
    // Check cache for result
    // Initialize performance tracking
    // Sanitize inputs
    return processedInput;
  }
}
```

#### hook_after_skill_execution
```javascript
{
  trigger: 'after-skill-execution',
  priority: 200,
  function: async (skill, output, metrics) => {
    // Validate output schema
    // Cache result
    // Record performance
    // Log execution
    return validatedOutput;
  }
}
```

### Quality & Triage Hooks

#### hook_triage_agent_output
```javascript
{
  trigger: 'before-response-sent',
  priority: 100,
  function: async (output, allAgents) => {
    // Send to triage agent for review
    // Check for quality issues
    // Verify coverage
    // Generate report
    return triageVerifiedOutput;
  }
}
```

#### hook_generate_quality_report
```javascript
{
  trigger: 'after-triage',
  priority: 50,
  function: async (triageResult) => {
    // Compile metrics
    // Create QA report
    // Store in knowledge base
    return report;
  }
}
```

## Hook Configuration File

```yaml
# hooks/config.yaml
hooks:
  # Pre-processing
  - name: validate_request_input
    trigger: before-request-processing
    priority: 1000
    timeout: 500
    enabled: true
    retries: 0
    
  - name: enrich_request_context
    trigger: before-request-processing
    priority: 900
    timeout: 200
    enabled: true

  # Agent lifecycle
  - name: before_agent_execution
    trigger: before-agent-execution
    priority: 500
    timeout: 1000
    enabled: true
    agents: [all]
    
  - name: after_agent_execution
    trigger: after-agent-execution
    priority: 400
    timeout: 2000
    enabled: true
    agents: [all]

  # Skill lifecycle
  - name: before_skill_execution
    trigger: before-skill-execution
    priority: 300
    timeout: 500
    enabled: true
    
  - name: after_skill_execution
    trigger: after-skill-execution
    priority: 200
    timeout: 1000
    enabled: true

  # Quality & Triage
  - name: triage_agent_output
    trigger: before-response-sent
    priority: 100
    timeout: 3000
    enabled: true
    
  - name: generate_quality_report
    trigger: after-triage
    priority: 50
    timeout: 2000
    enabled: true

  # Post-processing
  - name: format_response
    trigger: before-response
    priority: 10
    timeout: 500
    enabled: true
    
  - name: cache_result
    trigger: after-response
    priority: 5
    timeout: 300
    enabled: true

# Hook execution settings
execution:
  mode: sequential          # sequential or parallel
  fail_fast: false          # stop on first error
  timeout_global: 10000     # ms for all hooks
  
# Observability
observability:
  trace_hooks: true
  log_hook_execution: true
  capture_metrics: true
  sample_rate: 1.0          # 0-1, 1 = all requests
```

## Hook Implementation Pattern

```javascript
// hooks/implementations/before_agent_execution.js
export const hookBeforeAgentExecution = async (agent, input, context) => {
  // 1. Trace start
  const traceId = context.traceId;
  logger.info(`[${traceId}] Agent ${agent.name} starting`, {
    agentId: agent.id,
    inputSize: JSON.stringify(input).length
  });
  
  // 2. Memory setup
  context.memory = {
    agentId: agent.id,
    createdAt: Date.now(),
    tokenBudget: agent.contextWindow,
    usedTokens: 0
  };
  
  // 3. Isolation setup
  context.isolation = {
    sandbox: true,
    worktree: `/tmp/sandbox/${agent.id}`,
    timeout: 30000
  };
  
  // 4. Error tracking
  context.errors = [];
  
  return context;
};

// hooks/registry.js
registerHook({
  name: 'before_agent_execution',
  trigger: 'before-agent-execution',
  handler: hookBeforeAgentExecution,
  priority: 500,
  timeout: 1000
});
```

## Error Handling in Hooks

```javascript
// hooks/error-handler.js
export const hookErrorHandler = async (error, context) => {
  const { agentId, skillId, traceId } = context;
  
  logger.error('Hook error', {
    error: error.message,
    trace: traceId,
    agent: agentId,
    skill: skillId
  });
  
  // Recovery strategy
  if (error.retryable) {
    return { retry: true, delay: 1000 };
  }
  
  // Escalate to triage
  return { escalate: true, priority: 'high' };
};
```

## Hook Execution Guarantees

✅ **Ordered**: Hooks execute in priority order  
✅ **Atomic**: All-or-nothing execution  
✅ **Timeout**: Each hook has timeout  
✅ **Traced**: All executions traced  
✅ **Observable**: Metrics captured  
✅ **Recoverable**: Error handling built in  

## Best Practices

1. **Keep hooks small** - Focused on single concern
2. **Make hooks fast** - Shouldn't exceed 500ms
3. **Handle errors** - Always have fallback
4. **Log actions** - For observability
5. **Cache proactively** - Before expensive ops
6. **Validate thoroughly** - Catch issues early
7. **Monitor metrics** - Track performance
8. **Document clearly** - For maintenance

## Hook Testing

```javascript
// Test a hook
describe('hookBeforeAgentExecution', () => {
  it('should initialize memory correctly', async () => {
    const context = await hookBeforeAgentExecution(agent, input, {});
    expect(context.memory).toBeDefined();
    expect(context.memory.tokenBudget).toBe(agent.contextWindow);
  });
});
```

## Common Hook Patterns

### Validation Hook
```javascript
async (input) => {
  const schema = getSchema(input.type);
  const validation = validate(input, schema);
  if (!validation.valid) throw new ValidationError(validation.errors);
  return input;
}
```

### Caching Hook
```javascript
async (skillName, result) => {
  const cacheKey = `${skillName}:${hash(result.input)}`;
  await cache.set(cacheKey, result, { ttl: 3600 });
  return result;
}
```

### Metrics Hook
```javascript
async (execution) => {
  sendMetric('agent.execution', {
    duration: execution.duration,
    tokensUsed: execution.tokens,
    success: execution.success
  });
  return execution;
}
```

## Monitoring Hooks

All hooks are monitored via OpenTelemetry:
- Execution time (p50, p95, p99)
- Error rate
- Hook name and phase
- Agent/Skill associated
- Success rate per hook
