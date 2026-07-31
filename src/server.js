import express from 'express';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import axios from 'axios';
import fs from 'fs/promises';
import { logger } from './utils/logger.js';
import { initializeOpenTelemetry } from './utils/otel-setup.js';
import { OrchestratorAgent } from './agents/orchestrator.js';
import { setupHooks } from './hooks/lifecycle.js';
import { rateLimitMiddleware, authMiddleware } from './middleware/index.js';
import unifiedAuthRoutes from './routes/unified-auth-routes.js';
import unifiedAdminRoutes from './routes/unified-admin-routes.js';
import { knowledgeBaseManager } from './rag/knowledge-base.js';
import { knowledgeGraphGenerator } from './rag/knowledge-graph-generator.js';
import { buildDocumentFallbackReply, isDocumentQuestion } from './rag/document-response.js';

dotenv.config();
initializeOpenTelemetry();

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Initialize Groq API configuration
const groqApiKey = process.env.GROQ_API_KEY;
const groqModel = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb' }));

// UI Routes (public, before auth middleware)
app.get('/', (_, res) => {
  res.sendFile(join(__dirname, '../public/index-new.html'));
});

app.get('/auth', (req, res) => {
  res.sendFile(join(__dirname, '../public/auth-new.html'));
});

app.get('/app', (_, res) => {
  res.sendFile(join(__dirname, '../public/app.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(join(__dirname, '../public/app.html'));
});

app.get('/insurance', (req, res) => {
  res.sendFile(join(__dirname, '../public/insurance-dashboard.html'));
});

// Legacy routes (redirect to new ones)
app.get('/login', (req, res) => {
  res.redirect('/auth');
});

app.get('/register', (req, res) => {
  res.redirect('/auth');
});

app.get('/admin', (req, res) => {
  res.redirect('/app');
});

// Serve static files
app.use(express.static(join(__dirname, '../public')));

// Unified auth routes (BEFORE other middleware for public endpoints like register/login)
app.use('/api/auth', unifiedAuthRoutes);

const orchestrator = new OrchestratorAgent();

function shouldUseDocumentFallback(responseText, hasDocuments, documentContext) {
  if (!hasDocuments || !documentContext) {
    return false;
  }

  return /i do not have|don't have any specific information|cannot access the document|cannot find information|i cannot|do not have.*document/i.test(responseText || '');
}

// Chat endpoint - BEFORE auth middleware so it's accessible
app.post('/chat', async (req, res) => {
  const { message, sessionId, userId, context } = req.body;

  try {
    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Message cannot be empty'
      });
    }

    logger.info('Chat request received', { userId, sessionId, message: message.substring(0, 50) });

    // Check if user has documents in knowledge base
    const hasDocuments = knowledgeBaseManager.hasDocuments(sessionId);
    let systemPrompt = 'You are a helpful AI assistant for the Unified Agent Platform. Provide clear, concise, and helpful responses.';
    let searchResults = null;
    let documentNames = [];
    let documentContext = '';
    let knowledgeBaseMode = false;
    let sessionDocs = [];

    if (hasDocuments) {
      knowledgeBaseMode = true;
      sessionDocs = await knowledgeBaseManager.getSessionDocuments(sessionId);
      documentNames = sessionDocs.map(d => d.name);

      // Search knowledge base
      searchResults = await knowledgeBaseManager.searchDocuments(message, sessionId, 5);

      const retrievedContext = (searchResults.found && searchResults.results.length > 0)
        ? searchResults.results.map(r => r.content).join('\n\n')
        : '';

      const fallbackContext = sessionDocs
        .filter(doc => doc.extractedText)
        .map(doc => `Document: ${doc.name}\n\n${doc.extractedText}`)
        .join('\n\n');

      documentContext = retrievedContext || fallbackContext;

      if (searchResults.found && searchResults.results.length > 0) {
        // Relevant documents found - provide context with STRICT guardrail
        systemPrompt = `You are a knowledge base assistant. IMPORTANT GUARDRAIL: You MUST answer ONLY based on the provided documents.

DOCUMENTS PROVIDED:
${documentNames.join(', ')}

DOCUMENT CONTENT:
${documentContext}

STRICT RULES:
1. ONLY answer questions using information from the documents above
2. If the answer is found in the documents, provide it with citations (mention the document name)
3. If the question is NOT covered in the documents, clearly say that and summarize the available content instead of refusing without context
4. Do NOT provide any general knowledge or information outside the documents
5. Always cite which document your answer comes from`;
      } else if (documentContext) {
        systemPrompt = `You are a knowledge base assistant. IMPORTANT GUARDRAIL: You MUST answer ONLY from the provided documents.

DOCUMENTS PROVIDED:
${documentNames.join(', ')}

DOCUMENT CONTENT:
${documentContext}

INSTRUCTIONS:
- Use the document content above to answer the user's question.
- If the user asks what the document is about, give a concise summary of the document based on the content.
- If the user asks about a specific topic, answer from the document content.
- If the content does not contain the requested information, say that clearly instead of refusing without context.`;
      } else {
        // No relevant documents found - STRICT GUARDRAIL: REFUSE
        const topicsFromContent = searchResults.results.slice(0, 3).map(r => r.content.split('\n')[0]).filter(Boolean);
        const topicHint = topicsFromContent.length > 0
          ? topicsFromContent.map(t => `• ${t.substring(0, 60).trim()}...`).join('\n')
          : '• General information covered in the documents';

        systemPrompt = `You are a knowledge base assistant. IMPORTANT GUARDRAIL: You MUST answer ONLY from the provided documents.

DOCUMENTS PROVIDED:
${documentNames.join(', ')}

NO MATCHING CONTENT FOUND FOR THIS QUERY - BUT DOCUMENTS ARE AVAILABLE.

STRICT INSTRUCTION:
Since the user's question CANNOT be answered from the provided documents, respond with:

"I cannot find information about that in the provided documents (${documentNames.join(', ')}).

Here are some topics covered in these documents that I can help with:
${topicHint || '• General information available in documents'}

Please ask me about any of these topics, or try rephrasing your question to match the document content."

DO NOT:
- Answer from general knowledge
- Make up answers
- Pretend information is in the documents when it isn't
- Provide information outside the provided documents`;
      }
    }

    if (hasDocuments && documentContext && isDocumentQuestion(message)) {
      const documentReply = buildDocumentFallbackReply(message, sessionDocs);
      if (documentReply) {
        res.json({
          success: true,
          response: documentReply,
          sessionId,
          knowledgeBaseMode: true,
          documentsUsed: sessionDocs.length,
          documentNames: documentNames,
          mode: 'knowledge-base-only'
        });
        return;
      }
    }

    // Use available LLM client (Groq > OpenRouter > Anthropic)
    let responseText;
    let useGroq = !!groqApiKey;

    if (useGroq) {
      // Try Groq first
      try {
        const groqResponse = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: groqModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: message }
            ],
            max_tokens: 1024,
            temperature: 0.7
          },
          {
            headers: {
              'Authorization': `Bearer ${groqApiKey}`,
              'Content-Type': 'application/json'
            }
          }
        );
        responseText = groqResponse.data.choices[0]?.message?.content || 'I received your message but got an empty response.';
      } catch (groqError) {
        logger.warn('Groq API failed, falling back to Anthropic', { error: groqError.message });
        useGroq = false;
      }
    }

    if (!useGroq || !responseText) {
      // Fall back to Anthropic
      try {
        const { default: AnthropicModule } = await import('@anthropic-ai/sdk');
        const anthropic = new AnthropicModule({
          apiKey: process.env.ANTHROPIC_API_KEY
        });

        const response = await anthropic.messages.create({
          model: process.env.CLAUDE_MODEL || 'claude-3-5-sonnet-20241022',
          max_tokens: 1024,
          system: systemPrompt,
          messages: [
            { role: 'user', content: message }
          ]
        });

        responseText = response.content[0]?.type === 'text' ? response.content[0].text : 'I received your message but got an empty response.';
      } catch (anthropicError) {
        logger.error('Anthropic API failed', { error: anthropicError.message });
        responseText = 'I apologize, but I was unable to process your request. Please ensure the API is properly configured.';
      }
    }

    if (shouldUseDocumentFallback(responseText, hasDocuments, documentContext)) {
      const fallbackReply = buildDocumentFallbackReply(message, sessionDocs);
      if (fallbackReply) {
        responseText = fallbackReply;
      }
    }

    logger.info('Chat response generated', {
      sessionId,
      responseLength: responseText?.length || 0,
      hasDocuments,
      knowledgeBaseMode,
      documentsUsed: searchResults?.totalResults || 0,
      documentNames
    });

    res.json({
      success: true,
      response: responseText,
      sessionId,
      knowledgeBaseMode,
      documentsUsed: searchResults?.results?.length || 0,
      documentNames: searchResults?.documentNames || [],
      mode: hasDocuments ? 'knowledge-base-only' : 'general-chat'
    });
  } catch (error) {
    logger.error('Chat error', { error: error.message, stack: error.stack, sessionId });
    res.status(500).json({
      success: false,
      error: error.message || 'Chat processing failed'
    });
  }
});

// Document upload - BEFORE auth middleware
app.post('/document/upload', async (req, res) => {
  const { content, fileName, fileType, sessionId, userId } = req.body;

  try {
    if (!content || !fileName) {
      return res.status(400).json({
        success: false,
        error: 'Document content and file name are required'
      });
    }

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    logger.info('Document upload started', {
      fileName,
      fileType,
      sessionId,
      userId
    });

    const result = await knowledgeBaseManager.uploadDocument({
      content,
      fileName,
      fileType: fileType || 'text',
      sessionId,
      userId: userId || 'anonymous',
      metadata: {}
    });

    // Generate dynamic knowledge graph from document content
    let graphUrl = null;
    try {
      const graphSourceText = result.extractedText || content;
      const graphData = await knowledgeGraphGenerator.generateGraphFromDocument(graphSourceText, fileName);
      const graphHTML = knowledgeGraphGenerator.generateHTML(graphData);

      // Save graph to session-specific directory
      const graphDir = join(__dirname, `../public/graphs/${sessionId}`);
      await fs.mkdir(graphDir, { recursive: true });

      const graphPath = join(graphDir, `${result.documentId}.html`);
      await fs.writeFile(graphPath, graphHTML, 'utf-8');

      // Also save graph data as JSON for potential future API access
      const graphDataPath = join(graphDir, `${result.documentId}.json`);
      await fs.writeFile(graphDataPath, JSON.stringify(graphData, null, 2), 'utf-8');

      graphUrl = `/graphs/${sessionId}/${result.documentId}.html`;
      logger.info('Knowledge graph generated', { documentId: result.documentId, graphUrl });
    } catch (graphError) {
      logger.warn('Knowledge graph generation skipped', { error: graphError.message });
      // Continue even if graph generation fails - document upload still succeeds
    }

    logger.info('Document uploaded successfully', result);

    res.json({
      success: true,
      ...result,
      graphUrl,
      message: `Document "${fileName}" uploaded successfully! ${graphUrl ? 'Knowledge graph generated.' : ''}`
    });
  } catch (error) {
    logger.error('Document upload error', { error: error.message, stack: error.stack });
    res.status(500).json({
      success: false,
      error: error.message || 'Document upload failed'
    });
  }
});

// Get session documents endpoint
app.get('/documents/:sessionId', async (req, res) => {
  const { sessionId } = req.params;

  try {
    logger.info('Fetching documents', { sessionId });

    const documents = await knowledgeBaseManager.getSessionDocuments(sessionId);

    res.json({
      success: true,
      documents,
      count: documents.length
    });
  } catch (error) {
    logger.error('Fetch documents error', { error: error.message });
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch documents'
    });
  }
});

// Get document knowledge graph endpoint
app.get('/document/:documentId/graph', async (req, res) => {
  const { documentId } = req.params;
  const { sessionId } = req.query;

  try {
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID required'
      });
    }

    const graphPath = join(__dirname, `../public/graphs/${sessionId}/${documentId}.json`);
    const graphData = await fs.readFile(graphPath, 'utf-8');

    res.json({
      success: true,
      data: JSON.parse(graphData)
    });
  } catch (error) {
    logger.warn('Knowledge graph fetch error', { documentId, error: error.message });
    res.status(404).json({
      success: false,
      error: 'Knowledge graph not found'
    });
  }
});

// Delete document endpoint
app.delete('/document/:documentId', async (req, res) => {
  const { documentId } = req.params;

  try {
    logger.info('Deleting document', { documentId });

    const result = await knowledgeBaseManager.deleteDocument(documentId);

    res.json({ success: true, ...result });
  } catch (error) {
    logger.error('Delete document error', { error: error.message });
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete document'
    });
  }
});

// Auth & rate limiting for API routes
app.use(authMiddleware);
app.use(rateLimitMiddleware);

// Unified admin routes
app.use('/api/admin', unifiedAdminRoutes);

app.post('/claim/submit', async (req, res) => {
  const { claimData, supportingDocs } = req.body;

  try {
    const claimId = await orchestrator.submitClaim({
      data: claimData,
      documents: supportingDocs,
      submittedBy: req.user.id,
      timestamp: new Date()
    });

    res.json({
      success: true,
      claimId
    });
  } catch (error) {
    logger.error('Claim submission error', { error: error.message });
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get('/claim/:claimId/status', async (req, res) => {
  const { claimId } = req.params;

  try {
    const status = await orchestrator.getClaimStatus(claimId);
    res.json({
      success: true,
      status
    });
  } catch (error) {
    logger.error('Claim status error', { error: error.message, claimId });
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    version: '1.0.0'
  });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

setupHooks();

app.listen(PORT, HOST, () => {
  logger.info(`Server started on ${HOST}:${PORT}`);
});
