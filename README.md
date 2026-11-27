# SpeakMate

**From knowledge to expression. From assistance to independence.**

SpeakMate is a voice-first communication training prototype for Indian college students, graduates, placement aspirants, and young professionals. Its goal is to help learners speak for themselves through inclusive, evidence-based practice.

The current Phase 1 screen is a static project status page. Voice practice, AI conversations, feedback, measurements, and saved progress have not been implemented yet.

## Requirements

- Node.js 24 or newer
- npm 11 or newer

No API keys or database credentials are needed to install, build, or run the current application.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verify

```bash
npm run lint
npm run typecheck
npm run build
npm start
```

See [PRODUCT_SPEC.md](PRODUCT_SPEC.md) for the vision, [ARCHITECTURE.md](ARCHITECTURE.md) for planned module boundaries, [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for phases and acceptance criteria, and [AGENTS.md](AGENTS.md) for persistent project constraints.

Copy `.env.example` to `.env.local` only when a future server-side Gemini integration is being developed. Never put API secrets in client-side variables or commit them.
