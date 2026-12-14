import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { startCiteRagServer } from './index.js';

describe('@cite-rag/server HTTP & SSE API', () => {
  it('serves /api/docs, /api/query, /api/query/stream (SSE), /api/eval, and rejects bad JSON', async () => {
    const srv = await startCiteRagServer(0);
    try {
      const base = `http://127.0.0.1:${srv.port}`;

      const docsRes = await fetch(`${base}/api/docs`);
      assert.equal(docsRes.status, 200);
      const docsData = (await docsRes.json()) as { docs: unknown[]; chunks: unknown[] };
      assert.equal(docsData.docs.length, 4);
      assert.ok(docsData.chunks.length >= 4);

      const ingestRes = await fetch(`${base}/api/docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'edge-ai',
          title: 'Edge AI Spec',
          content: '# Edge AI\nOn-device inference uses WebGPU and quantized ONNX models.',
        }),
      });
      assert.equal(ingestRes.status, 201);

      const streamRes = await fetch(`${base}/api/query/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'What does on-device inference use?' }),
      });
      assert.equal(streamRes.status, 200);
      const sseText = await streamRes.text();
      assert.ok(sseText.includes('event: token'));
      assert.ok(sseText.includes('event: complete'));
      assert.ok(sseText.includes('WebGPU'));

      const evalRes = await fetch(`${base}/api/eval`, { method: 'POST' });
      assert.equal(evalRes.status, 200);
      const report = (await evalRes.json()) as { gatePassed: boolean };
      assert.equal(report.gatePassed, true);

      const badRes = await fetch(`${base}/api/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid',
      });
      assert.equal(badRes.status, 400);
    } finally {
      srv.close();
    }
  });
});
