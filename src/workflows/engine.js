import { logger } from '../utils/logger.js';
import { stateManager } from '../state/manager.js';

export async function executeWorkflow(workflowName, input) {
  logger.info('Executing workflow', { workflowName, inputKeys: Object.keys(input) });

  const workflows = {
    'claim-processing': claimProcessingWorkflow,
    'payment-reconciliation': paymentReconciliationWorkflow,
    'document-review': documentReviewWorkflow
  };

  const workflow = workflows[workflowName];

  if (!workflow) {
    throw new Error(`Unknown workflow: ${workflowName}`);
  }

  return await workflow(input);
}

async function claimProcessingWorkflow(input) {
  const { claimId, data, documents, submittedBy } = input;

  logger.info('Claim processing workflow started', { claimId });

  try {
    // Step 1: Extract claim details
    await stateManager.updateClaimState(claimId, {
      status: 'EXTRACTING',
      stage: 'extraction'
    });

    // Step 2: Validate claim
    await stateManager.updateClaimState(claimId, {
      status: 'VALIDATING',
      stage: 'validation'
    });

    // Step 3: Policy validation
    await stateManager.updateClaimState(claimId, {
      status: 'POLICY_CHECK',
      stage: 'policy_validation'
    });

    // Step 4: Estimate refund
    await stateManager.updateClaimState(claimId, {
      status: 'ESTIMATING',
      stage: 'refund_estimation'
    });

    // Step 5: Determine action
    const action = determineClaimAction(data);

    if (action === 'APPROVE') {
      await stateManager.updateClaimState(claimId, {
        status: 'APPROVED',
        stage: 'completed',
        autoApproved: true
      });
    } else if (action === 'ESCALATE') {
      await stateManager.updateClaimState(claimId, {
        status: 'PENDING_REVIEW',
        stage: 'escalation'
      });
    } else {
      await stateManager.updateClaimState(claimId, {
        status: 'REJECTED',
        stage: 'completed'
      });
    }

    logger.info('Claim processing workflow completed', { claimId, action });

    return {
      claimId,
      action,
      nextSteps: getNextSteps(action)
    };
  } catch (error) {
    logger.error('Workflow error', { claimId, error: error.message });

    await stateManager.updateClaimState(claimId, {
      status: 'ERROR',
      error: error.message
    });

    throw error;
  }
}

async function paymentReconciliationWorkflow(input) {
  const { batchId } = input;

  logger.info('Payment reconciliation workflow started', { batchId });

  try {
    // Check pending payments
    // Update statuses
    // Generate report

    return { batchId, status: 'COMPLETED' };
  } catch (error) {
    logger.error('Reconciliation workflow error', { error: error.message });
    throw error;
  }
}

async function documentReviewWorkflow(input) {
  const { documentId, documentType } = input;

  logger.info('Document review workflow started', { documentId });

  try {
    // Index document
    // Extract key information
    // Flag for review if needed

    return { documentId, indexed: true };
  } catch (error) {
    logger.error('Document review workflow error', { error: error.message });
    throw error;
  }
}

function determineClaimAction(claimData) {
  // Simple decision logic - could be enhanced with ML
  if (claimData.claimAmount > 50000) {
    return 'ESCALATE';
  }

  if (claimData.riskFlags?.length > 2) {
    return 'ESCALATE';
  }

  if (claimData.validationPassed === false) {
    return 'REJECT';
  }

  return 'APPROVE';
}

function getNextSteps(action) {
  const steps = {
    APPROVE: ['Process payment', 'Send confirmation to claimant'],
    ESCALATE: ['Assign to senior reviewer', 'Request additional documentation'],
    REJECT: ['Send rejection notice', 'Provide appeal instructions']
  };

  return steps[action] || [];
}
