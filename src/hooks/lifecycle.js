import { logger } from '../utils/logger.js';

export function setupHooks() {
  logger.info('Setting up hooks');

  // Pre-processing hooks
  if (process.env.PRE_PROCESS_HOOKS === 'true') {
    registerHook('before-tool-execution', beforeToolExecution);
    registerHook('before-claim-submission', beforeClaimSubmission);
  }

  // Post-processing hooks
  if (process.env.POST_PROCESS_HOOKS === 'true') {
    registerHook('after-tool-execution', afterToolExecution);
    registerHook('after-claim-decision', afterClaimDecision);
  }

  logger.info('Hooks initialized');
}

const hooks = new Map();

export function registerHook(name, handler) {
  if (!hooks.has(name)) {
    hooks.set(name, []);
  }
  hooks.get(name).push(handler);
  logger.info('Hook registered', { name });
}

export async function fireHook(name, context) {
  const handlers = hooks.get(name) || [];

  for (const handler of handlers) {
    try {
      await handler(context);
    } catch (error) {
      logger.error('Hook execution error', { name, error: error.message });
    }
  }
}

async function beforeToolExecution(context) {
  const { toolName, toolInput } = context;

  logger.info('Pre-processing tool call', { toolName });

  // Example: Validate tool inputs
  if (toolName === 'process_payment' && toolInput.amount > 100000) {
    logger.warn('Large payment detected', { amount: toolInput.amount });
  }

  // Example: Enrich context
  context.executedAt = new Date();
}

async function beforeClaimSubmission(context) {
  const { claimData } = context;

  logger.info('Pre-processing claim submission');

  // Sanitize sensitive data
  if (claimData.ssn) {
    claimData.ssn = claimData.ssn.slice(-4).padStart(9, '*');
  }

  // Normalize data
  claimData.claimAmount = parseFloat(claimData.claimAmount);
}

async function afterToolExecution(context) {
  const { toolName, result, duration } = context;

  logger.info('Post-processing tool result', { toolName, duration });

  // Example: Log metrics
  if (duration > 5000) {
    logger.warn('Slow tool execution', { toolName, duration });
  }

  // Example: Trigger side effects
  if (toolName === 'process_payment' && result.success) {
    // Send confirmation email, etc.
  }
}

async function afterClaimDecision(context) {
  const { claimId, decision, action } = context;

  logger.info('Post-processing claim decision', { claimId, action });

  // Example: Send notifications
  if (action === 'APPROVED') {
    // Send approval email to claimant
    // Send admin notification
  }

  if (action === 'ESCALATE') {
    // Assign to review queue
    // Send to senior reviewer
  }
}
