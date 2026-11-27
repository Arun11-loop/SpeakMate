# SpeakMate architecture

## Phase 1 baseline

The repository is a small Next.js App Router application. `src/app` owns route composition, the root layout, metadata, and global styling. The first page is a static status screen. It does not request microphone access, call an AI service, collect measurements, or persist learner data.

## Planned modular structure

```text
src/
  app/                     Routes, layouts, global styles, server route handlers
  components/              Shared accessible interface elements
  features/
    practice/               Scenario selection and practice session UI/state
    feedback/               Evidence-linked observations and coaching
    progress/               Growth Loop attempt history and comparisons
    profile/                Learner-controlled skill profile
  lib/
    speech/                 Web Speech capability checks and browser adapter
    audio/                  Web Audio measurements with explicit definitions
    ai/                     Server-side Gemini adapters and response schemas
    storage/                Versioned, validated LocalStorage adapter
    env/                    Server-only environment configuration
```

Create feature modules incrementally as each phase is approved; this outline is a target structure, not a requirement to create empty folders now.

## Boundaries and data flow

- **UI and orchestration:** App Router pages and feature components manage the practice experience. Browser-only APIs belong in client components or client-side adapters.
- **Speech input:** a speech adapter reports availability, permission, and recognition state before starting. The Web Speech API is the zero-key path and can vary by browser. Typed practice remains available when recognition is unsupported or denied.
- **Audio observations:** the Web Audio API may derive clearly defined measures from an actual local audio session. It must not infer traits that the signal cannot support; show limitations beside results.
- **AI services:** optional Gemini Live and text feedback calls go through server-side adapters or route handlers. Validate inputs and structured outputs; never expose `GEMINI_API_KEY` to a browser bundle. AI failure must leave keyless practice usable.
- **Progress:** a small, versioned LocalStorage adapter owns local persistence and handles missing or invalid data. No account or database is required for the prototype.
- **Feedback:** store the learner's attempt, evidence references, coaching points, and retry comparison as distinct data. Do not present unsupported scores or fabricated results.

## Configuration and runtime

- Next.js, React, TypeScript, Tailwind CSS, ESLint, and npm are the only baseline dependencies.
- `.env.example` documents optional server-only integration settings. The app must build and start when these settings are absent.
- Use system fonts to avoid network-dependent font downloads during production builds.
- The final delivery will add Docker Compose and a GitHub Actions Docker build check. Docker is not required for local Phase 1 development.
