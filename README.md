# Unified Agent Platform

Enterprise AI agent platform for finance & support operations. Combines multi-agent orchestration, LLM-powered workflows, RAG-based knowledge retrieval, and comprehensive operational controls.

## Overview

The platform provides:

- **Multi-Agent Orchestration**: Central orchestrator agent routes requests to specialized subagents
- **Workflow Engine**: LangChain-style stateful workflows with conditional branching
- **RAG System**: Semantic document search with citations
- **Tool Integration**: MCP adapters for external services
- **Hooks & Rules**: Pre/post-processing, guardrails, validation
- **Observability**: Logging, metrics, audit trails

## Architecture

```
User Layer (Chat/API/Batch)
        ↓
API Gateway + Auth + Rate Limiting
        ↓
Orchestrator Agent (Router + State Management)
├─ Policy Agent (Policy lookup, coverage validation)
├─ Claims Agent (Extraction, validation, estimation)
├─ Payments Agent (Processing, reconciliation)
└─ RAG Agent (Knowledge search, QA)
        ↓
Workflow Engine (LangChain Graph)
        ↓
Services
├─ RAG Layer (Embeddings, Vector Store)
├─ Rules Engine (Validation, Guardrails)
├─ MCP Adapters (External tools)
└─ Hooks (Pre/post processing)
        ↓
Storage
├─ PostgreSQL (Claims, Policies, Transactions)
├─ Faiss/Vector DB (Document embeddings)
└─ Audit Store (Logs, Trail)
```

## Quick Start

### 1. Setup

```bash
# Clone or navigate to project
cd unified-agent-platform

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Set your API key
# Edit .env and add ANTHROPIC_API_KEY
```

### 2. Start Server

```bash
# Development
npm run dev

# Production
npm start
```

Server runs on `http://localhost:3000`

### 3. Test Endpoints

```bash
# Health check
curl http://localhost:3000/health

# Chat
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What does my policy cover?",
    "sessionId": "session-123",
    "userId": "user-456"
  }'

# Submit claim
curl -X POST http://localhost:3000/claim/submit \
  -H "Content-Type: application/json" \
  -d '{
    "claimData": {
      "claimType": "medical",
      "claimAmount": 5000,
      "description": "Emergency room visit"
    },
    "supportingDocs": []
  }'
```

## Features

### Multi-Agent System

- **Orchestrator Agent**: Central routing and state management
- **Policy Agent**: Policy lookup and coverage validation
- **Claims Agent**: Claim extraction, validation, estimation
- **Payments Agent**: Payment processing and reconciliation
- **RAG Agent**: Document Q&A with citations

### Workflow Execution

Defined workflows in `src/workflows/engine.js`:

- `claim-processing`: End-to-end claim handling
- `payment-reconciliation`: Automated payment verification
- `document-review`: Document indexing and extraction

### RAG (Retrieval-Augmented Generation)

- Ingest documents (PDF, HTML, text, markdown)
- Automatic chunking and embedding
- Semantic search with citations
- Source tracking

### Tool Definitions

The orchestrator exposes these tools to Claude:

- `lookup_policy`: Policy details and coverage
- `validate_claim`: Claim validation against policy
- `estimate_refund`: Calculate refund amount
- `process_payment`: Submit payment request
- `search_knowledge`: RAG-based document search
- `escalate_case`: Escalate to human review

### Hooks & Lifecycle Events

Pre-processing hooks:
- `before-tool-execution`: Validate/enrich tool inputs
- `before-claim-submission`: Sanitize and normalize data

Post-processing hooks:
- `after-tool-execution`: Log metrics, trigger side effects
- `after-claim-decision`: Send notifications, update queues

### Configuration

Environment variables in `.env`:

```
NODE_ENV=development
PORT=3000
ANTHROPIC_API_KEY=...
CLAUDE_MODEL=claude-3-5-sonnet-20241022

DB_HOST=localhost
DB_PORT=5432
DB_NAME=unified_agent_db

FAISS_INDEX_PATH=./data/embeddings/index.faiss
RAG_CHUNK_SIZE=1024
RAG_CHUNK_OVERLAP=128
RAG_TOP_K=5

LOG_LEVEL=info
RATE_LIMIT_RPM=1000
MAX_BATCH_SIZE=100
```

## API Endpoints

### Chat
```
POST /chat
- message: string
- sessionId: string
- userId: string
- context: object (optional)

Response: { success, response, sessionId }
```

### Document Upload
```
POST /document/upload
- documentContent: string
- documentType: "pdf" | "html" | "markdown" | "text"
- metadata: object (optional)

Response: { success, documentId }
```

### Claim Submission
```
POST /claim/submit
- claimData: object
- supportingDocs: array (optional)

Response: { success, claimId }
```

### Claim Status
```
GET /claim/:claimId/status

Response: { success, status }
```

### Health
```
GET /health

Response: { status, timestamp, version }
```

## Testing

```bash
# Run all tests
npm test

# Integration tests (hit database)
npm run test:integration

# Performance tests
npm run test:perf

# Linting
npm run lint

# Type checking
npm run type-check
```

## Operations

### Ingesting Documents

```bash
node src/rag/ingester.js --file ./documents/policies.pdf --type pdf
```

### Building Vector Index

```bash
npm run rag:build-index
```

### Database Migrations

```bash
npm run db:migrate
```

### Performance Testing

Using JMeter:
```bash
npm run jmeter
```

Using k6:
```bash
npm run k6:test
```

## Monitoring & Logging

Logs are written to `./logs/`:
- `error.log`: Error-level events
- `combined.log`: All events

Log level controlled by `LOG_LEVEL` env var.

Example log structure:
```json
{
  "timestamp": "2025-07-25T10:30:00Z",
  "level": "info",
  "message": "Chat processing",
  "sessionId": "sess-123",
  "userId": "user-456",
  "service": "unified-agent-platform"
}
```

## Development

### Project Structure

```
src/
├─ server.js                 # Express app
├─ agents/
│  ├─ orchestrator.js       # Main router
│  ├─ policy-agent.js       # Policy lookup
│  ├─ claims-agent.js       # Claims handling
│  ├─ payments-agent.js     # Payment processing
│  └─ rag-agent.js          # RAG operations
├─ workflows/
│  └─ engine.js             # Workflow execution
├─ hooks/
│  └─ lifecycle.js          # Pre/post hooks
├─ rag/
│  ├─ vector-store.js       # Embedding store
│  └─ document-processor.js # Parsing & chunking
├─ storage/
│  └─ database.js           # Data persistence
├─ state/
│  └─ manager.js            # State management
├─ middleware/
│  └─ index.js              # Auth, rate limit, logging
└─ utils/
   └─ logger.js             # Winston logging
tests/
├─ unit/
├─ integration/
├─ perf/
│  ├─ jmeter-plan.jmx
│  └─ k6-scenario.js
└─ fixtures/
```

### Adding a New Subagent

1. Create `src/agents/new-agent.js`:
```javascript
export class NewAgent {
  async doSomething(input) {
    // Implementation
  }
}
```

2. Register in Orchestrator:
```javascript
import { NewAgent } from './new-agent.js';

this.newAgent = new NewAgent();
```

3. Add tool definition and execution path

### Adding a Workflow

1. Create workflow in `src/workflows/engine.js`:
```javascript
async function myWorkflow(input) {
  // Workflow steps
}

workflows['my-workflow'] = myWorkflow;
```

2. Call from orchestrator or API:
```javascript
await executeWorkflow('my-workflow', { /* input */ });
```

## Deployment

### Docker

```dockerfile
FROM node:18
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src/ src/
CMD ["npm", "start"]
```

### Environment

Production checklist:
- [ ] Set `NODE_ENV=production`
- [ ] Configure real database
- [ ] Set strong `JWT_SECRET`
- [ ] Configure MCP services
- [ ] Set up log aggregation
- [ ] Configure monitoring/alerts
- [ ] Enable auth in middleware
- [ ] Set conservative `RATE_LIMIT_RPM`

## Future Enhancements

- [ ] Real database (PostgreSQL)
- [ ] Real embeddings (OpenAI, Hugging Face)
- [ ] Faiss vector store
- [ ] WebSocket support for real-time updates
- [ ] Admin dashboard
- [ ] User authentication / JWT
- [ ] Fine-tuned models per domain
- [ ] A/B testing framework
- [ ] Advanced analytics

## Support

For issues or questions, refer to:
- Architecture docs: `ARCHITECTURE.md`
- API reference: `API.md`
- Deployment guide: `DEPLOYMENT.md`
