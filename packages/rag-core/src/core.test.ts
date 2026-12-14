import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CiteRagEngine,
  DEFAULT_EVAL_THRESHOLDS,
  DEFAULT_GOLDEN_EVALS,
  chunkDocument,
  computeGroundedness,
  runEvalSuite,
} from './index.js';

describe('@cite-rag/core chunker', () => {
  it('splits markdown by headings and tracks accurate line numbers', () => {
    const chunks = chunkDocument(
      {
        id: 'doc-1',
        title: 'Test Doc',
        path: 'test.md',
        updatedAt: '2026-12-14',
        content: '# Intro\nHello world.\n\n## Details\nLine A\nLine B',
      },
      { maxChars: 120 }
    );
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].heading, 'Intro');
    assert.equal(chunks[0].startLine, 1);
    assert.equal(chunks[1].heading, 'Details');
    assert.equal(chunks[1].startLine, 4);
  });
});

describe('@cite-rag/core retrieval, citations, and abstention', () => {
  it('returns cited answers for in-scope queries and abstains on out-of-scope queries', async () => {
    const engine = new CiteRagEngine();
    const res = await engine.query('How should cookies() be called in Next.js 16?');
    assert.equal(res.abstained, false);
    assert.ok(res.citations.length >= 1);
    assert.equal(res.citations[0].docId, 'nextjs-ssr-guide');
    assert.ok(res.answer.includes('[1]'));
    assert.ok(res.groundedness >= 0.75);

    const outOfScope = await engine.query('What is the recipe for chocolate lava cake?');
    assert.equal(outOfScope.abstained, true);
    assert.equal(outOfScope.citations.length, 0);
  });

  it('dynamically ingests new documents and makes them searchable', async () => {
    const engine = new CiteRagEngine();
    engine.addDoc({
      id: 'custom-auth',
      title: 'Passkey Authentication Spec',
      path: 'docs/passkeys.md',
      updatedAt: '2026-12-14',
      content: '# Passkeys\nWebAuthn passkeys use navigator.credentials.create with RP ID verification.',
    });

    const res = await engine.query('How do WebAuthn passkeys work?');
    assert.equal(res.abstained, false);
    assert.equal(res.citations[0].docId, 'custom-auth');
    assert.ok(computeGroundedness(res.answer, res.retrieved) > 0.7);
  });
});

describe('@cite-rag/core CI eval suite', () => {
  it('passes all RAG Triad quality gates on the golden dataset', async () => {
    const engine = new CiteRagEngine();
    const report = await runEvalSuite(
      (q) => engine.query(q),
      DEFAULT_GOLDEN_EVALS,
      DEFAULT_EVAL_THRESHOLDS
    );
    assert.equal(report.totalCases, 5);
    assert.equal(report.passedCases, 5);
    assert.equal(report.gatePassed, true);
    assert.ok(report.avgContextRecall >= 0.8);
    assert.ok(report.avgGroundedness >= 0.75);
    assert.equal(report.answerAccuracy, 1);
  });
});
