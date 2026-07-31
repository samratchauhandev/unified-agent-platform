# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Quick Start Commands

### Development Setup
```bash
npm install
cp .env.example .env
# Configure API keys: ANTHROPIC_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY
npm run dev
```

### Common Commands
- **Start server in dev**: `npm run dev` (port 3000)
- **Health check**: `curl http://localhost:3000/health`
- **Chat endpoint**:
  ```bash
  curl -X POST http://localhost:3000/chat \
    -H "Content-Type: application/json" \
    -d '{"message":"hello","sessionId":"s1","userId":"u1"}'
  ```
- **Upload document**: `curl -X POST http://localhost:3000/document/upload -H "Content-Type: application/json" -d '{"content":"...","fileName":"doc.txt","fileType":"text","sessionId":"s1"}'`
- **Observability**: `npm run observability` (starts Jaeger, Prometheus, Grafana)
- **Tests**: `npm test` (currently echoes jest placeholder)
- **Lint/Type-check**: `npm run lint` and `npm run type-check` (currently unconfigured)

## Architecture Overview

### Core System Design
The platform has two main conversation flows:

**Flow 1: Chat with RAG (Current Primary)**
- User sends message → `/chat` endpoint
- Server searches knowledge base for documents matching the session
- Uses Groq, OpenRouter, or Anthropic API (via `src/utils/groq-client.js`, `openrouter-client.js`)
- Generates response with document context if available
- Saves to `src/state/manager.js` (in-memory conversation history)
- **Note**: Agentic loop (`OrchestratorAgent`) is defined but not actively used in the main chat flow

**Flow 2: Document Management**
- `/document/upload`: Stores documents in `knowledgeBaseManager` per sessionId
- `/documents/:sessionId`: Retrieves documents for a session
- `/document/:documentId`: Delete document
- Uses `src/rag/knowledge-base.js` to manage uploads and searches
- Documents chunked via `src/rag/document-processor.js`
- Stored in in-memory `vectorStore` with mock embeddings (not real ML embeddings)

### Key Modules

#### Chat Endpoint (`src/server.js:73-164`)
- Entry point for chat interactions
- Determines if user has documents in knowledge base
- Constructs system prompt with document context or fallback message
- Calls LLM (Groq preferred, falls back to OpenRouter or Anthropic)
- Returns response text

#### Orchestrator Agent (`src/agents/orchestrator.js`)
- **Role**: Unused in current chat flow; designed for domain-specific workflows
- **Defines 6 tools**: `lookup_policy`, `validate_claim`, `estimate_refund`, `process_payment`, `search_knowledge`, `escalate_case`
- **Subagents**: PolicyAgent, ClaimsAgent, PaymentsAgent, RAGAgent (all instantiated but not actively called in current flow)
- Available for future agentic workflows

#### RAG System
- **KnowledgeBaseManager** (`src/rag/knowledge-base.js`): Document upload, session-document mapping, search queries
- **DocumentProcessor** (`src/rag/document-processor.js`): Chunks documents, extracts metadata
- **VectorStore** (`src/rag/vector-store.js`): In-memory storage with mock similarity scoring (not real embeddings)
- **Limitation**: Mock embeddings — replace with real ML model for production semantic search

#### Client Selection (`src/agents/orchestrator.js:11-24`)
- Priority: Groq > OpenRouter > Anthropic
- Groq is preferred: `USE_GROQ=true` + `GROQ_API_KEY` enables it
- Falls back to OpenRouter if available
- Uses Anthropic SDK if neither Groq nor OpenRouter configured
- Models: Groq=`mixtral-8x7b-32768`, OpenRouter=`anthropic/claude-sonnet-5`, Anthropic=`claude-3-5-sonnet-20241022`

#### State Manager (`src/state/manager.js`)
- Stores conversation history by sessionId
- Stores claim state (for future workflows)
- In-memory maps (not persisted to disk)
- No database configured currently

#### Middleware (`src/middleware/index.js`)
- Auth: Mock JWT check (disabled by default)
- Rate-limiting: Token bucket per user (controlled by `RATE_LIMIT_RPM`)
- Request logging

### Data Flows

**Chat Flow** (current, active):
1. POST `/chat` with `{message, sessionId, userId}` → `src/server.js:73`
2. Check if session has documents via `knowledgeBaseManager.hasDocuments(sessionId)`
3. **GUARDRAIL MODE**: If documents exist:
   - Search documents with `knowledgeBaseManager.searchDocuments(message, sessionId, topK=5)`
   - **If documents found**: Include document context in system prompt with strict instruction to ONLY use provided documents
   - **If NO matching documents**: Generate system prompt that REFUSES to answer and asks user to ask about document topics instead
4. **NO GUARDRAIL**: If no documents:
   - Use general assistant mode (can answer any question)
5. Call LLM (Groq/OpenRouter/Anthropic) with system prompt + user message
6. Return response text with `knowledgeBaseMode` flag indicating if guardrails were active
7. Response includes: `mode: 'knowledge-base-only'|'general-chat'`, `documentsUsed`, `documentNames`

**Document Upload Flow**:
1. POST `/document/upload` with `{content, fileName, fileType, sessionId}` → `src/server.js:167`
2. Call `knowledgeBaseManager.uploadDocument({...})`
3. DocumentProcessor chunks content (default 1024-char chunks)
4. VectorStore embeds chunks (mock similarity — not real ML embeddings)
5. Store mapping: sessionId → documentIds
6. Return documentId

**Query Flow**:
1. User message in `/chat`
2. If session has documents: search knowledge base with user message as query
3. VectorStore returns topK matches based on mock similarity (string overlap)
4. Include matched document content in system prompt
5. LLM responds with context from documents

### Configuration

Key environment variables (see `.env.example`):
- **Runtime**: `NODE_ENV=development`, `PORT=3000`, `LOG_LEVEL=info`, `LOG_FILE=./logs/agent.log`
- **LLM Client** (pick one):
  - Groq: `USE_GROQ=true`, `GROQ_API_KEY=...`, `GROQ_MODEL=llama-3.1-8b-instant` (default if set)
  - OpenRouter: `USE_OPENROUTER=true`, `OPENROUTER_API_KEY=...`, `OPENROUTER_MODEL=anthropic/claude-sonnet-5`
  - Anthropic: `ANTHROPIC_API_KEY=...`, `CLAUDE_MODEL=claude-3-5-sonnet-20241022` (fallback)
- **RAG**: `RAG_CHUNK_SIZE=1024`, `RAG_CHUNK_OVERLAP=128`, `RAG_TOP_K=5`
- **Database** (not currently used): `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- **Security**: `JWT_SECRET`, `RATE_LIMIT_RPM=1000`, `MAX_BATCH_SIZE=100`
- **OpenTelemetry**: `MCP_ENABLED=true`, `MCP_TIMEOUT=5000`

## Common Implementation Patterns

### Adding a Chat Feature
The chat flow is simple — no tools or workflows. To extend it:
1. Modify `/chat` endpoint in `src/server.js:73` to detect your feature
2. Update system prompt construction (`src/server.js:88-112`) to include context
3. Call LLM directly via `axios.post()` to Groq/OpenRouter/Anthropic
4. Return response

Example: To add user preferences to the system prompt:
```javascript
// In src/server.js around line 88
const userPrefs = await loadUserPrefs(userId);
systemPrompt = `${basePrompt}\n\nUser preferences: ${userPrefs}`;
```

### Adding a Document Feature
1. Document upload: add logic in `src/rag/knowledge-base.js:uploadDocument()`
2. Document search: update `searchDocuments()` to filter by metadata
3. Document lifecycle: use `deleteDocument()` and `getSessionDocuments()`

### Leveraging the Orchestrator (Currently Unused, Future-Ready)
The `OrchestratorAgent` is fully defined but not called in the chat flow. To activate agentic workflows:
1. Call `orchestrator.process({message, sessionId, userId})` instead of direct LLM call
2. Let the agent loop: Claude → tool selection → subagent execution → result → Claude
3. This trades latency for reasoning capability (useful for complex logic)

### Observability Integration
OpenTelemetry is configured in `src/utils/otel-setup.js` with auto-instrumentation for Express, HTTP, and FS. Traces export to `http://localhost:4318/v1/traces` (requires Jaeger running via `npm run observability`). No code changes needed — instrumentation is automatic.

### Testing (Currently Unconfigured)
- `npm test` and `npm run lint`/`npm run type-check` are placeholders
- No test framework is currently installed
- To add tests: install Jest, configure in `package.json`, and update scripts

## Key Design Choices

### Direct LLM Calls, Not Agentic Loop
Current `/chat` flow calls the LLM once with document context, not a tool-using loop. This is simpler but less flexible. The `OrchestratorAgent` exists for domain-specific reasoning when needed.

### In-Memory Storage Only
No database configured. `stateManager` stores conversation history and claim state in memory (lost on server restart). Designed for local dev; PostgreSQL swap is documented in the in-memory `Database` class structure.

### Mock Embeddings
`VectorStore` uses string-overlap similarity, not real ML embeddings. Enables fast dev without CPU overhead. Real embeddings (Faiss, Pinecone, etc.) are a production upgrade path.

### Client Priority: Groq > OpenRouter > Anthropic
The system selects which LLM client to use in `src/agents/orchestrator.js:11-24`. Groq is preferred for cost and speed. Fallback chain ensures it works with any configured API keys.

## File Organization

```
src/
├─ server.js                     Express app + main `/chat`, `/document/*`, `/claim/*` routes
├─ agents/
│  ├─ orchestrator.js           Agentic loop with tool definitions (currently unused in chat)
│  ├─ policy-agent.js           Policy lookup logic (stub)
│  ├─ claims-agent.js           Claims validation (stub)
│  ├─ payments-agent.js         Payment processing (stub)
│  ├─ rag-agent.js              RAG operations (stub)
│  ├─ be-agent.js, fe-agent.js  Specialized agents (admin features)
│  └─ p3-triage-agent.js        P3 triage logic
├─ rag/
│  ├─ knowledge-base.js         Document upload/search management (active)
│  ├─ vector-store.js           Mock embedding store (in-memory)
│  └─ document-processor.js     Document chunking
├─ state/
│  └─ manager.js                Conversation history & claim state (in-memory)
├─ utils/
│  ├─ logger.js                 Winston logger (JSON to file + stdout)
│  ├─ otel-setup.js             OpenTelemetry auto-instrumentation
│  ├─ groq-client.js            Groq API wrapper
│  └─ openrouter-client.js      OpenRouter API wrapper
├─ middleware/
│  ├─ index.js                  Auth middleware (mock JWT) + rate limiting
│  └─ ... (auth, admin middleware)
├─ routes/
│  ├─ unified-auth-routes.js    Auth endpoints (/api/auth/register, /login, etc.)
│  └─ unified-admin-routes.js   Admin endpoints (/api/admin/*)
├─ hooks/
│  └─ lifecycle.js              Pre/post-processing hooks (setup defined)
├─ workflows/
│  └─ engine.js                 Workflow definitions (defined but not called)
├─ auth/                        Auth logic (password hashing, token generation)
├─ admin/                       Admin features (user management, settings)
├─ config/                      Configuration module
└─ storage/
   └─ database.js               In-memory storage (stub for PostgreSQL swap)
```

## Common Issues & Solutions

### "Chat returns empty response"
- Check that `GROQ_API_KEY` or `OPENROUTER_API_KEY` or `ANTHROPIC_API_KEY` is set in `.env`
- If using Groq but `USE_GROQ=true` not set, it falls back to OpenRouter then Anthropic
- Check `logs/agent.log` for API errors

### "Documents not being found in search"
- Ensure documents are uploaded with the same `sessionId` as the chat request
- Check `knowledgeBaseManager.hasDocuments(sessionId)` returns true
- Verify mock similarity scoring in `VectorStore.search()` is sufficiently loose
- Current similarity is string overlap — may not catch semantic matches

### "Rate limiting blocking requests"
- Check `RATE_LIMIT_RPM` in `.env` (default 1000 requests/min per user)
- Rate limiter is per `userId` from auth middleware
- Bypass by disabling auth middleware if developing

### "Observability not showing traces"
- Ensure OpenTelemetry stack is running: `npm run observability:up`
- Check Jaeger UI at `http://localhost:16686`
- Verify `MCP_ENABLED=true` in `.env`

## Production Considerations

- **Database**: Replace in-memory `stateManager` with PostgreSQL connection (code stub exists)
- **Embeddings**: Replace mock VectorStore with Faiss or Pinecone for real semantic search
- **LLM**: Choose production-grade model (Groq for cost, Anthropic for capability)
- **Authentication**: Enable JWT validation in `src/middleware/index.js` (currently disabled)
- **Logging**: Set up log aggregation (currently Winston JSON to file)

## Documentation References

- **QUICKSTART.md**: 5-minute setup guide
- **PROJECT_SUMMARY.md**: High-level overview
- **ARCHITECTURE.md**: Deep dive into design decisions
- **API.md**: Endpoint reference
- **CAPABILITIES.md**: Feature matrix
- **DEPLOYMENT.md**: Docker, Kubernetes, AWS configurations
