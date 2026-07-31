import { logger } from '../utils/logger.js';
import { vectorStore } from '../rag/vector-store.js';
import { documentProcessor } from '../rag/document-processor.js';

export class RAGAgent {
  async search(query, topK = 5) {
    logger.info('RAG agent: searching', { query, topK });

    try {
      // Search vector store
      const results = await vectorStore.search(query, topK);

      // Format results with citations
      const formatted = results.map(r => ({
        content: r.content,
        source: r.source,
        documentId: r.documentId,
        score: r.score,
        citation: `"${r.source}" (${r.documentId})`
      }));

      return {
        success: true,
        query,
        results: formatted,
        count: formatted.length
      };
    } catch (error) {
      logger.error('RAG search error', { query, error: error.message });
      return {
        success: false,
        error: error.message
      };
    }
  }

  async ingestDocument(input) {
    logger.info('RAG agent: ingesting document', {
      documentId: input.id,
      type: input.type
    });

    try {
      // Process document
      const chunks = await documentProcessor.process({
        content: input.content,
        type: input.type,
        metadata: input.metadata
      });

      logger.info('Document processed', { chunkCount: chunks.length });

      // Store chunks with embeddings
      const stored = await vectorStore.addDocuments({
        documentId: input.id,
        chunks,
        metadata: {
          type: input.type,
          source: input.metadata?.source || input.type,
          uploadedAt: input.uploadedAt,
          ...input.metadata
        }
      });

      return {
        success: true,
        documentId: input.id,
        chunksStored: stored
      };
    } catch (error) {
      logger.error('Document ingestion error', { error: error.message });
      return {
        success: false,
        error: error.message
      };
    }
  }

  async generateAnswer(query, context = {}) {
    logger.info('RAG agent: generating answer', { query });

    try {
      // Get relevant documents
      const docs = await vectorStore.search(query, 5);

      if (docs.length === 0) {
        return {
          success: true,
          answer: "I don't have relevant information to answer this question.",
          sources: []
        };
      }

      // Build context string
      const contextStr = docs
        .map((doc, i) => `Source ${i + 1} (${doc.source}): ${doc.content}`)
        .join('\n\n');

      // Use Claude to generate answer
      const Anthropic = (await import('@anthropic-ai/sdk')).default;
      const client = new Anthropic();

      const response = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        system: `You are a helpful assistant that answers questions based on provided documents.
Always cite your sources. Format citations as [Source N] where N matches the source number.`,
        messages: [
          {
            role: 'user',
            content: `Based on these documents:\n\n${contextStr}\n\nAnswer this question: ${query}`
          }
        ]
      });

      const answer = response.content.find(b => b.type === 'text')?.text || '';

      return {
        success: true,
        answer,
        sources: docs.map(d => ({
          documentId: d.documentId,
          source: d.source,
          snippet: d.content.substring(0, 200)
        }))
      };
    } catch (error) {
      logger.error('Answer generation error', { error: error.message });
      return {
        success: false,
        error: error.message
      };
    }
  }

  async getDocumentMetadata(documentId) {
    try {
      const metadata = await vectorStore.getDocumentMetadata(documentId);
      return { success: true, metadata };
    } catch (error) {
      logger.error('Metadata retrieval error', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async deleteDocument(documentId) {
    logger.info('RAG agent: deleting document', { documentId });

    try {
      await vectorStore.deleteDocument(documentId);
      return { success: true };
    } catch (error) {
      logger.error('Document deletion error', { error: error.message });
      return { success: false, error: error.message };
    }
  }
}
