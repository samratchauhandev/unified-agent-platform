export function isDocumentQuestion(message) {
  return /(what is this document|what is in this document|summarize this document|tell me about this document|overview of this document|contents of this document|about this file|what does this file|what is this file|explain this document|describe this document|what does this document say|what does this document contain|give me a summary of this document|can you summarize this document)/i.test(message || '');
}

export function buildDocumentFallbackReply(message, sessionDocs) {
  if (!Array.isArray(sessionDocs) || sessionDocs.length === 0) {
    return null;
  }

  const primaryDoc = sessionDocs.find(doc => doc.extractedText) || sessionDocs[0];
  if (!primaryDoc?.extractedText) {
    return null;
  }

  const summary = primaryDoc.extractedText.replace(/\s+/g, ' ').trim();
  const lowerMessage = (message || '').toLowerCase();

  if (isDocumentQuestion(message)) {
    const firstSentence = summary.split(/[.!?]\s+/)[0];
    return `This document appears to be about ${firstSentence || summary.substring(0, 240)}.`;
  }

  const keywords = lowerMessage
    .split(/\s+/)
    .filter(word => word.length > 2 && !['what', 'this', 'document', 'about', 'the', 'and', 'for', 'from', 'file', 'info', 'information', 'tell', 'me', 'is', 'are', 'can', 'you', 'help', 'please', 'based'].includes(word));

  if (keywords.length > 0) {
    const matchedKeyword = keywords.find(keyword => summary.toLowerCase().includes(keyword));
    if (matchedKeyword) {
      const startIndex = summary.toLowerCase().indexOf(matchedKeyword);
      const snippet = summary.substring(Math.max(0, startIndex - 80), Math.min(summary.length, startIndex + 220));
      return `The uploaded document mentions “${matchedKeyword}” in this context: ${snippet}`;
    }
  }

  return `The uploaded document "${primaryDoc.name}" contains this information: ${summary.substring(0, 320)}`;
}
