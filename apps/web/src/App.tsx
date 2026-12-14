import { useEffect, useState } from 'react';
import { Badge, Button, Card, Input } from '@cite-rag/ui-kit';

interface Citation {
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

interface QueryResult {
  question: string;
  answer: string;
  citations: Citation[];
  groundedness: number;
  confidence: number;
  abstained: boolean;
}

interface WorkspaceDoc {
  id: string;
  title: string;
  path: string;
  updatedAt: string;
  content: string;
}

interface EvalReport {
  totalCases: number;
  passedCases: number;
  avgContextRecall: number;
  avgGroundedness: number;
  answerAccuracy: number;
  gatePassed: boolean;
  cases: Array<{
    id: string;
    question: string;
    passed: boolean;
    contextRecall: number;
    groundedness: number;
    answerCorrect: boolean;
    reasons: string[];
  }>;
}

type TabId = 'workspace' | 'corpus' | 'evals';

const PRESET_QUESTIONS = [
  'How should cookies() and headers() be called in Next.js 16?',
  'What CSS variables should replace hardcoded hex colors?',
  'How does the warehouse thermal printing system handle Wi-Fi drops?',
  'What is the quarterly revenue forecast for Mars orbital tourism?',
];

export function App() {
  const [tab, setTab] = useState<TabId>('workspace');
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>('auto');

  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);
  const [streamingText, setStreamingText] = useState('');
  const [result, setResult] = useState<QueryResult | null>(null);
  const [activeCite, setActiveCite] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [docs, setDocs] = useState<WorkspaceDoc[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');

  const [evalReport, setEvalReport] = useState<EvalReport | null>(null);

  useEffect(() => {
    document.documentElement.style.colorScheme = theme === 'auto' ? 'light dark' : theme;
  }, [theme]);

  async function refreshDocs() {
    try {
      const res = await fetch('/api/docs');
      const data = (await res.json()) as { docs: WorkspaceDoc[] };
      setDocs(data.docs ?? []);
    } catch {
      // ignore when offline
    }
  }

  useEffect(() => {
    void refreshDocs();
  }, []);

  async function askWorkspace(q = question) {
    setBusy(true);
    setStreamingText('');
    setResult(null);
    setActiveCite(null);
    try {
      const res = await fetch('/api/query/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });

      const reader = res.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          const evtLine = lines.find((l) => l.startsWith('event: '));
          const dataLine = lines.find((l) => l.startsWith('data: '));
          if (!evtLine || !dataLine) continue;
          const evtName = evtLine.slice(7).trim();
          const payload = JSON.parse(dataLine.slice(6));
          if (evtName === 'token') {
            setStreamingText((prev) => prev + payload.token);
          } else if (evtName === 'complete') {
            setResult(payload as QueryResult);
          }
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function ingestDoc() {
    if (!newTitle.trim() || !newContent.trim()) return;
    setBusy(true);
    try {
      await fetch('/api/docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle, content: newContent }),
      });
      setNewTitle('');
      setNewContent('');
      await refreshDocs();
    } finally {
      setBusy(false);
    }
  }

  async function runEvals() {
    setBusy(true);
    try {
      const res = await fetch('/api/eval', { method: 'POST' });
      const data = (await res.json()) as EvalReport;
      setEvalReport(data);
    } finally {
      setBusy(false);
    }
  }

  function renderAnswerWithCitations(text: string) {
    const parts = text.split(/(\[\d+\])/g);
    return parts.map((part, i) => {
      const match = part.match(/^\[(\d+)\]$/);
      if (!match) return <span key={i}>{part}</span>;
      const num = Number(match[1]);
      return (
        <Button
          key={i}
          variant="ghost"
          className="cite-pill"
          onClick={() => setActiveCite(num)}
          aria-label={`Inspect citation ${num}`}
        >
          [{num}]
        </Button>
      );
    });
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">CR</div>
          <div>
            <h1>CiteRAG Workspace</h1>
            <p>Citation-Grounded RAG, Hybrid BM25+RRF Retrieval & RAG Triad CI Evals</p>
          </div>
        </div>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <label htmlFor="theme-sel" className="muted">
            Theme
          </label>
          <select
            id="theme-sel"
            value={theme}
            onChange={(e) => setTheme(e.target.value as 'auto' | 'light' | 'dark')}
          >
            <option value="auto">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>
      </header>

      <div className="tablist" role="tablist" aria-label="CiteRAG views">
        <Button
          role="tab"
          id="tab-workspace"
          aria-selected={tab === 'workspace'}
          onClick={() => setTab('workspace')}
        >
          Grounded Workspace
        </Button>
        <Button
          role="tab"
          id="tab-corpus"
          aria-selected={tab === 'corpus'}
          onClick={() => setTab('corpus')}
        >
          Document Corpus ({docs.length})
        </Button>
        <Button
          role="tab"
          id="tab-evals"
          aria-selected={tab === 'evals'}
          onClick={() => setTab('evals')}
        >
          CI Eval Pipeline
        </Button>
      </div>

      <section role="tabpanel" aria-labelledby="tab-workspace" hidden={tab !== 'workspace'}>
        <div className="toolbar">
          <Input
            aria-label="Ask workspace question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            style={{ flex: 1, minWidth: 260 }}
            placeholder="Ask a question grounded in your workspace docs..."
          />
          <Button variant="primary" onClick={() => void askWorkspace()} disabled={busy}>
            {busy ? 'Streaming...' : 'Ask Workspace'}
          </Button>
        </div>

        <div className="toolbar">
          <span className="muted">Try:</span>
          {PRESET_QUESTIONS.map((pq, idx) => (
            <Button
              key={idx}
              variant="secondary"
              onClick={() => {
                setQuestion(pq);
                void askWorkspace(pq);
              }}
            >
              {pq.slice(0, 38)}...
            </Button>
          ))}
        </div>

        <div className="grid-2">
          <Card>
            <h2>
              Grounded Answer{' '}
              {result && (
                <>
                  <Badge tone={result.abstained ? 'warning' : 'success'}>
                    {result.abstained ? 'Abstained (Low Evidence)' : `Groundedness ${(result.groundedness * 100).toFixed(0)}%`}
                  </Badge>{' '}
                  {!result.abstained && (
                    <Badge tone="accent">Confidence {(result.confidence * 100).toFixed(0)}%</Badge>
                  )}
                </>
              )}
            </h2>
            <div className="answer-box">
              {streamingText
                ? renderAnswerWithCitations(streamingText)
                : <span className="muted">Ask a question to stream a citation-grounded answer.</span>}
            </div>
          </Card>

          <Card>
            <h2>Evidence Inspector ({result?.citations.length ?? 0})</h2>
            {!result || result.citations.length === 0 ? (
              <p className="muted">
                {result?.abstained
                  ? 'No sufficiently relevant chunks found — abstained to prevent hallucination.'
                  : 'Citations will appear here. Click any [n] pill to highlight its source chunk.'}
              </p>
            ) : (
              result.citations.map((c) => (
                <div
                  key={c.chunkId}
                  className={`evidence-item ${activeCite === c.index ? 'active' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <strong>
                      [{c.index}] {c.docTitle}
                    </strong>
                    <Badge tone="neutral">
                      L{c.startLine}–{c.endLine}
                    </Badge>
                  </div>
                  <div className="muted" style={{ marginBottom: 4 }}>
                    Section: {c.heading}
                  </div>
                  <div style={{ fontSize: '0.84rem' }}>{c.excerpt}</div>
                </div>
              ))
            )}
          </Card>
        </div>
      </section>

      <section role="tabpanel" aria-labelledby="tab-corpus" hidden={tab !== 'corpus'}>
        <div className="grid-2">
          <Card>
            <h2>Indexed Workspace Documents</h2>
            {docs.map((d) => (
              <div key={d.id} className="evidence-item">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{d.title}</strong>
                  <Badge tone="neutral">{d.path}</Badge>
                </div>
                <p className="muted" style={{ margin: '6px 0 0' }}>
                  {d.content.slice(0, 140)}...
                </p>
              </div>
            ))}
          </Card>

          <Card>
            <h2>Ingest New Document</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              <Input
                aria-label="Document Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., WebAuthn Passkey Spec"
              />
              <textarea
                aria-label="Document Markdown Content"
                rows={8}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="# Heading&#10;Write markdown content to chunk and index..."
              />
              <Button variant="primary" onClick={() => void ingestDoc()} disabled={busy}>
                Ingest & Re-Index
              </Button>
            </div>
          </Card>
        </div>
      </section>

      <section role="tabpanel" aria-labelledby="tab-evals" hidden={tab !== 'evals'}>
        <div className="toolbar">
          <Button variant="primary" onClick={() => void runEvals()} disabled={busy}>
            Run Golden Eval Suite
          </Button>
          {evalReport && (
            <Badge tone={evalReport.gatePassed ? 'success' : 'danger'}>
              {evalReport.gatePassed ? 'CI Gate Passed' : 'CI Gate Failed'} (
              {evalReport.passedCases}/{evalReport.totalCases})
            </Badge>
          )}
        </div>

        {evalReport && (
          <>
            <div className="metrics-row">
              <Card>
                <div className="muted">Context Recall</div>
                <div className="metric-val">{(evalReport.avgContextRecall * 100).toFixed(0)}%</div>
              </Card>
              <Card>
                <div className="muted">Groundedness</div>
                <div className="metric-val">{(evalReport.avgGroundedness * 100).toFixed(0)}%</div>
              </Card>
              <Card>
                <div className="muted">Answer / Abstention Accuracy</div>
                <div className="metric-val">{(evalReport.answerAccuracy * 100).toFixed(0)}%</div>
              </Card>
            </div>

            <Card>
              <h2 id="eval-table-caption">Golden Dataset Results</h2>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="eval-table-caption"
                className="table-wrapper"
              >
                <table>
                  <thead>
                    <tr>
                      <th scope="col">ID</th>
                      <th scope="col">Question</th>
                      <th scope="col">Recall</th>
                      <th scope="col">Groundedness</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evalReport.cases.map((c) => (
                      <tr key={c.id}>
                        <th>{c.id}</th>
                        <td>{c.question}</td>
                        <td>{(c.contextRecall * 100).toFixed(0)}%</td>
                        <td>{(c.groundedness * 100).toFixed(0)}%</td>
                        <td>
                          <Badge tone={c.passed ? 'success' : 'danger'}>
                            {c.passed ? 'PASS' : 'FAIL'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </section>
    </div>
  );
}
