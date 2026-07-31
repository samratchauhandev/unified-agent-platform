import { Buffer } from 'buffer';
import { logger } from '../utils/logger.js';

export const documentProcessor = {
  async process(input) {
    const { content, type, metadata } = input;

    logger.info('Processing document', { type });

    const chunkSize = parseInt(process.env.RAG_CHUNK_SIZE || '1024');
    const chunkOverlap = parseInt(process.env.RAG_CHUNK_OVERLAP || '128');

    try {
      let text = content;

      // Extract text based on type
      switch (type) {
        case 'pdf':
        case 'application/pdf':
          text = await this.extractPdfText(content);
          break;
        case 'docx':
        case 'word':
        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        case 'application/msword':
          text = await this.extractDocxText(content);
          break;
        case 'html':
        case 'text/html':
          text = await this.extractHtmlText(content);
          break;
        case 'markdown':
        case 'md':
        case 'text/markdown':
          text = await this.extractGenericText(content, type);
          break;
        case 'text':
        case 'text/plain':
        case 'txt':
        case 'json':
        case 'application/json':
        case 'xml':
        case 'application/xml':
        case 'csv':
        case 'application/csv':
        case 'application/octet-stream':
        default:
          text = await this.extractGenericText(content, type);
      }

      // Chunk text
      const chunks = this.chunkText(text, chunkSize, chunkOverlap);

      logger.info('Document processed', { chunkCount: chunks.length });

      return chunks;
    } catch (error) {
      logger.error('Document processing error', { error: error.message });
      throw error;
    }
  },

  async extractPdfText(content) {
    const buffer = this._toBuffer(content);
    if (!buffer) {
      return '';
    }

    const text = buffer.toString('utf8').replace(/\0/g, '');
    return text.trim() || 'PDF content could not be parsed as text';
  },

  async extractDocxText(content) {
    try {
      const buffer = this._toBuffer(content);
      if (!buffer) {
        return '';
      }

      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(buffer);
      const docFile = zip.file('word/document.xml');

      if (!docFile) {
        logger.warn('Could not find word/document.xml in docx');
        return '';
      }

      const xmlContent = await docFile.async('string');
      const textRegex = /<w:t[^>]*>([^<]*)<\/w:t>/g;
      let text = '';
      let match;

      while ((match = textRegex.exec(xmlContent)) !== null) {
        text += match[1] + ' ';
      }

      return text.trim();
    } catch (error) {
      logger.warn('Docx extraction failed, returning empty string', { error: error.message });
      return '';
    }
  },

  async extractHtmlText(content) {
    const rawText = await this.extractGenericText(content, 'html');
    return rawText
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  async extractGenericText(content, type = 'text') {
    if (typeof content === 'string') {
      const trimmed = content.trim();

      if (trimmed.startsWith('data:')) {
        const base64Match = trimmed.match(/^data:(.+?);base64,(.*)$/);
        if (base64Match) {
          return this._bufferToReadableText(Buffer.from(base64Match[2], 'base64'));
        }
      }

      if (this._looksLikeBase64(trimmed)) {
        const decodedBuffer = Buffer.from(trimmed, 'base64');
        if (decodedBuffer.length > 0) {
          const decodedText = this._bufferToReadableText(decodedBuffer);
          if (decodedText && decodedText !== 'undefined') {
            return decodedText;
          }
        }
      }

      return trimmed;
    }

    const buffer = this._toBuffer(content);
    if (buffer) {
      return this._bufferToReadableText(buffer);
    }

    return String(content || '');
  },

  _toBuffer(content) {
    if (Buffer.isBuffer(content)) {
      return content;
    }

    if (content instanceof Uint8Array) {
      return Buffer.from(content);
    }

    if (content instanceof ArrayBuffer) {
      return Buffer.from(content);
    }

    if (typeof content === 'string') {
      const trimmed = content.trim();

      if (trimmed.startsWith('data:')) {
        const base64Match = trimmed.match(/^data:(.+?);base64,(.*)$/);
        if (base64Match) {
          return Buffer.from(base64Match[2], 'base64');
        }
      }

      if (this._looksLikeBase64(trimmed)) {
        return Buffer.from(trimmed, 'base64');
      }

      return Buffer.from(trimmed, 'utf8');
    }

    return null;
  },

  _bufferToReadableText(buffer) {
    if (!buffer) {
      return '';
    }

    return buffer.toString('utf8').replace(/\0/g, '').replace(/\s+/g, ' ').trim();
  },

  _looksLikeBase64(value) {
    if (!value || value.length < 16 || value.length % 4 !== 0) {
      return false;
    }

    return /^[A-Za-z0-9+/=]+$/.test(value);
  },

  chunkText(text, chunkSize, overlap) {
    const chunks = [];
    const step = chunkSize - overlap;

    for (let i = 0; i < text.length; i += step) {
      const chunk = text.slice(i, i + chunkSize);

      if (chunk.trim().length > 0) {
        chunks.push({
          text: chunk,
          startIndex: i,
          endIndex: i + chunk.length
        });
      }
    }

    return chunks;
  }
};
