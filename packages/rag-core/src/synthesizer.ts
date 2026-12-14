import type {
  Citation,
  LLMGenerator,
  QueryResult,
  RetrievedChunk,
} from './types.js';
import { tokenize } from './retriever.js';

export const ABSTENTION_MESSAGE =
  'Insufficient evidence in the workspace documents to answer this question reliably.';

/**
 * Computes lexical groundedness (0..1) of an answer against the cited chunks.
 */
export function computeGroundedness(
  answer: string,
  retrieved: RetrievedChunk[]
): number {
  const cleanAnswer = answer.replace(/\[\d+\]/g, '');
  const answerTokens = tokenize(cleanAnswer);
  if (answerTokens.length === 0) return 0;

  const evidenceTokens = new Set<string>();
  for (const r of retrieved) {
    for (const tok of tokenize(`${r.chunk.heading} ${r.chunk.content}`)) {
      evidenceTokens.add(tok);
    }
  }

  let supported = 0;
  for (const tok of answerTokens) {
    if (evidenceTokens.has(tok)) supported++;
  }
  return Number((supported / answerTokens.length).toFixed(3));
}

function buildCitations(retrieved: RetrievedChunk[]): Citation[] {
  return retrieved.map((r, idx) => ({
    index: idx + 1,
    chunkId: r.chunk.id,
    docId: r.chunk.docId,
    docTitle: r.chunk.docTitle,
    heading: r.chunk.heading,
    startLine: r.chunk.startLine,
    endLine: r.chunk.endLine,
    excerpt: r.chunk.content.slice(0, 220),
    score: r.cosineScore,
  }));
}

function deterministicExtractiveAnswer(
  question: string,
  retrieved: RetrievedChunk[]
): string {
  const qTokens = new Set(tokenize(question));
  const selectedSentences: Array<{ text: string; citeIndex: number; score: number }> = [];

  retrieved.forEach((r, idx) => {
    const rawLines = r.chunk.content
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').trim())
      .filter((l) => l.length > 15);

    for (const line of rawLines) {
      const lineTokens = tokenize(line);
      let overlap = 0;
      for (const t of lineTokens) {
        if (qTokens.has(t)) overlap++;
      }
      const overlapScore = overlap / Math.max(1, qTokens.size);
      const rankWeight = 1 / (1 + idx * 0.5);
      const score = overlapScore * rankWeight + (overlap > 0 ? 0.05 * rankWeight : 0);
      selectedSentences.push({ text: line, citeIndex: idx + 1, score });
    }
  });

  selectedSentences.sort((a, b) => b.score - a.score);
  const top = selectedSentences.slice(0, 3);
  if (top.length === 0) {
    return `${retrieved[0].chunk.content.slice(0, 180)} [1]`;
  }

  return top.map((s) => `${s.text.replace(/\.$/, '')} [${s.citeIndex}].`).join(' ');
}

/**
 * Synthesizes a citation-grounded answer with an abstention guard when evidence is weak.
 */
export async function synthesizeGroundedAnswer(params: {
  question: string;
  retrieved: RetrievedChunk[];
  minTopCosine?: number;
  minTopBm25?: number;
  llm?: LLMGenerator;
}): Promise<QueryResult> {
  const minTopCosine = params.minTopCosine ?? 0.12;
  const minTopBm25 = params.minTopBm25 ?? 0.6;
  const top = params.retrieved[0];

  if (
    !top ||
    (top.cosineScore < minTopCosine && top.bm25Score < minTopBm25)
  ) {
    return {
      question: params.question,
      answer: ABSTENTION_MESSAGE,
      citations: [],
      retrieved: params.retrieved,
      groundedness: 1,
      confidence: 0,
      abstained: true,
      usedLlm: false,
    };
  }

  const citations = buildCitations(params.retrieved);
  let answer: string;
  let usedLlm = false;

  if (params.llm) {
    usedLlm = true;
    const contextBlock = params.retrieved
      .map(
        (r, i) =>
          `[${i + 1}] (${r.chunk.docTitle} — ${r.chunk.heading})\n${r.chunk.content}`
      )
      .join('\n\n');

    answer = await params.llm.generate(
      'Answer ONLY using the numbered context chunks below. Cite every factual claim inline as [1], [2], etc. If the context does not answer the question, reply with "INSUFFICIENT_EVIDENCE".',
      `Context:\n${contextBlock}\n\nQuestion: ${params.question}`
    );

    if (answer.includes('INSUFFICIENT_EVIDENCE')) {
      return {
        question: params.question,
        answer: ABSTENTION_MESSAGE,
        citations: [],
        retrieved: params.retrieved,
        groundedness: 1,
        confidence: 0,
        abstained: true,
        usedLlm: true,
      };
    }
  } else {
    answer = deterministicExtractiveAnswer(params.question, params.retrieved);
  }

  const groundedness = computeGroundedness(answer, params.retrieved);
  const confidence = Number(
    Math.min(1, top.cosineScore * 0.6 + groundedness * 0.4).toFixed(3)
  );

  return {
    question: params.question,
    answer,
    citations,
    retrieved: params.retrieved,
    groundedness,
    confidence,
    abstained: false,
    usedLlm,
  };
}
