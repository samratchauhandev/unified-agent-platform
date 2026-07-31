import { logger } from '../utils/logger.js';
import { vectorStore } from './vector-store.js';
import { documentProcessor } from './document-processor.js';

// Knowledge base management
const knowledgeBase = {
  documents: new Map(), // documentId -> { name, type, uploadTime, metadata }
  documentsBySession: new Map() // sessionId -> Set of documentIds
};

export const knowledgeBaseManager = {
  async uploadDocument(input) {
    const { content, fileName, fileType, sessionId, userId, metadata = {} } = input;

    try {
      const documentId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      logger.info('Uploading document to knowledge base', {
        documentId,
        fileName,
        fileType,
        sessionId
      });

      // Process document
      const chunks = await documentProcessor.process({
        content,
        type: fileType || 'text',
        metadata: { source: fileName, ...metadata }
      });

      const extractedText = chunks.map(chunk => chunk.text).join('\n\n');

      // Store in vector store
      await vectorStore.addDocuments({
        documentId,
        chunks,
        metadata: {
          source: fileName,
          type: fileType,
          uploadedBy: userId,
          uploadTime: new Date(),
          ...metadata
        }
      });

      // Track document
      knowledgeBase.documents.set(documentId, {
        name: fileName,
        type: fileType,
        uploadTime: new Date(),
        sessionId,
        userId,
        chunkCount: chunks.length,
        extractedText: extractedText,
        metadata
      });

      // Associate with session
      if (!knowledgeBase.documentsBySession.has(sessionId)) {
        knowledgeBase.documentsBySession.set(sessionId, new Set());
      }
      knowledgeBase.documentsBySession.get(sessionId).add(documentId);

      logger.info('Document uploaded successfully', {
        documentId,
        chunkCount: chunks.length
      });

      return {
        success: true,
        documentId,
        fileName,
        chunkCount: chunks.length,
        extractedText,
        message: `Document "${fileName}" uploaded successfully with ${chunks.length} chunks`
      };
    } catch (error) {
      logger.error('Document upload error', { error: error.message });
      throw error;
    }
  },

  async searchDocuments(query, sessionId, topK = 5) {
    try {
      // Get session documents
      const sessionDocs = knowledgeBase.documentsBySession.get(sessionId) || new Set();

      if (sessionDocs.size === 0) {
        logger.warn('No documents in knowledge base for session', { sessionId });
        return {
          found: false,
          results: [],
          documentNames: []
        };
      }

      // Search across session documents
      const results = await vectorStore.search(query, topK);

      // Filter to session documents only
      const sessionResults = results.filter(result => sessionDocs.has(result.documentId));

      const documentNames = new Set();
      sessionResults.forEach(result => {
        const docInfo = knowledgeBase.documents.get(result.documentId);
        if (docInfo) {
          documentNames.add(docInfo.name);
        }
      });

      logger.info('Knowledge base search', {
        query,
        sessionId,
        found: sessionResults.length > 0,
        docCount: documentNames.size
      });

      return {
        found: sessionResults.length > 0,
        results: sessionResults,
        documentNames: Array.from(documentNames),
        totalResults: sessionResults.length
      };
    } catch (error) {
      logger.error('Search error', { error: error.message });
      throw error;
    }
  },

  async getSessionDocuments(sessionId) {
    const sessionDocs = knowledgeBase.documentsBySession.get(sessionId) || new Set();
    const docs = [];

    for (const docId of sessionDocs) {
      const doc = knowledgeBase.documents.get(docId);
      if (doc) {
        docs.push({
          documentId: docId,
          name: doc.name,
          type: doc.type,
          uploadTime: doc.uploadTime,
          chunkCount: doc.chunkCount,
          extractedText: doc.extractedText ? doc.extractedText.substring(0, 4000) : undefined
        });
      }
    }

    return docs;
  },

  async deleteDocument(documentId) {
    try {
      logger.info('Deleting document', { documentId });

      // Remove from vector store
      await vectorStore.deleteDocument(documentId);

      // Remove from knowledge base tracking
      const doc = knowledgeBase.documents.get(documentId);
      if (doc && doc.sessionId) {
        const sessionDocs = knowledgeBase.documentsBySession.get(doc.sessionId);
        if (sessionDocs) {
          sessionDocs.delete(documentId);
        }
      }

      knowledgeBase.documents.delete(documentId);

      return { success: true, message: 'Document deleted successfully' };
    } catch (error) {
      logger.error('Delete document error', { error: error.message });
      throw error;
    }
  },

  hasDocuments(sessionId) {
    const sessionDocs = knowledgeBase.documentsBySession.get(sessionId);
    return sessionDocs && sessionDocs.size > 0;
  }
};
