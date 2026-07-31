import { logger } from '../utils/logger.js';

// Mock vector store - replace with real Faiss or Pinecone
const storage = {
  documents: new Map(), // documentId -> { chunks, metadata }
  index: new Map()      // query_hash -> results
};

export const vectorStore = {
  async search(query, topK = 5) {
    logger.info('Vector search', { query, topK });

    try {
      // Mock similarity search
      const results = [];

      for (const [docId, doc] of storage.documents) {
        for (let i = 0; i < doc.chunks.length; i++) {
          const chunk = doc.chunks[i];
          const score = this.calculateSimilarity(query, chunk.text);

          if (score > 0.1) {
            results.push({
              documentId: docId,
              source: doc.metadata.source,
              content: chunk.text,
              score,
              chunkIndex: i
            });
          }
        }
      }

      // Sort by score and return top K
      return results
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);
    } catch (error) {
      logger.error('Search error', { error: error.message });
      throw error;
    }
  },

  async addDocuments(input) {
    logger.info('Adding documents to vector store', {
      documentId: input.documentId,
      chunkCount: input.chunks.length
    });

    try {
      storage.documents.set(input.documentId, {
        chunks: input.chunks,
        metadata: input.metadata
      });

      return input.chunks.length;
    } catch (error) {
      logger.error('Add documents error', { error: error.message });
      throw error;
    }
  },

  async deleteDocument(documentId) {
    logger.info('Deleting document', { documentId });

    storage.documents.delete(documentId);
  },

  async getDocumentMetadata(documentId) {
    const doc = storage.documents.get(documentId);

    if (!doc) {
      throw new Error(`Document not found: ${documentId}`);
    }

    return {
      documentId,
      chunkCount: doc.chunks.length,
      metadata: doc.metadata
    };
  },

  calculateSimilarity(query, text) {
    // Improved string similarity (replace with real embedding model for production)
    const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const textWords = text.toLowerCase().split(/\s+/).filter(w => w.length > 2);

    if (queryWords.length === 0 || textWords.length === 0) {
      return 0;
    }

    let matches = 0;
    for (const word of queryWords) {
      if (textWords.some(t => t.includes(word) || word.includes(t))) {
        matches++;
      }
    }

    const wordScore = matches / queryWords.length;

    // Also check for query phrase presence
    const normalizedText = text.toLowerCase();
    const normalizedQuery = query.toLowerCase();
    const phraseScore = normalizedText.includes(normalizedQuery) ? 1 : 0;

    return Math.max(wordScore, phraseScore * 0.5);
  }
};
