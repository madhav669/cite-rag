import { createServer, type IncomingMessage } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CiteRagEngine,
  DEFAULT_EVAL_THRESHOLDS,
  DEFAULT_GOLDEN_EVALS,
  createEnvLLMGenerator,
  runEvalSuite,
  type WorkspaceDoc,
} from '@cite-rag/core';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

class BadRequestError extends Error {}
const MAX_BODY_BYTES = 1024 * 1024;

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new BadRequestError('Request body exceeds 1 MB limit');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new BadRequestError('Invalid JSON request body');
  }
}

/**
 * Starts the Citation-Grounded RAG Workspace HTTP + SSE Streaming server.
 */
export async function startCiteRagServer(
  port = 4320
): Promise<{ port: number; close: () => void; engine: CiteRagEngine }> {
  const engine = new CiteRagEngine({ llm: createEnvLLMGenerator() });
  const currentDir = fileURLToPath(new URL('.', import.meta.url));
  const webDist = resolve(currentDir, '../../../apps/web/dist');

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      if (url.pathname === '/api/docs' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            docs: engine.listDocs(),
            chunks: engine.listChunks(),
          })
        );
        return;
      }

      if (url.pathname === '/api/docs' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const title = String(body.title ?? '').trim();
        const content = String(body.content ?? '').trim();
        if (!title || !content) {
          throw new BadRequestError('Both "title" and "content" are required.');
        }
        const id =
          String(body.id ?? '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-') || `doc-${Date.now()}`;
        const doc: WorkspaceDoc = {
          id,
          title,
          path: String(body.path ?? `docs/${id}.md`),
          content,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        const createdChunks = engine.addDoc(doc);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ doc, chunkCount: createdChunks.length }));
        return;
      }

      if (url.pathname === '/api/query' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const question = String(body.question ?? '').trim();
        if (!question) throw new BadRequestError('"question" is required.');
        const topK = Number(body.topK ?? 4);
        const result = await engine.query(question, Number.isFinite(topK) ? topK : 4);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
        return;
      }

      if (url.pathname === '/api/query/stream' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const question = String(body.question ?? '').trim();
        if (!question) throw new BadRequestError('"question" is required.');
        const result = await engine.query(question, Number(body.topK ?? 4));

        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });

        const words = result.answer.split(' ');
        for (let i = 0; i < words.length; i++) {
          const token = (i === 0 ? '' : ' ') + words[i];
          res.write(`event: token\ndata: ${JSON.stringify({ token })}\n\n`);
        }
        res.write(`event: complete\ndata: ${JSON.stringify(result)}\n\n`);
        res.end();
        return;
      }

      if (url.pathname === '/api/eval' && req.method === 'POST') {
        const report = await runEvalSuite(
          (q) => engine.query(q),
          DEFAULT_GOLDEN_EVALS,
          DEFAULT_EVAL_THRESHOLDS
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(report));
        return;
      }

      // Serve built web app safely (preventing path traversal)
      if (existsSync(webDist)) {
        const relPath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
        const candidate = resolve(webDist, relPath);
        const isWithinDist = candidate.startsWith(webDist + sep);
        const targetFile =
          isWithinDist && existsSync(candidate) && statSync(candidate).isFile()
            ? candidate
            : join(webDist, 'index.html');
        const ext = extname(targetFile);
        const content = await readFile(targetFile);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
        res.end(content);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      const status = err instanceof BadRequestError ? 400 : 500;
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
  });

  await new Promise<void>((resolveListen) => {
    server.listen(port, '127.0.0.1', () => resolveListen());
  });
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  return {
    port: actualPort,
    close: () => server.close(),
    engine,
  };
}
