import type { DocumentChunk, RetrievedChunk } from './types.js';

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as',
  'and', 'or', 'not', 'it', 'this', 'that', 'what', 'which', 'who',
  'how', 'when', 'where', 'why', 'do', 'does', 'did', 'can', 'could',
  'should', 'would', 'will', 'has', 'have', 'had',
]);

/**
 * Tokenizes text into normalized lowercase terms without stopwords.
 */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * Hybrid BM25 + TF-IDF Cosine retriever fused via Reciprocal Rank Fusion (RRF).
 */
export class HybridRetriever {
  private chunks: DocumentChunk[] = [];
  private docFreq = new Map<string, number>();
  private termFreqs: Array<Map<string, number>> = [];
  private avgDocLen = 0;

  index(chunks: DocumentChunk[]): void {
    this.chunks = chunks;
    this.docFreq.clear();
    this.termFreqs = [];

    let totalLen = 0;
    for (const chunk of chunks) {
      const tokens = tokenize(`${chunk.heading} ${chunk.content}`);
      totalLen += tokens.length;
      const tf = new Map<string, number>();
      const seen = new Set<string>();

      for (const tok of tokens) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
        if (!seen.has(tok)) {
          seen.add(tok);
          this.docFreq.set(tok, (this.docFreq.get(tok) ?? 0) + 1);
        }
      }
      this.termFreqs.push(tf);
    }

    this.avgDocLen = chunks.length > 0 ? totalLen / chunks.length : 1;
  }

  search(query: string, topK = 4): RetrievedChunk[] {
    if (this.chunks.length === 0) return [];
    const qTokens = tokenize(query);
    if (qTokens.length === 0) return [];

    const N = this.chunks.length;
    const k1 = 1.5;
    const b = 0.75;

    const bm25Scores: number[] = [];
    const cosineScores: number[] = [];

    // Query TF-IDF vector
    const qVec = new Map<string, number>();
    for (const qt of qTokens) {
      const df = this.docFreq.get(qt) ?? 0;
      const idf = Math.log((N + 1) / (df + 0.5)) + 1;
      qVec.set(qt, (qVec.get(qt) ?? 0) + idf);
    }
    const qNorm = Math.sqrt([...qVec.values()].reduce((s, v) => s + v * v, 0)) || 1;

    for (let i = 0; i < N; i++) {
      const tf = this.termFreqs[i];
      const docLen = [...tf.values()].reduce((s, v) => s + v, 0) || 1;

      // BM25
      let bm25 = 0;
      for (const qt of qTokens) {
        const freq = tf.get(qt) ?? 0;
        if (freq === 0) continue;
        const df = this.docFreq.get(qt) ?? 0;
        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
        const denom = freq + k1 * (1 - b + b * (docLen / this.avgDocLen));
        bm25 += idf * ((freq * (k1 + 1)) / denom);
      }
      bm25Scores.push(bm25);

      // TF-IDF Cosine
      let dot = 0;
      let dSq = 0;
      for (const [term, freq] of tf.entries()) {
        const df = this.docFreq.get(term) ?? 0;
        const idf = Math.log((N + 1) / (df + 0.5)) + 1;
        const w = freq * idf;
        dSq += w * w;
        const qw = qVec.get(term);
        if (qw) dot += w * qw;
      }
      const dNorm = Math.sqrt(dSq) || 1;
      cosineScores.push(dot / (qNorm * dNorm));
    }

    // Rank by BM25 and Cosine separately, then fuse via RRF (k = 60)
    const bm25Order = [...Array(N).keys()].sort((a, b) => bm25Scores[b] - bm25Scores[a]);
    const cosOrder = [...Array(N).keys()].sort((a, b) => cosineScores[b] - cosineScores[a]);

    const bm25Rank = new Map<number, number>();
    const cosRank = new Map<number, number>();
    bm25Order.forEach((idx, r) => bm25Rank.set(idx, r + 1));
    cosOrder.forEach((idx, r) => cosRank.set(idx, r + 1));

    const rrfK = 60;
    const combined: RetrievedChunk[] = [];

    for (let i = 0; i < N; i++) {
      if (bm25Scores[i] === 0 && cosineScores[i] === 0) continue;
      const rrfScore =
        1 / (rrfK + (bm25Rank.get(i) ?? N)) + 1 / (rrfK + (cosRank.get(i) ?? N));
      combined.push({
        chunk: this.chunks[i],
        bm25Score: Number(bm25Scores[i].toFixed(4)),
        cosineScore: Number(cosineScores[i].toFixed(4)),
        rrfScore: Number(rrfScore.toFixed(6)),
      });
    }

    combined.sort((a, b) => b.rrfScore - a.rrfScore || b.bm25Score - a.bm25Score);
    return combined.slice(0, topK);
  }
}
