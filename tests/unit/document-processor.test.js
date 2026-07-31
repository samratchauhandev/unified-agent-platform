import test from 'node:test';
import assert from 'node:assert/strict';
import { documentProcessor } from '../../src/rag/document-processor.js';
import { buildDocumentFallbackReply, isDocumentQuestion } from '../../src/rag/document-response.js';

test('extracts text from general text content', async () => {
  const chunks = await documentProcessor.process({
    content: 'Coverage includes emergency care and preventive visits.',
    type: 'text',
    metadata: {}
  });

  assert.ok(chunks.length > 0);
  assert.ok(chunks[0].text.includes('Coverage'));
});

test('extracts text from base64-encoded PDF content', async () => {
  const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pdfBase64 = pdfBuffer.toString('base64');

  const chunks = await documentProcessor.process({
    content: pdfBase64,
    type: 'application/pdf',
    metadata: {}
  });

  assert.ok(chunks.length > 0);
  assert.ok(chunks[0].text.includes('PDF') || chunks[0].text.includes('Catalog'));
});

test('detects document questions and builds a grounded reply', () => {
  const docs = [{
    name: 'sample.txt',
    extractedText: 'This policy covers emergency care and deductibles for all members.'
  }];

  assert.equal(isDocumentQuestion('What is this document about?'), true);
  const reply = buildDocumentFallbackReply('What is this document about?', docs);
  assert.ok(reply.includes('document appears to be about'));
  assert.ok(reply.includes('emergency'));
});
