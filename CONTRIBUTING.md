# Contributing to CiteRAG

Thank you for contributing to **cite-rag**!

## Development Setup

```bash
git clone https://github.com/madhav669/cite-rag.git
cd cite-rag
npm install
npm run build
npm test
```

## Pull Request Rules

- All PRs must target `main` (direct pushes to `main` are protected).
- `npm run build`, `npm run typecheck`, `npm test`, `cite-rag eval`, and Playwright E2E must pass in CI.
- All UI components in `apps/web/src` must use `@cite-rag/ui-kit` primitives and pass `design-guard check`.
