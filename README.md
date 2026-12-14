<p align="center">
  <img src="docs/images/banner.jpg" alt="cite-rag — Citation-Grounded RAG Workspace & CI Eval Studio" width="100%" />
</p>

<h1 align="center">cite-rag</h1>

<p align="center">
  <strong>Citation-Grounded RAG Workspace with Hybrid BM25 + RRF Retrieval, Streaming Inline Citations, Abstention Guardrails, and RAG Triad CI Evals — built with <a href="https://github.com/madhav669/design-guard">design-guard</a>.</strong>
</p>

<p align="center">
  <a href="https://github.com/madhav669/cite-rag/actions/workflows/ci.yml"><img src="https://github.com/madhav669/cite-rag/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="https://github.com/madhav669/cite-rag/releases"><img src="https://img.shields.io/github/v/release/madhav669/cite-rag?color=2563eb" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-339933.svg" alt="Node 22+" />
</p>

---

## Why `cite-rag`?

Most AI demos stop at *"call an LLM and stream markdown."* Production AI products require **verifiable citations**, **refusal when evidence is missing**, and **automated CI eval gates** so prompt or chunking changes never silently break accuracy.

1. **Heading-Aware Chunker + Hybrid RRF Retriever:** Splits Markdown by headings with exact `startLine–endLine` spans and fuses **BM25** + **TF-IDF Cosine** via **Reciprocal Rank Fusion (RRF)**—deterministic offline, or enhanced with any OpenAI-compatible LLM (`CITE_RAG_LLM_API_KEY`).
2. **Streaming Inline Citations & Abstention Guard:** Streams tokens via SSE with clickable `[1]`, `[2]` citation pills linked to the Evidence Inspector, and abstains cleanly when evidence falls below threshold.
3. **RAG Triad CI Eval Pipeline (`cite-rag eval`):** Evaluates **Context Recall**, **Groundedness**, and **Answer / Abstention Accuracy** on every PR, failing CI if any metric regresses.
4. **Governed by `design-guard`:** All UI primitives live in `@cite-rag/ui-kit` using `--dg-*` tokens, enforced on every PR by [design-guard](https://github.com/madhav669/design-guard).

---

## Architecture

```mermaid
flowchart LR
  Web["apps/web (React 19 + Vite)"] -->|SSE / REST| Server["@cite-rag/server"]
  Web --> UIKit["@cite-rag/ui-kit (--dg-* tokens)"]
  Server --> Core["@cite-rag/core"]
  Core --> Chunker["Heading Chunker (line spans)"]
  Core --> Retriever["Hybrid BM25 + Cosine RRF"]
  Core --> Synth["Citation Synthesizer + Abstention"]
  Core --> Eval["CI Eval Gate (RAG Triad)"]
  DG["design-guard PR Gate"] -.->|checks| Web
```

---

## Monorepo Packages

| Package | Path | Description |
| :--- | :--- | :--- |
| `@cite-rag/core` | [`packages/rag-core`](packages/rag-core) | Heading chunker, Hybrid BM25+RRF retriever, citation synthesizer, abstention guard, and RAG Triad evals |
| `@cite-rag/ui-kit` | [`packages/ui-kit`](packages/ui-kit) | `design-guard` compliant React 19 UI primitives (`Button`, `Input`, `Badge`, `Card`) |
| `@cite-rag/server` | [`packages/server`](packages/server) | Node HTTP + SSE streaming server and `cite-rag` CLI (`serve`, `eval`) |
| `@cite-rag/web` | [`apps/web`](apps/web) | Accessible Citation-Grounded RAG Workspace, Corpus Manager, and Eval Studio |

---

## Quick Start

```bash
npm install
npm run build
npm test

# Run the RAG Triad CI Eval Gate
node packages/server/dist/bin.js eval

# Launch the CiteRAG Workspace UI (http://127.0.0.1:4320)
node packages/server/dist/bin.js serve --port 4320
```

## License

[MIT](LICENSE) © 2026 Madhav Sharma
