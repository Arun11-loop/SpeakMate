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
    api/                     JSON responses, bounded JSON, local auth, rate limiting
    speech/                 Web Speech capability checks and browser adapter
    audio/                  Web Audio measurements with explicit definitions
    ai/                     Server-side Gemini adapters and response schemas
    storage/                Versioned, validated LocalStorage adapter
    env/                    Server-only environment configuration
```

Phase 7A adds `src/lib/ai/gemini-config.ts`, `gemini-provider.ts`, and `live-instructions.ts`, plus Node-runtime handlers at `/api/health`, `/api/config`, and `/api/voice/token`. Phase 7B adds a browser Live feature under `src/features/practice/live/` and `public/live-audio-capture-worklet.js`. The server provider remains server-only and initializes lazily; the browser SDK receives only a short-lived constrained token. Phase 7C adds optional post-session text feedback; progress persistence remains out of scope.

Create feature modules incrementally as each phase is approved; this outline is a target structure, not a requirement to create empty folders now.

## Boundaries and data flow

- **UI and orchestration:** App Router pages and feature components manage the practice experience. Browser-only APIs belong in client components or client-side adapters.
- **Speech input:** a speech adapter reports availability, permission, and recognition state before starting. The Web Speech API is the zero-key path and can vary by browser. Typed practice remains available when recognition is unsupported or denied. `GET /api/config` reports this as `features.browserSpeech.fallbackAvailable: true`; server-side browser capability is `unknown`, and the browser performs its own recognition check.
- **Audio observations:** the Web Audio API may derive clearly defined measures from an actual local audio session. It must not infer traits that the signal cannot support; show limitations beside results.
- **AI services:** the official `@google/genai` SDK is used by the server-only token provider and, after explicit learner consent, by the browser Live client. `GET /api/health` and `GET /api/config` make no provider requests. The token route checks the existing typed scenario configuration, uses an allowlisted server model, requests a single-use constrained ephemeral token, and applies a short request timeout. The permanent `GEMINI_API_KEY` is never returned to or logged by the browser. The config response reports provider verification as `not-checked`; a configured key does not imply Gemini is reachable or that the model is available to the account.
- **Token endpoint boundary:** token issuance is disabled by default, development-only, and the npm dev script binds Next.js to `127.0.0.1`. The route also requires a same-origin loopback request and a separate local bearer secret of at least 32 characters. Host and Origin checks are CSRF/loopback checks, not authentication. A process-local limit allows at most five token requests per minute. No token endpoint is enabled in production.
- **Gemini data flow:** the token request includes only the selected scenario's existing prompt/objective and its validated difficulty, language, and audience context. It does not accept learner transcripts or audio. In Phase 7B, a learner can explicitly start a Live session after reading the Google processing/data-use disclosure and providing consent. The browser requests microphone audio only after that action, converts mono input to PCM16 at 16 kHz, and streams it directly to Google using the ephemeral token. PCM output is played from memory. Audio is not written to disk or retained by SpeakMate; coach and learner transcriptions stay in page memory and are cleared on navigation away. The Live session uses an eight-minute local cap and closes the socket, audio nodes, context, microphone tracks, and timers on stop, finish, error, cancellation, or unmount. No automatic reconnect is attempted.
- **Live transcripts and measurements:** input and output transcription are enabled in the constrained session config and presented as separate learner and coach messages. Only original finalized learner transcription is used for recognized word and conservative filler counts; coach words and corrected text are excluded. Gemini transcription can misrecognize speech, so counts are labeled as recognition-based observations rather than complete records or quality scores. Pace is unavailable because no reliable learner-only speaking duration is measured. Coach language is conversational and not shown as a measured result.
- **Session results:** `useVoicePractice` snapshots each completed session into a typed in-memory result with a baseline/retry marker, raw transcript review entries, measured timing, and derived analytics. Results are not persisted and are cleared on navigation away from the studio.
- **Speech analytics:** `session-analytics.ts` counts words and conservative filler tokens from original browser-recognized text only. It excludes typed turns, distinguishes complete from incomplete responses, rejects invalid duration values, and returns `null` where a measurement is unavailable. Pace is an estimate over active listening time, which can include silence. The engine makes no claims about confidence, emotion, intelligence, accent, pronunciation, or precise pauses.
- **Feedback:** `session-analysis.tsx` displays the evidence and the shared feedback panel provides one rule-based coaching fallback. Both practice modes also render a shared feedback panel. `feedback-client.ts` builds a bounded completed-response payload, and `feedback-contract.ts` checks request shape and exact learner quotes against the specified response IDs. `gemini-feedback-provider.ts` requests structured JSON server-side. The feedback panel remounts when session/configuration/evidence changes and cancels pending requests. Rule-based coaching remains available without credentials. The route is development-only, same-origin loopback, bearer-protected and limited to ten provider attempts per process per minute. Quote validation proves text presence, not the correctness of the model’s interpretation. No transcript or feedback persistence is added. Thresholds are prototype prompts rather than universal communication targets. The earlier whole-session comparison contract remains reserved; Phase 5 adds a controlled, same-question comparison instead.
- **Longer-term progress:** the opt-in versioned LocalStorage adapter saves validated, bounded summaries only; raw responses remain in memory. No account or database is required for the current prototype.

## Configuration and runtime

- Next.js, React, TypeScript, Tailwind CSS, ESLint, and npm are the only baseline dependencies.
- `.env.example` documents optional server-only integration settings. `GEMINI_LIVE_ENABLED` defaults to `false`; a local issuer secret is required in addition to the API key. The app must build and start when these settings are absent.
- Model identifiers are configurable but validated against the documented Phase 7A allowlist. The current default Live model is `gemini-3.8-live`; `gemini-3.1-flash-live-preview` is retained as a legacy preview option. The feedback model is `gemini-3.5-flash-lite`, with an optional local-only feedback endpoint.
- The installed `@google/genai` 3.6.1 SDK's constrained-token Live connection path and the existing `Tokens.create` provider both use the shared `GEMINI_LIVE_API_VERSION` (`v1alpha`). Current Google Live ephemeral-token materials also describe a `v1beta` connection flow. This repository keeps the installed SDK/provider versions aligned and does not claim real provider compatibility until a consented, zero-cost manual session has been approved and verified. Re-check the official docs and SDK when upgrading.
- Use system fonts to avoid network-dependent font downloads during production builds.
- The reviewer package uses a multi-stage Node 24 Debian Linux image, locked npm installation and non-root Next.js production runtime. Compose publishes port 3000 on host loopback, uses the keyless health endpoint, and explicitly disables Gemini. The build context allowlist excludes environment files and unrelated local files. GitHub Actions builds and smoke-checks this package without credentials; real container verification is a separate acceptance gate. Docker is not required for local development.

### Phase 5: controlled Growth Loop

- `src/features/growth/growth-loop.ts` captures immutable, completed samples and derives comparable deltas from the existing original-recognition analytics. Only the same fixed question and browser speech source produce speech deltas. No whole-session Live/browser comparison is attempted. Short filler samples and unavailable pace remain null.
- `growth-loop-panel.tsx` is mounted in the keyed feedback review for both practice modes. It snapshots the current coaching goal and technique, then uses a fresh instance of `useVoicePractice(scenario, singlePrompt)` per focused drill. The original studio remains unchanged; the drill starts only after original closing playback and any pending feedback request finish. The baseline is either the completed first scripted response or a new calibration after coaching. The transfer prompt differs from the fixed comparison question and original scripted follow-ups.
- On accept, the component stores the reviewed response and original-recognition measurements in React memory. Restart, cancellation, session/evidence change and navigation remove the relevant drill state; hook cleanup stops recognition/playback. No raw response persistence, extra Gemini calls or new authorization paths. Transfer uses an explicitly self-reported reflection; no automated mastery claim. Previous coaching remains reviewable; a rescue cue can be requested in retry and transfer, and requests are counted across restarts. Full microphone/interaction verification remains a manual acceptance gate.
- Live coach context is conservatively associated only with the immediately following learner turn; missing or ambiguous context is not reliable evidence that an answer was irrelevant or too short.

### Phases 6/8: adaptive support and local profile

`features/coaching` contains fixed scenario scaffolds and a pure difficulty recommendation policy. Browser Studio uses the selected support level; Growth Loop starts retry and transfer without automatic cues and tracks rescue requests. Live support remains prompt guidance. `features/profile` builds allowlisted summaries from completed session analytics and controlled browser drill comparisons, validates versioned local storage, deduplicates by session ID, limits history to 40 and exposes explicit save/clear controls. No new provider calls or credentials. Recommendation uses self-report and observed in-app hint requests, not independent validation of skill.
