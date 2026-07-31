# Architecture Guide

## System Design

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      User Layer                             │
│  Chat Interface | API Calls | Batch Processing | Dashboard  │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                   API Gateway                               │
│  Authentication | Rate Limiting | Input Validation         │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│              Orchestrator Agent                             │
│  • Request routing                                          │
│  • Tool selection                                           │
│  • Agent delegation                                         │
│  • Agentic loop (Claude API)                               │
│  • State management                                         │
└──────────┬────────────────────────────┬──────────────────┬──┘
           │                            │                  │
   ┌───────▼────────┐    ┌──────────────▼────────┐  ┌──────▼────┐
   │  Subagents     │    │  Services Layer       │  │ Storage   │
   ├────────────────┤    ├──────────────────────┤  ├───────────┤
   │ Policy Agent   │    │ RAG Layer            │  │ Database  │
   │ Claims Agent   │    │ Workflow Engine      │  │           │
   │ Payments Agent │    │ Rules Engine         │  │ Vector DB │
   │ RAG Agent      │    │ MCP Adapters         │  │           │
   └────────────────┘    │ Hooks & Lifecycle    │  │ Audit Log │
                         └──────────────────────┘  └───────────┘
```

### Component Responsibilities

#### Orchestrator Agent (`src/agents/orchestrator.js`)

**Role**: Central request router and state manager

**Responsibilities**:
- Parse user requests
- Select appropriate tools/agents
- Maintain conversation history
- Execute agentic loop with Claude
- Aggregate tool results
- Maintain session state

**Key Methods**:
- `process(input)`: Main entry point
- `executeTool(name, input)`: Tool dispatcher
- `buildSystemPrompt(context)`: Generate system prompt
- `submitClaim(input)`: Workflow trigger
- `ingestDocument(input)`: RAG ingestion

**State Managed**:
- Conversation history
- Session context
- Workflow state
- Tool execution results

#### Subagents

Each subagent handles a domain:

**Policy Agent**:
- Lookup policy by ID
- Extract policy details
- Validate coverage
- Check limits and exclusions

**Claims Agent**:
- Extract claim details from raw data
- Validate claims against rules
- Estimate refund amounts
- Calculate coverage factors
- Identify risk flags

**Payments Agent**:
- Process payments via external API
- Track transactions
- Reconcile payments
- Handle refunds
- Monitor payment status

**RAG Agent**:
- Ingest documents
- Build embeddings
- Search knowledge base
- Generate cited answers
- Manage document lifecycle

#### State Manager (`src/state/manager.js`)

**Responsibilities**:
- Store conversation history
- Track claim state transitions
- Calculate progress
- Audit trail

**State Stored**:
- Conversation turns (user/assistant)
- Claim stages and status
- Tool execution results
- Workflow progress

#### Workflow Engine (`src/workflows/engine.js`)

**Responsibilities**:
- Execute multi-step processes
- Manage workflow state
- Handle branching logic
- Escalate to human review

**Workflows**:
- Claim Processing: extraction → validation → policy check → estimate → decision
- Payment Reconciliation: fetch pending → check status → update
- Document Review: index → extract → flag

#### RAG System

**Components**:
- `vector-store.js`: Mock vector database (replace with Faiss/Pinecone)
- `document-processor.js`: Parse and chunk documents
- `RAG Agent`: Orchestrates RAG operations

**Flow**:
1. Ingest: document → parse → chunk
2. Embed: chunk → vectorize (mock similarity)
3. Store: chunk + metadata + vector → store
4. Search: query → vectorize → similarity search → topK
5. Answer: search results + query → Claude → cited answer

#### Hooks & Lifecycle

**Pre-processing Hooks**:
- `before-tool-execution`: Validate/enrich inputs
- `before-claim-submission`: Sanitize/normalize data

**Post-processing Hooks**:
- `after-tool-execution`: Log metrics, side effects
- `after-claim-decision`: Notifications, queue updates

**Implementation**:
- Hook registration in `setupHooks()`
- Fire hooks via `fireHook(name, context)`
- Hook handlers are async functions

#### Storage Layer

**Database** (`src/storage/database.js`):
- Mock implementation (replace with PostgreSQL)
- Stores: Policies, Claims, Transactions, Conversations

**Key Collections**:
```javascript
policies: Map<policyId, PolicyData>
claims: Map<claimId, ClaimData>
transactions: Map<transactionId, TransactionData>
conversations: Map<sessionId, ConversationHistory>
```

## Data Flow

### Chat Flow

```
User Message
    ↓
POST /chat (validate, authenticate)
    ↓
Orchestrator.process()
    ├─ Load conversation history
    ├─ Build messages array
    ├─ Create system prompt
    ├─ Call Claude API (agentic loop)
    │  ├─ Claude returns tool use
    │  ├─ Execute tool
    │  ├─ Add tool result to messages
    │  └─ Loop until Claude responds with text
    ├─ Save conversation turn
    └─ Return response to user
```

### Claim Submission Flow

```
POST /claim/submit
    ↓
Orchestrator.submitClaim()
    ├─ Generate claimId
    ├─ Ingest supporting documents
    └─ Execute 'claim-processing' workflow
         ├─ Extract claim details
         ├─ Validate against policy
         ├─ Estimate refund
         ├─ Determine action (APPROVE/ESCALATE/REJECT)
         └─ Update state
    ↓
Return claimId
    ↓
GET /claim/{claimId}/status
    ↓
StateManager.getClaimStatus()
    ├─ Fetch claim state
    ├─ Calculate progress
    └─ Return status
```

### RAG Flow

```
POST /document/upload
    ↓
Orchestrator.ingestDocument()
    ├─ Generate documentId
    └─ Call RAGAgent.ingestDocument()
         ├─ Parse document
         ├─ Chunk text
         ├─ Store chunks in vector store
         └─ Return document count
    ↓
Return documentId

Later: Tool 'search_knowledge'
    ↓
RAGAgent.search(query, topK)
    ├─ Query vector store
    ├─ Retrieve topK results with scores
    ├─ Format with citations
    └─ Return results
```

## Tool Integration

### Tool Definition

Each tool is defined with:
```javascript
{
  name: "tool_name",
  description: "What it does",
  input_schema: {
    type: "object",
    properties: { /* JSON schema */ },
    required: [/* fields */]
  }
}
```

### Tool Execution

1. Claude returns `ToolUseBlock`
2. Orchestrator extracts tool name and input
3. Dispatcher routes to appropriate method
4. Result formatted as `ToolResultBlock`
5. Sent back to Claude
6. Loop continues

### Adding Tools

In `Orchestrator.buildToolDefinitions()`:
```javascript
{
  name: 'my_tool',
  description: 'Does something',
  input_schema: { /* schema */ }
}
```

In `Orchestrator.executeTool()`:
```javascript
case 'my_tool':
  return await this.myAgent.doSomething(toolInput);
```

## Configuration

### Environment Variables

**Runtime**:
- `NODE_ENV`: development/production
- `PORT`: Server port (default 3000)
- `LOG_LEVEL`: Logging level

**API**:
- `ANTHROPIC_API_KEY`: Claude API key
- `CLAUDE_MODEL`: Model ID

**Database**:
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`

**RAG**:
- `FAISS_INDEX_PATH`: Vector store path
- `RAG_CHUNK_SIZE`: Document chunk size (default 1024)
- `RAG_CHUNK_OVERLAP`: Chunk overlap (default 128)
- `RAG_TOP_K`: Search results (default 5)

**External Services**:
- `PAYMENT_API_URL`: Payment service endpoint
- `PAYMENT_API_KEY`: Payment API key

**Security**:
- `JWT_SECRET`: JWT signing key
- `RATE_LIMIT_RPM`: Requests per minute (default 1000)
- `MAX_BATCH_SIZE`: Batch processing limit

**Hooks**:
- `HOOKS_ENABLED`: Enable/disable hooks
- `PRE_PROCESS_HOOKS`: Enable pre-processing
- `POST_PROCESS_HOOKS`: Enable post-processing

## Extensibility Points

### Adding a New Subagent

1. Create `src/agents/my-agent.js`
2. Implement domain-specific logic
3. Register in Orchestrator constructor
4. Add tool definition
5. Add case in `executeTool()`

### Adding a Workflow

1. Define workflow function in `src/workflows/engine.js`
2. Register in `workflows` object
3. Call via `executeWorkflow(name, input)`

### Adding a Hook

1. Define handler function
2. Call `registerHook(name, handler)` in `setupHooks()`
3. Fire via `fireHook(name, context)` at appropriate point

### Adding Storage

Current: In-memory mock
Options:
- PostgreSQL: Use `pg` library
- MongoDB: Use `mongoose`
- Firebase: Use `firebase-admin`

## Patterns

### Agentic Loop

```javascript
for (let i = 0; i < MAX_ITERATIONS; i++) {
  const res = await client.messages.create({ tools, messages });
  
  if (hasToolUse(res)) {
    const result = await executeTool(...);
    messages.push(assistantMessage);
    messages.push(toolResultMessage);
  } else {
    response = extractText(res);
    break;
  }
}
```

### Error Handling

Recovery layers:
1. Tool execution: Catch and return error object
2. Workflow: Rollback and set error state
3. API endpoint: Return 500 with error message
4. Hook execution: Log but don't fail

### Validation Pattern

```javascript
// Pre-execution hook
beforeToolExecution: (context) => {
  validate(context.toolInput, schema);
}

// Post-execution
afterToolExecution: (context) => {
  if (error) retry();
}
```

## Performance Considerations

- **Vectorization**: Cache embeddings for common queries
- **Rate Limiting**: Token-bucket algorithm per user
- **Caching**: Store policy/document lookups
- **Batching**: Process multiple claims in batch
- **Async**: Non-blocking I/O throughout

## Security Considerations

- **Authentication**: Validate JWT tokens in middleware
- **Authorization**: Check user role before sensitive operations
- **Input Validation**: Sanitize all external inputs
- **Data Masking**: Redact sensitive data in logs
- **API Keys**: Environment variables only, never in code
- **HTTPS**: Force in production
- **CORS**: Restrict origins
- **Rate Limiting**: Prevent abuse

## Testing Strategy

- **Unit**: Logic without dependencies (mocked)
- **Integration**: Real database, mocked externals
- **E2E**: Full flows through API
- **Performance**: Load testing with k6/JMeter
- **Security**: Input validation, injection tests
