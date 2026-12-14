import { chunkDocument } from './chunker.js';
import { DEFAULT_WORKSPACE_DOCS } from './corpus.js';
import { HybridRetriever } from './retriever.js';
import { synthesizeGroundedAnswer } from './synthesizer.js';
import type {
  DocumentChunk,
  LLMGenerator,
  QueryResult,
  WorkspaceDoc,
} from './types.js';

export * from './types.js';
export * from './chunker.js';
export * from './retriever.js';
export * from './synthesizer.js';
export * from './eval.js';
export * from './corpus.js';

/**
 * OpenAI-compatible LLM generator using native fetch.
 */
export class OpenAICompatibleGenerator implements LLMGenerator {
  readonly name: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(opts: { apiKey: string; baseUrl?: string; model?: string }) {
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? 'https://api.openai.com/v1').replace(/\/$/, '');
    this.model = opts.model ?? 'gpt-4o-mini';
    this.name = `openai-compatible:${this.model}`;
  }

  async generate(systemPrompt: string, userPrompt: string): Promise<string> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM generation failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() ?? '';
  }
}

export function createEnvLLMGenerator(): LLMGenerator | undefined {
  const apiKey = process.env.CITE_RAG_LLM_API_KEY ?? process.env.OPENAI_API_KEY;
  if (!apiKey) return undefined;
  return new OpenAICompatibleGenerator({
    apiKey,
    baseUrl: process.env.CITE_RAG_LLM_BASE_URL,
    model: process.env.CITE_RAG_LLM_MODEL,
  });
}

/**
 * End-to-end Citation-Grounded RAG Engine.
 */
export class CiteRagEngine {
  private docs: WorkspaceDoc[] = [];
  private chunks: DocumentChunk[] = [];
  private readonly retriever = new HybridRetriever();
  private readonly llm?: LLMGenerator;

  constructor(options?: { docs?: WorkspaceDoc[]; llm?: LLMGenerator }) {
    this.llm = options?.llm;
    this.ingestDocs(options?.docs ?? DEFAULT_WORKSPACE_DOCS);
  }

  ingestDocs(docs: WorkspaceDoc[]): void {
    this.docs = [...docs];
    this.chunks = this.docs.flatMap((d) => chunkDocument(d));
    this.retriever.index(this.chunks);
  }

  addDoc(doc: WorkspaceDoc): DocumentChunk[] {
    const existingIdx = this.docs.findIndex((d) => d.id === doc.id);
    if (existingIdx >= 0) {
      this.docs[existingIdx] = doc;
    } else {
      this.docs.push(doc);
    }
    this.chunks = this.docs.flatMap((d) => chunkDocument(d));
    this.retriever.index(this.chunks);
    return this.chunks.filter((c) => c.docId === doc.id);
  }

  listDocs(): WorkspaceDoc[] {
    return this.docs;
  }

  listChunks(): DocumentChunk[] {
    return this.chunks;
  }

  async query(question: string, topK = 4): Promise<QueryResult> {
    const retrieved = this.retriever.search(question, topK);
    return synthesizeGroundedAnswer({
      question,
      retrieved,
      llm: this.llm,
    });
  }
}
