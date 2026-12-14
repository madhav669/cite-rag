#!/usr/bin/env node
import {
  CiteRagEngine,
  DEFAULT_EVAL_THRESHOLDS,
  DEFAULT_GOLDEN_EVALS,
  createEnvLLMGenerator,
  runEvalSuite,
} from '@cite-rag/core';
import { startCiteRagServer } from './index.js';

const [command, ...rest] = process.argv.slice(2);

if (command === 'eval') {
  const engine = new CiteRagEngine({ llm: createEnvLLMGenerator() });
  const report = await runEvalSuite(
    (q) => engine.query(q),
    DEFAULT_GOLDEN_EVALS,
    DEFAULT_EVAL_THRESHOLDS
  );
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.gatePassed ? 0 : 1);
} else if (command === 'serve' || !command) {
  const portIdx = rest.indexOf('--port');
  const port = portIdx !== -1 && rest[portIdx + 1] ? Number(rest[portIdx + 1]) : 4320;
  const srv = await startCiteRagServer(port);
  console.log(`CiteRAG Workspace running at http://127.0.0.1:${srv.port}`);
} else {
  console.log('Usage: cite-rag [serve --port 4320 | eval]');
  process.exit(1);
}
