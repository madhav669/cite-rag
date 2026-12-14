import type { EvalCase, WorkspaceDoc } from './types.js';

/**
 * Default engineering workspace corpus for immediate demo, evals, and tests.
 */
export const DEFAULT_WORKSPACE_DOCS: WorkspaceDoc[] = [
  {
    id: 'nextjs-ssr-guide',
    title: 'Next.js 16 SSR & Caching Architecture',
    path: 'docs/nextjs-ssr.md',
    updatedAt: '2026-12-01',
    content: `# Next.js 16 SSR & Caching Architecture

## Server vs Client Boundaries
In Next.js 16 App Router, all components are React Server Components by default.
Browser globals like window, document, and localStorage must never be accessed during server rendering without a 'use client' directive or a typeof window !== 'undefined' guard.

## Async Dynamic APIs
Dynamic request APIs such as cookies(), headers(), and params are asynchronous in Next.js 15 and 16.
Always await cookies() and await headers() inside Server Components and Route Handlers.

## Image & Navigation Optimization
Replace legacy next/legacy/image imports with next/image and use next/link for internal routes to preserve Core Web Vitals (LCP and INP).`,
  },
  {
    id: 'design-system-governance',
    title: 'Design System Token & Governance Policy',
    path: 'docs/design-system.md',
    updatedAt: '2026-12-05',
    content: `# Design System Token & Governance Policy

## Semantic Design Tokens
Never hardcode raw hex colors like #3b82f6 or raw pixel spacing like 16px inside components.
Use CSS custom properties such as var(--dg-color-primary-500) and var(--dg-spacing-4) so light and dark themes adapt automatically.

## Component Primitives
Raw HTML interactive elements (<button>, <input>) are disallowed in feature modules.
Teams must use governed primitives from @cite-rag/ui-kit or @ds/ui, enforced automatically by design-guard in CI.`,
  },
  {
    id: 'thermal-printing-runbook',
    title: 'Warehouse Thermal Label Printing Protocol',
    path: 'docs/thermal-printing.md',
    updatedAt: '2026-11-28',
    content: `# Warehouse Thermal Label Printing Protocol

## TSPL2 Command Pipeline
Warehouse shipping labels are sent directly to TSC thermal printers using TSPL2 commands over a local bridge or WebSerial.
Each label payload specifies SIZE in millimeters, GAP spacing, CLS buffer clear, BARCODE 128 SKU encoding, and PRINT 1.

## Offline Resilience
Print jobs are queued locally in IndexedDB when warehouse Wi-Fi drops and flushed automatically upon reconnection without blocking packing stations.`,
  },
  {
    id: 'ci-eval-runbook',
    title: 'CI Quality Gates & Rollback Runbook',
    path: 'docs/ci-evals.md',
    updatedAt: '2026-12-10',
    content: `# CI Quality Gates & Rollback Runbook

## RAG Triad Evaluation Gates
Every pull request modifying retrieval, chunking, or prompt templates must pass the golden eval suite.
Minimum CI thresholds require Context Recall >= 0.80, Groundedness >= 0.75, and Answer Accuracy >= 0.80.

## Rollback Procedure
If production groundedness drops below 0.70 after a deployment, revert the release tag using git revert and re-run npm run eval before promoting.`,
  },
];

/**
 * Golden evaluation dataset covering answerable questions and out-of-scope abstention.
 */
export const DEFAULT_GOLDEN_EVALS: EvalCase[] = [
  {
    id: 'eval-1',
    question: 'How should cookies() and headers() be called in Next.js 16?',
    expectedDocIds: ['nextjs-ssr-guide'],
    mustContain: ['await'],
    shouldAbstain: false,
  },
  {
    id: 'eval-2',
    question: 'What CSS variables should replace hardcoded hex colors and pixel spacing?',
    expectedDocIds: ['design-system-governance'],
    mustContain: ['--dg-color-primary-500'],
    shouldAbstain: false,
  },
  {
    id: 'eval-3',
    question: 'How does the warehouse thermal printing system handle Wi-Fi drops?',
    expectedDocIds: ['thermal-printing-runbook'],
    mustContain: ['IndexedDB'],
    shouldAbstain: false,
  },
  {
    id: 'eval-4',
    question: 'What are the minimum CI thresholds for Context Recall and Groundedness?',
    expectedDocIds: ['ci-eval-runbook'],
    mustContain: ['0.80', '0.75'],
    shouldAbstain: false,
  },
  {
    id: 'eval-5-abstain',
    question: 'What is the quarterly revenue forecast for Mars orbital tourism?',
    expectedDocIds: [],
    shouldAbstain: true,
  },
];
