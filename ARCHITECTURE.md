# SpeakMate architecture

## Current application baseline

The repository is a Next.js App Router application using React, TypeScript, Tailwind CSS and npm. `src/app` owns route composition, metadata, and global styling. The landing page links into scenario setup and a browser-based studio. Speech recognition and synthesis remain browser APIs; no AI service, account, or database is required. Session transcripts and Phase 4 results are held in client memory and cleared when the learner leaves the studio.

## Planned modular structure

```text
src/
  app/                     Routes, layouts, global styles, server route handlers
  components/              Shared accessible interface elements
  features/
    practice/               Scenarios, browser practice, session state and analysis
      session-analytics.ts  Pure typed transcript and timing measurements
      session-analysis.tsx  Accessible post-session review and rule-based suggestion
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
- **Session results:** `useVoicePractice` snapshots each completed session into a typed in-memory result with a baseline/retry marker, raw transcript review entries, measured timing, and derived analytics. Results are not persisted and are cleared on navigation away from the studio.
- **Speech analytics:** `session-analytics.ts` counts words and conservative filler tokens from original browser-recognized text only. It excludes typed turns, distinguishes complete from incomplete responses, rejects invalid duration values, and returns `null` where a measurement is unavailable. Pace is an estimate over active listening time, which can include silence. The engine makes no claims about confidence, emotion, intelligence, accent, pronunciation, or precise pauses.
- **Feedback:** `session-analysis.tsx` displays the evidence and one explicit rule-based practice suggestion. Thresholds are prototype prompts rather than universal communication targets. A typed comparison contract is reserved for future Growth Loop work; comparisons are not calculated yet.
- **Longer-term progress:** a versioned LocalStorage adapter remains a future feature. No account or database is required for the current prototype.

## Configuration and runtime

- Next.js, React, TypeScript, Tailwind CSS, ESLint, and npm are the only baseline dependencies.
- `.env.example` documents optional server-only integration settings. The app must build and start when these settings are absent.
- Use system fonts to avoid network-dependent font downloads during production builds.
- Docker Compose and a GitHub Actions Docker build check remain future delivery work. Docker is not required for local development.
