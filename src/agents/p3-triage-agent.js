// P3 Triage Agent - Quality Review & Escalation
// Tier-3 Agent that reviews outputs from other agents
import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../utils/logger.js';

const client = new Anthropic();

export class P3TriageAgent {
  constructor() {
    this.name = 'P3 Triage Agent';
    this.id = 'p3-triage-001';
    this.model = 'claude-3-5-sonnet-20241022';
    this.contextWindow = 40000; // Smaller context for triage
    this.skills = [
      'skill_review_agent_work',
      'skill_generate_quality_report',
      'skill_identify_escalation_issues',
      'skill_suggest_improvements'
    ];
    this.triageBuffer = [];
    this.maxTriageItems = 5;
  }

  async reviewAgentOutputs(agentOutputs, context = {}) {
    const traceId = context.traceId || `triage-${Date.now()}`;

    logger.info('P3 Triage: Reviewing agent outputs', {
      traceId,
      agentCount: Object.keys(agentOutputs).length,
      outputTypes: Object.keys(agentOutputs).map(k => agentOutputs[k].agent)
    });

    try {
      // Build comprehensive review prompt
      const reviewPrompt = this._buildReviewPrompt(agentOutputs, context);

      // Call Claude for triage review
      const response = await client.messages.create({
        model: this.model,
        max_tokens: 3000,
        system: this._buildTriageSystemPrompt(),
        messages: [
          { role: 'user', content: reviewPrompt }
        ]
      });

      // Parse triage results
      const triageResult = this._parseTriageResponse(response, agentOutputs, traceId);

      // Store in buffer
      this.triageBuffer.push({
        timestamp: Date.now(),
        traceId,
        review: triageResult
      });
      this._trimTriageBuffer();

      // Generate comprehensive report
      const report = this._generateQualityReport(triageResult, agentOutputs, traceId);

      return {
        success: true,
        traceId,
        triage: triageResult,
        report,
        recommendations: this._getRecommendations(triageResult),
        escalations: this._identifyEscalations(triageResult)
      };

    } catch (error) {
      logger.error('P3 Triage error', {
        error: error.message,
        traceId,
        stack: error.stack
      });

      return {
        success: false,
        error: error.message,
        traceId
      };
    }
  }

  _buildReviewPrompt(agentOutputs, context) {
    const outputSummaries = Object.entries(agentOutputs).map(([key, output]) => {
      return `
Agent: ${output.agent}
Success: ${output.success}
Result Length: ${output.result?.content?.length || 0} chars
Output Type: ${output.result?.type}
Content Preview: ${output.result?.content?.substring(0, 200)}...
`;
    }).join('\n---\n');

    return `You are reviewing outputs from multiple AI agents in a production system.

AGENT OUTPUTS TO REVIEW:
${outputSummaries}

CONTEXT:
- Request Type: ${context.type || 'unknown'}
- User: ${context.user || 'system'}
- Priority: ${context.priority || 'normal'}

REVIEW TASKS:
1. Quality Assessment: Rate each output's quality (1-10)
2. Consistency Check: Are outputs consistent with each other?
3. Error Detection: Identify any errors or issues
4. Coverage: Are all required aspects covered?
5. Risk Assessment: Identify any high-risk issues
6. Recommendations: Suggest improvements

Respond in JSON format with:
{
  "quality_score": <1-10>,
  "quality_breakdown": {<agent>: <score>},
  "consistency": "high|medium|low",
  "errors": [<error descriptions>],
  "coverage": "complete|partial|incomplete",
  "risk_level": "low|medium|high|critical",
  "specific_issues": [<issues>],
  "improvements": [<suggestions>],
  "escalation_needed": false,
  "escalation_reason": ""
}`;
  }

  _buildTriageSystemPrompt() {
    return `You are a Quality Assurance (P3) Triage Agent responsible for:

1. QUALITY REVIEW
   - Assess output quality against standards
   - Check for accuracy and completeness
   - Verify consistency across agents

2. ERROR DETECTION
   - Identify logical errors
   - Spot formatting issues
   - Find security concerns

3. RISK ASSESSMENT
   - Flag high-risk issues
   - Identify edge cases not handled
   - Assess impact if deployed

4. RECOMMENDATIONS
   - Suggest specific improvements
   - Identify best practices not followed
   - Recommend optimizations

5. ESCALATION ROUTING
   - Identify when human review needed
   - Flag critical issues
   - Prioritize escalations

Your role is to ensure only high-quality outputs proceed.
Be thorough, fair, and constructive in feedback.`;
  }

  _parseTriageResponse(response, agentOutputs, traceId) {
    const textBlock = response.content.find(b => b.type === 'text');

    if (!textBlock) {
      logger.warn('P3 Triage: No text response', { traceId });
      return { error: 'No triage response generated' };
    }

    try {
      // Extract JSON from response
      const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        logger.warn('P3 Triage: No JSON in response', { traceId });
        return { rawResponse: textBlock.text };
      }

      const triageData = JSON.parse(jsonMatch[0]);

      return {
        timestamp: Date.now(),
        quality_score: triageData.quality_score,
        quality_breakdown: triageData.quality_breakdown,
        consistency: triageData.consistency,
        errors: triageData.errors || [],
        coverage: triageData.coverage,
        risk_level: triageData.risk_level,
        issues: triageData.specific_issues || [],
        improvements: triageData.improvements || [],
        escalation_needed: triageData.escalation_needed,
        escalation_reason: triageData.escalation_reason,
        agents_reviewed: Object.keys(agentOutputs).length
      };
    } catch (error) {
      logger.error('P3 Triage: Failed to parse response', {
        error: error.message,
        traceId
      });

      return {
        error: 'Failed to parse triage response',
        rawResponse: textBlock.text
      };
    }
  }

  _generateQualityReport(triageResult, agentOutputs, traceId) {
    const report = {
      timestamp: new Date().toISOString(),
      traceId,
      summary: {
        overall_quality: triageResult.quality_score ? `${triageResult.quality_score}/10` : 'unrated',
        consistency: triageResult.consistency,
        coverage: triageResult.coverage,
        risk_level: triageResult.risk_level
      },
      agents_reviewed: triageResult.agents_reviewed,
      detailed_scores: triageResult.quality_breakdown || {},
      identified_issues: triageResult.issues || [],
      errors_found: triageResult.errors || [],
      improvement_suggestions: triageResult.improvements || [],
      escalation: {
        needed: triageResult.escalation_needed,
        reason: triageResult.escalation_reason
      },
      recommendation: this._getOverallRecommendation(triageResult),
      next_steps: this._getNextSteps(triageResult)
    };

    return report;
  }

  _getRecommendations(triageResult) {
    const recommendations = [];

    if (triageResult.quality_score < 7) {
      recommendations.push({
        priority: 'high',
        action: 'Improve output quality',
        details: triageResult.improvements
      });
    }

    if (triageResult.consistency === 'low') {
      recommendations.push({
        priority: 'high',
        action: 'Ensure inter-agent consistency',
        details: 'Outputs from different agents conflict or contradict'
      });
    }

    if (triageResult.coverage === 'incomplete') {
      recommendations.push({
        priority: 'medium',
        action: 'Complete coverage',
        details: 'Some required aspects not addressed'
      });
    }

    if (triageResult.errors && triageResult.errors.length > 0) {
      recommendations.push({
        priority: 'high',
        action: 'Fix identified errors',
        details: triageResult.errors
      });
    }

    return recommendations;
  }

  _identifyEscalations(triageResult) {
    const escalations = [];

    if (triageResult.escalation_needed) {
      escalations.push({
        type: 'quality_issue',
        severity: triageResult.risk_level,
        description: triageResult.escalation_reason,
        timestamp: new Date().toISOString()
      });
    }

    if (triageResult.risk_level === 'critical') {
      escalations.push({
        type: 'critical_risk',
        severity: 'critical',
        description: 'Critical issues detected',
        timestamp: new Date().toISOString()
      });
    }

    return escalations;
  }

  _getOverallRecommendation(triageResult) {
    if (triageResult.error) {
      return 'ERROR: Unable to complete review';
    }

    if (triageResult.risk_level === 'critical') {
      return 'DO NOT DEPLOY - Critical issues found';
    }

    if (triageResult.risk_level === 'high') {
      return 'ESCALATE - High-risk issues require review';
    }

    if (triageResult.quality_score >= 8 && triageResult.consistency === 'high') {
      return 'APPROVE - Ready for deployment';
    }

    if (triageResult.quality_score >= 7) {
      return 'CONDITIONAL - Address minor issues then deploy';
    }

    return 'REVIEW - Quality below threshold';
  }

  _getNextSteps(triageResult) {
    const steps = [];

    if (triageResult.issues && triageResult.issues.length > 0) {
      steps.push('1. Fix identified issues');
    }

    if (triageResult.improvements && triageResult.improvements.length > 0) {
      steps.push('2. Implement recommended improvements');
    }

    if (triageResult.risk_level === 'critical' || triageResult.escalation_needed) {
      steps.push('3. Escalate to human review');
    }

    steps.push('4. Re-run triage validation');
    steps.push('5. Deploy if all issues resolved');

    return steps;
  }

  _trimTriageBuffer() {
    if (this.triageBuffer.length > this.maxTriageItems) {
      this.triageBuffer = this.triageBuffer.slice(-this.maxTriageItems);
    }
  }

  getTriageHistory() {
    return {
      history_items: this.triageBuffer.length,
      recent: this.triageBuffer.map(item => ({
        timestamp: item.timestamp,
        traceId: item.traceId,
        quality_score: item.review.quality_score
      }))
    };
  }

  getStats() {
    return {
      agent: this.name,
      id: this.id,
      contextWindow: this.contextWindow,
      skills: this.skills,
      triage_history: this.getTriageHistory()
    };
  }
}
