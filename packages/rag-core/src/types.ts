/**
 * A source document ingested into the RAG workspace.
 */
export interface WorkspaceDoc {
  id: string;
  title: string;
  path: string;
  content: string;
  updatedAt: string;
}

/**
 * A heading-aware chunk extracted from a WorkspaceDoc.
 */
export interface DocumentChunk {
  id: string;
  docId: string;
  docTitle: string;
  heading: string;
  content: string;
  startLine: number;
  endLine: number;
}

/**
 * A chunk scored and ranked by the Hybrid RRF Retriever.
 */
export interface RetrievedChunk {
  chunk: DocumentChunk;
  bm25Score: number;
  cosineScore: number;
  rrfScore: number;
}

/**
 * An inline citation linking a claim back to a specific DocumentChunk.
 */
export interface Citation {
  index: number;
  chunkId: string;
  docId: string;
  docTitle: string;
  heading: string;
  startLine: number;
  endLine: number;
  excerpt: string;
  score: number;
}

/**
 * Complete grounded response from CiteRagEngine.
 */
export interface QueryResult {
  question: string;
  answer: string;
  citations: Citation[];
  retrieved: RetrievedChunk[];
  groundedness: number;
  confidence: number;
  abstained: boolean;
  usedLlm: boolean;
}

/**
 * Optional LLM generator interface for abstractive citation-grounded synthesis.
 */
export interface LLMGenerator {
  readonly name: string;
  generate(systemPrompt: string, userPrompt: string): Promise<string>;
}

/**
 * A single golden evaluation case for CI quality gates.
 */
export interface EvalCase {
  id: string;
  question: string;
  expectedDocIds: string[];
  mustContain?: string[];
  shouldAbstain?: boolean;
}

/**
 * Per-case evaluation result.
 */
export interface EvalCaseResult {
  id: string;
  question: string;
  passed: boolean;
  contextRecall: number;
  groundedness: number;
  answerCorrect: boolean;
  abstained: boolean;
  reasons: string[];
}

/**
 * Configurable CI quality gate thresholds.
 */
export interface EvalThresholds {
  minContextRecall: number;
  minGroundedness: number;
  minAnswerAccuracy: number;
}

/**
 * Aggregate RAG Triad evaluation report.
 */
export interface EvalReport {
  totalCases: number;
  passedCases: number;
  avgContextRecall: number;
  avgGroundedness: number;
  answerAccuracy: number;
  gatePassed: boolean;
  thresholds: EvalThresholds;
  cases: EvalCaseResult[];
}
