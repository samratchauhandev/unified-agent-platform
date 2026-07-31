# Skills Definition - Unified Agent Platform

## Overview
Skills are reusable, encapsulated capabilities that agents can leverage. Each skill is atomic, testable, and composable.

## Frontend Agent Skills

### skill_generate_ui_component
**Description**: Generate React components with Tailwind CSS
**Input**: Component spec (name, props, styling)
**Output**: React TSX code ready to integrate
**Context**: UI generation, component composition
**Dependencies**: React, TypeScript, Tailwind
**Example**:
```json
{
  "skill": "skill_generate_ui_component",
  "input": {
    "name": "ClaimCard",
    "props": ["claimId", "amount", "status"],
    "styling": "cards with gradient"
  }
}
```

### skill_manage_application_state
**Description**: Manage React state with Context API or Redux
**Input**: State structure, actions
**Output**: State management code
**Context**: State management patterns
**Dependencies**: React Context or Redux

### skill_integrate_api_call
**Description**: Create API integration hooks
**Input**: Endpoint URL, method, auth type
**Output**: Custom React hook
**Context**: Data fetching, error handling

### skill_optimize_component_performance
**Description**: Optimize React components for performance
**Input**: Component code, performance metrics
**Output**: Optimized code with memoization, lazy loading

## Backend Agent Skills

### skill_design_api_endpoint
**Description**: Design and implement REST/GraphQL endpoints
**Input**: Endpoint spec, data model, auth
**Output**: Full endpoint implementation
**Context**: API design patterns

### skill_implement_business_logic
**Description**: Implement domain-specific business rules
**Input**: Requirements, rule definitions
**Output**: Validated, testable business logic

### skill_setup_database_schema
**Description**: Design database schema and migrations
**Input**: Entity relationships, constraints
**Output**: Schema definition + migrations

### skill_implement_authentication
**Description**: Add authentication/authorization
**Input**: Auth strategy, user model
**Output**: Auth middleware + tokens

### skill_handle_error_gracefully
**Description**: Implement error handling layers
**Input**: Error types, recovery strategies
**Output**: Error handler + logging

## Policy Agent Skills

### skill_validate_claim
**Description**: Validate claim against policies
**Input**: Claim data, policy rules
**Output**: Validation result with details
**Context**: Policy compliance

### skill_estimate_coverage
**Description**: Calculate coverage amounts
**Input**: Claim type, parameters
**Output**: Coverage estimate with breakdown

### skill_check_policy_limits
**Description**: Verify against policy limits
**Input**: Policy ID, claim amount
**Output**: Boolean + limit details

## Triage Agent (P3) Skills

### skill_review_agent_work
**Description**: Review output from sub-agents
**Input**: Agent output, expected format
**Output**: Review report + issues

### skill_generate_quality_report
**Description**: Generate QA reports
**Input**: Test results, metrics
**Output**: Structured report

### skill_identify_escalation_issues
**Description**: Find issues requiring escalation
**Input**: All agent outputs
**Output**: Escalation list with priority

### skill_suggest_improvements
**Description**: Suggest improvements to outputs
**Input**: Current output, context
**Output**: Improvement suggestions

## RAG Skills

### skill_ingest_document
**Description**: Process and chunk documents
**Input**: Document file, type, metadata
**Output**: Indexed chunks with embeddings

### skill_semantic_search
**Description**: Search documents by meaning
**Input**: Query string, top_k
**Output**: Ranked relevant documents

### skill_generate_citations
**Description**: Create proper citations
**Input**: Document reference, quote
**Output**: Formatted citation

## Cross-Cutting Skills

### skill_log_action
**Description**: Log action for observability
**Input**: Action, metadata
**Output**: Log entry

### skill_measure_performance
**Description**: Measure skill performance
**Input**: Skill name, execution metrics
**Output**: Performance data

### skill_cache_result
**Description**: Cache skill results
**Input**: Skill result, TTL
**Output**: Cached result ID

## Skill Definition Template

```yaml
name: skill_name
agent: frontend | backend | policy | triage
category: API | UI | Business | Quality
description: "Clear description of what this skill does"
input_schema:
  type: object
  properties:
    param1:
      type: string
      description: "Parameter description"
  required: [param1]
output_schema:
  type: object
  properties:
    result:
      type: object
context_size: 5000  # tokens needed
performance_target:
  latency_p99: 500ms  # milliseconds
  success_rate: 99%
dependencies:
  - library1
  - library2
examples:
  - input: "example input"
    output: "example output"
error_handling:
  - error_type: "validation_error"
    recovery: "Return error with details"
```

## Skill Registry

All skills are registered in `src/skills/registry.json` with metadata:
- Name and description
- Input/output schemas
- Agent association
- Performance metrics
- Dependencies

## Skill Execution Pattern

1. **Validation**: Validate input against schema
2. **Resolution**: Load skill from registry
3. **Execution**: Run skill with timeout
4. **Output Validation**: Validate output schema
5. **Caching**: Store result with TTL
6. **Logging**: Log execution metrics
7. **Error Handling**: Graceful fallback

## Best Practices

✅ **Atomic**: Do one thing well  
✅ **Testable**: Has unit tests  
✅ **Documented**: Clear input/output  
✅ **Composable**: Works with other skills  
✅ **Observable**: Logged with metrics  
✅ **Resilient**: Error handling built in  
✅ **Performant**: Knows latency targets  

## Adding New Skills

1. Create skill function in appropriate agent directory
2. Add schema to `SKILLS.md`
3. Register in `src/skills/registry.json`
4. Add unit tests
5. Document with examples
6. Update skill registry listing
