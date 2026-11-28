# SpeakMate

**From knowledge to expression. From assistance to independence.**

SpeakMate is a voice-first communication practice prototype for Indian college students, graduates, placement aspirants, and young professionals. It keeps the learner in control and supports the Growth Loop: **Speak → Analyze → Coach → Retry → Compare → Transfer**.

## Current prototype

The app includes four practice scenarios, browser speech recognition and synthesis, typed fallback, speech measurements based on recognized text, and a post-session review with rule-based suggestions. Gemini Live streaming and AI feedback are not connected to the practice UI. Phase 7A adds a keyless API foundation and a guarded local token endpoint; it does not make provider calls during startup, health checks, config checks, tests, or builds.

## Requirements and local development

- Node.js 24 or newer
- npm 11 or newer

```bash
npm install
npm run dev
```

The development server binds to `127.0.0.1:3000`. Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The app starts without API credentials or a database.

## API foundation

- `GET /api/health` — lightweight keyless health check.
- `GET /api/config` — safe feature configuration; it does not verify provider availability.
- `POST /api/voice/token` — disabled by default and restricted to authorized loopback development. It requests a real Gemini ephemeral token only when explicitly configured and called.

See [API_TESTING.md](API_TESTING.md) before making any manual provider request. Do not run that request without explicit approval. Never put the permanent API key in a `NEXT_PUBLIC_*` variable or commit `.env.local`.

## Verify

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm audit
npm audit --omit=dev
```

See [PRODUCT_SPEC.md](PRODUCT_SPEC.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), [TESTING.md](TESTING.md), and [AGENTS.md](AGENTS.md) for product scope, technical boundaries, phase gates, and verification policy.
