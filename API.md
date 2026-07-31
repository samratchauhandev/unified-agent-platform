# API Reference

## Base URL

```
http://localhost:3000
```

## Authentication

All requests (except `/health`) should include authentication. In development, mock auth is used. In production, include JWT token:

```
Authorization: Bearer YOUR_JWT_TOKEN
```

## Rate Limiting

- **Limit**: 1000 requests per minute per user
- **Header**: `X-RateLimit-Remaining`
- **Status Code**: 429 (Too Many Requests)

## Endpoints

### Chat

Post a message and get a response from the AI agent.

```http
POST /chat
```

**Request Body:**
```json
{
  "message": "What does my policy cover?",
  "sessionId": "session-123",
  "userId": "user-456",
  "context": {
    "userRole": "user",
    "policyId": "POL-789"
  }
}
```

**Response:**
```json
{
  "success": true,
  "response": "Your policy covers medical, dental, and vision...",
  "sessionId": "session-123",
  "toolResults": [
    {
      "tool": "lookup_policy",
      "input": { "policyId": "POL-789" },
      "result": { "success": true, "policy": {...} }
    }
  ]
}
```

**Parameters:**

| Name | Type | Required | Description |
|------|------|----------|-------------|
| message | string | Yes | User message or query |
| sessionId | string | Yes | Unique session identifier |
| userId | string | Yes | User ID for audit trail |
| context | object | No | Context info (userRole, policyId, etc) |

**Error Response:**
```json
{
  "success": false,
  "error": "Error message"
}
```

---

### Document Upload

Upload and ingest a document into the RAG system.

```http
POST /document/upload
```

**Request Body:**
```json
{
  "documentContent": "Policy details and coverage information...",
  "documentType": "text",
  "metadata": {
    "source": "policy-db",
    "title": "Premium Plan Policy",
    "category": "policies"
  }
}
```

**Response:**
```json
{
  "success": true,
  "documentId": "DOC-1721900400000"
}
```

**Parameters:**

| Name | Type | Required | Values | Description |
|------|------|----------|--------|-------------|
| documentContent | string | Yes | - | Document text content |
| documentType | string | Yes | pdf, html, markdown, text | Document format |
| metadata | object | No | - | Custom metadata |

**Security Notes:**
- Document content is automatically sanitized
- Sensitive data should be redacted before uploading

---

### Claim Submission

Submit a new insurance claim.

```http
POST /claim/submit
```

**Request Body:**
```json
{
  "claimData": {
    "claimType": "medical",
    "claimAmount": 5000,
    "description": "Emergency room visit",
    "incidentDate": "2025-07-20T14:30:00Z",
    "claimantName": "John Doe",
    "policyId": "POL-123456"
  },
  "supportingDocs": [
    "DOC-123",
    "DOC-456"
  ]
}
```

**Response:**
```json
{
  "success": true,
  "claimId": "CLM-1721900400000"
}
```

**Claim Types:**
- medical
- dental
- vision
- water_damage
- fire_damage
- theft
- trip_cancellation

**Parameters:**

| Name | Type | Required | Description |
|------|------|----------|-------------|
| claimData | object | Yes | Claim details |
| claimData.claimType | string | Yes | Type of claim |
| claimData.claimAmount | number | Yes | Claim amount (USD) |
| claimData.description | string | Yes | Claim description |
| claimData.incidentDate | string | Yes | ISO 8601 date |
| claimData.claimantName | string | Yes | Claimant name |
| claimData.policyId | string | No | Policy ID |
| supportingDocs | array | No | Document IDs |

**Business Rules:**
- Amount must be > 0 and < $1,000,000
- Incident must be within policy period
- Claims > $50,000 are automatically escalated
- Missing docs trigger escalation

---

### Claim Status

Get the current status of a submitted claim.

```http
GET /claim/:claimId/status
```

**Response:**
```json
{
  "success": true,
  "status": {
    "claimId": "CLM-1721900400000",
    "status": "PENDING_REVIEW",
    "stage": "policy_validation",
    "progress": 45,
    "createdAt": "2025-07-25T10:00:00Z",
    "lastUpdated": "2025-07-25T10:15:00Z"
  }
}
```

**Status Values:**

| Status | Meaning |
|--------|---------|
| EXTRACTING | Extracting claim details |
| VALIDATING | Running validations |
| POLICY_CHECK | Checking policy coverage |
| ESTIMATING | Calculating refund |
| APPROVED | Approved, ready for payment |
| PENDING_REVIEW | Escalated to human review |
| REJECTED | Claim rejected |
| PAID | Payment completed |
| ERROR | Processing error |

**Progress:**
- 0%: Submitted
- 25%: Extraction complete
- 50%: Validation complete
- 75%: Ready for decision
- 100%: Completed

---

### Health Check

Check if the service is operational.

```http
GET /health
```

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2025-07-25T10:30:00Z",
  "version": "1.0.0"
}
```

**Status Values:**
- healthy
- degraded
- unhealthy

---

## Tool Reference

These are the tools available to the AI agent. Users don't call them directly, but they inform what the agent can do.

### lookup_policy

Look up policy details and coverage information.

**Input:**
```json
{
  "policyId": "POL-123",
  "query": "What is the deductible?"
}
```

**Output:**
```json
{
  "success": true,
  "policy": {
    "coverage": ["medical", "dental"],
    "limits": { "medical": 100000 },
    "deductibles": { "medical": 500 }
  }
}
```

---

### validate_claim

Validate a claim against policy and business rules.

**Input:**
```json
{
  "claimData": {
    "claimType": "medical",
    "claimAmount": 5000
  },
  "policyId": "POL-123"
}
```

**Output:**
```json
{
  "passed": true,
  "checks": {
    "amount": "Valid",
    "fields": "All required fields present",
    "coverage": "Covered by policy",
    "period": "Within valid period"
  }
}
```

---

### estimate_refund

Calculate estimated refund for a claim.

**Input:**
```json
{
  "claimAmount": 10000,
  "claimType": "medical",
  "deductible": 500
}
```

**Output:**
```json
{
  "success": true,
  "original": 10000,
  "deductible": 500,
  "coverage_factor": 1.0,
  "estimated_refund": 9500,
  "breakdown": {
    "after_deductible": 9500,
    "after_coverage": 9500
  }
}
```

---

### process_payment

Process payment for an approved claim.

**Input:**
```json
{
  "claimId": "CLM-123",
  "amount": 9500,
  "paymentMethod": "credit_card"
}
```

**Output:**
```json
{
  "success": true,
  "transactionId": "TXN-456",
  "status": "COMPLETED"
}
```

---

### search_knowledge

Search the RAG knowledge base for information.

**Input:**
```json
{
  "query": "What are the exclusions in my policy?",
  "topK": 3
}
```

**Output:**
```json
{
  "success": true,
  "results": [
    {
      "content": "War and terrorism are excluded...",
      "source": "policy-document",
      "documentId": "DOC-123",
      "score": 0.92,
      "citation": "\"policy-document\" (DOC-123)"
    }
  ]
}
```

---

### escalate_case

Escalate a case to human review.

**Input:**
```json
{
  "caseId": "CLM-123",
  "reason": "High value claim requires review",
  "priority": "high"
}
```

**Output:**
```json
{
  "success": true,
  "escalationId": "ESC-1234",
  "message": "Case escalated with priority: high"
}
```

---

## Error Handling

### HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success |
| 400 | Bad request |
| 401 | Unauthorized |
| 429 | Rate limit exceeded |
| 500 | Server error |

### Error Response Format

```json
{
  "success": false,
  "error": "Human-readable error message"
}
```

### Common Errors

**Missing Required Field:**
```json
{
  "success": false,
  "error": "Missing required field: claimData"
}
```

**Invalid Claim Amount:**
```json
{
  "success": false,
  "error": "Claim amount must be between $0 and $1,000,000"
}
```

**Rate Limited:**
```json
{
  "success": false,
  "error": "Too many requests. Retry after 60 seconds"
}
```

---

## Example Workflows

### Complete Claim Processing Flow

```bash
# 1. Chat to understand policy
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "I had a medical emergency. What is my coverage?",
    "sessionId": "s1",
    "userId": "u1"
  }'

# 2. Upload supporting document
curl -X POST http://localhost:3000/document/upload \
  -H "Content-Type: application/json" \
  -d '{
    "documentContent": "Medical bill: $5,000",
    "documentType": "text",
    "metadata": {"type": "receipt"}
  }'

# 3. Submit claim
curl -X POST http://localhost:3000/claim/submit \
  -H "Content-Type: application/json" \
  -d '{
    "claimData": {
      "claimType": "medical",
      "claimAmount": 5000,
      "description": "Emergency room visit",
      "incidentDate": "2025-07-20T14:30:00Z",
      "claimantName": "John Doe"
    },
    "supportingDocs": ["DOC-123"]
  }'

# 4. Check status
curl http://localhost:3000/claim/CLM-456/status

# 5. Follow up with questions
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "When will my claim be processed?",
    "sessionId": "s1",
    "userId": "u1"
  }'
```

---

## SDK Examples

### JavaScript/Node.js

```javascript
const BASE_URL = 'http://localhost:3000';

async function submitClaim(claimData, docs) {
  const response = await fetch(`${BASE_URL}/claim/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      claimData,
      supportingDocs: docs
    })
  });

  return response.json();
}

async function getClaimStatus(claimId) {
  const response = await fetch(`${BASE_URL}/claim/${claimId}/status`);
  return response.json();
}
```

### Python

```python
import requests

BASE_URL = 'http://localhost:3000'

def submit_claim(claim_data, docs=None):
    response = requests.post(
        f'{BASE_URL}/claim/submit',
        json={'claimData': claim_data, 'supportingDocs': docs or []}
    )
    return response.json()

def get_claim_status(claim_id):
    response = requests.get(f'{BASE_URL}/claim/{claim_id}/status')
    return response.json()
```
