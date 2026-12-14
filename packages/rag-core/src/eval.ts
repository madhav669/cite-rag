import type {
  EvalCase,
  EvalCaseResult,
  EvalReport,
  EvalThresholds,
  QueryResult,
} from './types.js';

export const DEFAULT_EVAL_THRESHOLDS: EvalThresholds = {
  minContextRecall: 0.8,
  minGroundedness: 0.75,
  minAnswerAccuracy: 0.8,
};

/**
 * Evaluates a RAG engine against a golden dataset and computes RAG Triad metrics.
 */
export async function runEvalSuite(
  queryFn: (question: string) => Promise<QueryResult>,
  cases: EvalCase[],
  thresholds: EvalThresholds = DEFAULT_EVAL_THRESHOLDS
): Promise<EvalReport> {
  const results: EvalCaseResult[] = [];

  for (const testCase of cases) {
    const res = await queryFn(testCase.question);
    const reasons: string[] = [];

    // 1. Context Recall
    let contextRecall = 1;
    if (!testCase.shouldAbstain && testCase.expectedDocIds.length > 0) {
      const retrievedDocIds = new Set(res.retrieved.map((r) => r.chunk.docId));
      const hits = testCase.expectedDocIds.filter((id) => retrievedDocIds.has(id)).length;
      contextRecall = Number((hits / testCase.expectedDocIds.length).toFixed(3));
      if (contextRecall < 1) {
        reasons.push(
          `Expected doc(s) [${testCase.expectedDocIds.join(', ')}], got [${[...retrievedDocIds].join(', ')}]`
        );
      }
    }

    // 2. Groundedness
    const groundedness = res.groundedness;
    if (groundedness < thresholds.minGroundedness) {
      reasons.push(`Low groundedness: ${groundedness} < ${thresholds.minGroundedness}`);
    }

    // 3. Answer / Abstention accuracy
    let answerCorrect = true;
    if (testCase.shouldAbstain) {
      if (!res.abstained) {
        answerCorrect = false;
        reasons.push('Expected abstention on out-of-scope question, but engine answered.');
      }
    } else {
      if (res.abstained) {
        answerCorrect = false;
        reasons.push('Engine abstained on an answerable question.');
      } else if (testCase.mustContain && testCase.mustContain.length > 0) {
        const lowerAns = res.answer.toLowerCase();
        const missing = testCase.mustContain.filter(
          (kw) => !lowerAns.includes(kw.toLowerCase())
        );
        if (missing.length > 0) {
          answerCorrect = false;
          reasons.push(`Answer missing expected term(s): ${missing.join(', ')}`);
        }
      }
    }

    const passed = contextRecall >= 0.5 && groundedness >= thresholds.minGroundedness && answerCorrect;
    results.push({
      id: testCase.id,
      question: testCase.question,
      passed,
      contextRecall,
      groundedness,
      answerCorrect,
      abstained: res.abstained,
      reasons,
    });
  }

  const totalCases = results.length;
  const passedCases = results.filter((r) => r.passed).length;
  const avgContextRecall =
    totalCases > 0
      ? Number((results.reduce((s, r) => s + r.contextRecall, 0) / totalCases).toFixed(3))
      : 1;
  const avgGroundedness =
    totalCases > 0
      ? Number((results.reduce((s, r) => s + r.groundedness, 0) / totalCases).toFixed(3))
      : 1;
  const answerAccuracy =
    totalCases > 0
      ? Number((results.filter((r) => r.answerCorrect).length / totalCases).toFixed(3))
      : 1;

  const gatePassed =
    avgContextRecall >= thresholds.minContextRecall &&
    avgGroundedness >= thresholds.minGroundedness &&
    answerAccuracy >= thresholds.minAnswerAccuracy;

  return {
    totalCases,
    passedCases,
    avgContextRecall,
    avgGroundedness,
    answerAccuracy,
    gatePassed,
    thresholds,
    cases: results,
  };
}
