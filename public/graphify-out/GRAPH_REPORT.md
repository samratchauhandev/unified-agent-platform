# Graph Report - .  (2026-07-25)

## Corpus Check
- 110 files · ~103,422 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 347 nodes · 563 edges · 21 communities (11 shown, 10 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Chat & RAG Engine
- Authentication System
- Route Handlers
- State Management
- Admin Controllers
- Agent Framework
- Storage & Database
- Utilities & Logging
- Workflow Orchestration
- Middleware & Hooks
- Payment Processing
- Knowledge Base
- Document Processing
- Vector Store
- Claims Processing
- Policy Agent
- Auth Middleware
- Provisioning Files
- Triage Agent
- Test Suite

## God Nodes (most connected - your core abstractions)
1. `logger` - 28 edges
2. `UnifiedAuthService` - 19 edges
3. `compilerOptions` - 17 edges
4. `P3TriageAgent` - 14 edges
5. `UnifiedAuthController` - 13 edges
6. `scripts` - 12 edges
7. `OrchestratorAgent` - 12 edges
8. `JWTManager` - 11 edges
9. `MonitoringController` - 10 edges
10. `BackendAgent` - 10 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Import Cycles
- None detected.

## Communities (21 total, 10 thin omitted)

### Community 0 - "Chat & RAG Engine"
Cohesion: 0.05
Nodes (43): @anthropic-ai/sdk, axios, bcrypt, dotenv, express, jsonwebtoken, jszip, @opentelemetry/api (+35 more)

### Community 1 - "Authentication System"
Cohesion: 0.10
Nodes (11): UnifiedAuthController, adminOnly(), auditOperation(), authenticateToken(), authorize(), ownsResource(), rateLimitByUser(), requirePermission() (+3 more)

### Community 2 - "Route Handlers"
Cohesion: 0.12
Nodes (19): client, client, client, PolicyAgent, documentProcessor, knowledgeBase, storage, vectorStore (+11 more)

### Community 3 - "State Management"
Cohesion: 0.09
Nodes (13): AuthController, SESSIONS_DB, USERS_DB, adminOnly(), authenticateToken(), JWTManager, optionalAuth(), AUDIT_LOGS_DB (+5 more)

### Community 4 - "Admin Controllers"
Cohesion: 0.06
Nodes (34): dist, ES2020, node_modules, src/**/*, src/agents/*, src/hooks/*, src/rag/*, src/skills/* (+26 more)

### Community 5 - "Agent Framework"
Cohesion: 0.16
Nodes (10): BackendAgent, client, afterClaimDecision(), afterToolExecution(), beforeClaimSubmission(), beforeToolExecution(), fireHook(), hooks (+2 more)

### Community 6 - "Storage & Database"
Cohesion: 0.11
Nodes (18): description, engines, node, name, scripts, dev, dev:all, lint (+10 more)

### Community 7 - "Utilities & Logging"
Cohesion: 0.14
Nodes (12): authMiddleware(), MAX_REQUESTS_PER_MINUTE, rateLimitMiddleware(), rateLimitStore, knowledgeBaseManager, router, router, app (+4 more)

### Community 9 - "Middleware & Hooks"
Cohesion: 0.15
Nodes (5): MOCK_JMETER_STATUS, MOCK_K8S_STATUS, MOCK_LANGCHAIN_STATUS, MOCK_LANGGRAPH_STATUS, MonitoringController

### Community 16 - "Auth Middleware"
Cohesion: 0.43
Nodes (5): check_port(), NODE_ENV, OTEL_EXPORTER_OTLP_ENDPOINT, start-all.sh script, wait_for_service()

## Knowledge Gaps
- **90 isolated node(s):** `name`, `version`, `description`, `type`, `node` (+85 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logger` connect `Route Handlers` to `Authentication System`, `State Management`, `Agent Framework`, `Utilities & Logging`, `Middleware & Hooks`?**
  _High betweenness centrality (0.151) - this node is a cross-community bridge._
- **Why does `P3TriageAgent` connect `Workflow Orchestration` to `Route Handlers`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Why does `UnifiedAuthService` connect `Authentication System` to `State Management`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _90 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Chat & RAG Engine` be split into smaller, more focused modules?**
  _Cohesion score 0.046511627906976744 - nodes in this community are weakly interconnected._
- **Should `Authentication System` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `Route Handlers` be split into smaller, more focused modules?**
  _Cohesion score 0.12010796221322537 - nodes in this community are weakly interconnected._