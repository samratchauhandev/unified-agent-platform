import http from 'k6/http';
import { check, group, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '5m',
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    http_req_failed: ['rate<0.1']
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const sessionId = `session-${__VU}-${__ITER}`;
  const userId = `user-${__VU}`;

  group('Chat Flow', () => {
    const chatPayload = JSON.stringify({
      message: 'What does my policy cover?',
      sessionId,
      userId,
      context: { userRole: 'user' }
    });

    const chatResponse = http.post(`${BASE_URL}/chat`, chatPayload, {
      headers: { 'Content-Type': 'application/json' }
    });

    check(chatResponse, {
      'chat status is 200': r => r.status === 200,
      'chat has response': r => r.json('response') !== undefined,
      'chat is fast': r => r.timings.duration < 500
    });

    sleep(1);
  });

  group('Claim Submission Flow', () => {
    const claimPayload = JSON.stringify({
      claimData: {
        claimType: 'medical',
        claimAmount: Math.random() * 50000,
        description: 'Various medical claim',
        incidentDate: new Date().toISOString()
      },
      supportingDocs: []
    });

    const submitResponse = http.post(`${BASE_URL}/claim/submit`, claimPayload, {
      headers: { 'Content-Type': 'application/json' }
    });

    check(submitResponse, {
      'submit status is 200': r => r.status === 200,
      'submit has claimId': r => r.json('claimId') !== undefined,
      'submit is fast': r => r.timings.duration < 1000
    });

    if (submitResponse.status === 200) {
      const claimId = submitResponse.json('claimId');
      sleep(0.5);

      group('Claim Status Check', () => {
        const statusResponse = http.get(`${BASE_URL}/claim/${claimId}/status`);

        check(statusResponse, {
          'status check is 200': r => r.status === 200,
          'status has progress': r => r.json('status.progress') !== undefined
        });
      });
    }

    sleep(1);
  });

  group('Document Upload', () => {
    const docPayload = JSON.stringify({
      documentContent: 'Policy document content...',
      documentType: 'text',
      metadata: { source: 'policy-db' }
    });

    const uploadResponse = http.post(`${BASE_URL}/document/upload`, docPayload, {
      headers: { 'Content-Type': 'application/json' }
    });

    check(uploadResponse, {
      'upload status is 200': r => r.status === 200,
      'upload has documentId': r => r.json('documentId') !== undefined
    });

    sleep(0.5);
  });

  group('Health Check', () => {
    const healthResponse = http.get(`${BASE_URL}/health`);

    check(healthResponse, {
      'health is 200': r => r.status === 200,
      'health is responsive': r => r.timings.duration < 100
    });
  });

  sleep(2);
}
