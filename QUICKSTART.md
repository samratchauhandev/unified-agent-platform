# Quick Start Guide

Get the unified agent platform running in 5 minutes.

## 1. Install Dependencies

```bash
cd unified-agent-platform
npm install
```

## 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your Anthropic API key:
```
ANTHROPIC_API_KEY=sk-ant-...
```

## 3. Start Server

```bash
npm run dev
```

You should see:
```
Starting server on port 3000
```

## 4. Test It Works

In another terminal:

```bash
# Health check
curl http://localhost:3000/health

# Chat with the agent
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What policies do you offer?",
    "sessionId": "test-1",
    "userId": "user-1"
  }'
```

## 5. Submit a Test Claim

```bash
curl -X POST http://localhost:3000/claim/submit \
  -H "Content-Type: application/json" \
  -d '{
    "claimData": {
      "claimType": "medical",
      "claimAmount": 5000,
      "description": "Emergency room visit",
      "incidentDate": "2025-07-20T14:30:00Z",
      "claimantName": "Jane Smith"
    }
  }'
```

Response:
```json
{
  "success": true,
  "claimId": "CLM-1721900400000"
}
```

## 6. Check Claim Status

```bash
curl http://localhost:3000/claim/CLM-1721900400000/status
```

## Next Steps

### Explore the Architecture

```bash
# Read architecture overview
cat ARCHITECTURE.md

# Review API endpoints
cat API.md

# Check deployment options
cat DEPLOYMENT.md
```

### Run Tests

```bash
# Unit tests
npm test

# Integration tests
npm run test:integration

# Performance tests (requires k6)
npm run k6:test
```

### Enable Logging

Change `LOG_LEVEL` in `.env`:
```
LOG_LEVEL=debug
```

Then check logs:
```bash
tail -f logs/combined.log
```

### Upload Documents

```bash
curl -X POST http://localhost:3000/document/upload \
  -H "Content-Type: application/json" \
  -d '{
    "documentContent": "This policy covers medical, dental, and vision...",
    "documentType": "text",
    "metadata": {
      "source": "policy-manual",
      "title": "Coverage Details"
    }
  }'
```

### Multi-Turn Conversation

```bash
# Turn 1: Ask about policy
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What does my policy cover?",
    "sessionId": "session-demo",
    "userId": "user-demo"
  }'

# Turn 2: Follow-up (same session)
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What about dental?",
    "sessionId": "session-demo",
    "userId": "user-demo"
  }'
```

## Project Structure

```
unified-agent-platform/
├─ src/
│  ├─ server.js              ← Express server
│  ├─ agents/
│  │  ├─ orchestrator.js     ← Main router
│  │  ├─ policy-agent.js
│  │  ├─ claims-agent.js
│  │  ├─ payments-agent.js
│  │  └─ rag-agent.js
│  ├─ workflows/
│  │  └─ engine.js           ← Workflow execution
│  ├─ hooks/
│  │  └─ lifecycle.js        ← Pre/post hooks
│  ├─ rag/
│  │  ├─ vector-store.js
│  │  └─ document-processor.js
│  ├─ storage/
│  │  └─ database.js         ← Mock DB
│  ├─ state/
│  │  └─ manager.js
│  ├─ middleware/
│  │  └─ index.js
│  └─ utils/
│     └─ logger.js
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  └─ perf/
├─ README.md
├─ ARCHITECTURE.md
├─ API.md
├─ DEPLOYMENT.md
├─ CAPABILITIES.md
├─ .env.example
├─ package.json
└─ tsconfig.json
```

## Common Commands

```bash
# Development
npm run dev

# Production
npm start

# Testing
npm test
npm run test:integration
npm run test:perf

# Code quality
npm run lint
npm run type-check

# RAG operations
npm run rag:ingest
npm run rag:build-index

# Database
npm run db:migrate

# Configuration
npm run config:validate
```

## Environment Variables Quick Reference

```bash
# Required
ANTHROPIC_API_KEY=your_key

# Optional - defaults provided
PORT=3000
NODE_ENV=development
LOG_LEVEL=info
CLAUDE_MODEL=claude-3-5-sonnet-20241022
```

## Troubleshooting

### Port 3000 already in use?
```bash
PORT=3001 npm run dev
```

### API Key not working?
```bash
echo $ANTHROPIC_API_KEY  # Verify it's set
```

### Tests failing?
```bash
npm install  # Reinstall dependencies
npm test -- --verbose  # Get detailed output
```

### SEE LOGS?
```bash
tail -f logs/combined.log
```

## What's Next?

1. **Deploy**: See `DEPLOYMENT.md` for Docker/Kubernetes/AWS
2. **Customize**: Add your own agents, workflows, and tools
3. **Integrate**: Connect to real payment APIs and databases
4. **Monitor**: Set up CloudWatch/DataDog/New Relic logging
5. **Scale**: Load test and optimize for production

## Features Not Yet Implemented

These are placeholders ready for your implementation:

- Real PostgreSQL (currently in-memory)
- Real vector embeddings (currently mock similarity)
- JWT authentication (currently mock)
- WebSocket support for real-time updates
- Admin dashboard
- Payment API integration (structure is there)
- SMS/Email notifications

## Getting Help

- **Architecture questions**: See `ARCHITECTURE.md`
- **API questions**: See `API.md`
- **Deployment issues**: See `DEPLOYMENT.md`
- **What can it do?**: See `CAPABILITIES.md`

---

**You're ready! Start with `npm run dev` and explore.**
