# SpeakMate development plan

The plan keeps the prototype runnable without paid services or credentials. A phase is complete only when its acceptance criteria are met and reported. Work beyond Phase 1 requires user approval.

## Phase 1 — Foundation (current phase)

- Scaffold Next.js App Router with TypeScript, Tailwind CSS, ESLint, and npm.
- Add product, architecture, and development guidance; configure environment and Git hygiene.
- Replace the starter screen with a small SpeakMate status page.

**Acceptance:** the app starts without credentials; the page shows the product name, tagline, and development status; lint, TypeScript, and production build complete successfully; startup is checked locally; no external font fetch is needed.

## Phase 2 — Practice shell and scenario design

- Establish accessible navigation and a compact practice flow for a few placement and early-career scenarios.
- Define typed scenario, attempt, and learner settings contracts before building feedback UI.
- Support keyboard use, visible focus, clear mic permission messaging, and a non-voice interaction path.

**Acceptance:** a learner can choose a scenario and understand the practice steps; all controls work with keyboard navigation; voice is not claimed as available before a support check; the app still works without secrets or a database.

## Phase 3 — Keyless speaking practice

- Add a browser capability adapter for Web Speech recognition and honest unsupported/denied/error states.
- Let learners complete a practice attempt, review the recognized transcript, edit it if needed, and retry.
- Keep typed input available when microphone speech recognition cannot be used.

**Acceptance:** no microphone permission is requested until the learner starts voice practice; results are explicitly identified as browser speech recognition; unsupported browsers can complete typed practice; the main path works with no API key.

## Phase 4 — Growth Loop and grounded coaching

- Implement Speak, Analyze, Coach, Retry, Compare, and Transfer as a clear sequence.
- Start with transparent observations derived from available attempt data; optionally add Gemini text feedback through a server-only route.
- Capture before/after evidence and let the learner decide whether feedback was useful.

**Acceptance:** each coaching point links to evidence or is labeled as a suggestion; unavailable analysis is not filled with invented scores; a learner can retry and compare attempts; absence or failure of Gemini leaves practice usable.

## Phase 5 — Adaptive difficulty and communication transfer

- Add adjustable hints, complexity, time pressure, and coaching depth, then reduce assistance as learners progress.
- Include engineering-to-nontechnical explanation scenarios and English–Kannada support for instructions or scaffolding.
- Avoid equating accent with communication ability.

**Acceptance:** learners can see and control difficulty; assistance changes are understandable; technical concepts can be practiced for distinct audiences; language help does not replace the learner's own response.

## Phase 6 — Local profile and optional real-time AI

- Persist a small, versioned learner profile and attempt history in LocalStorage.
- Add optional Gemini Live conversations behind a server-side integration boundary and clear availability state.
- Keep a keyless practice mode and allow local progress to be cleared.

**Acceptance:** saved progress survives reload on the same browser and can be cleared; no profile requires an account; missing AI credentials do not prevent startup; real-time voice is shown as available only after a successful connection.

## Phase 7 — Submission hardening

- Add Docker Compose and a GitHub Actions workflow that builds the container without requiring local Docker Desktop.
- Review accessibility, privacy copy, responsive behavior, error states, and setup instructions.
- Publish the approved prototype to a public GitHub repository.

**Acceptance:** the CI workflow builds the Docker image; the documented keyless path works; optional secrets are not in Git history or client bundles; the repository includes setup and demo instructions.

## Time and scope guardrail

The hackathon deadline is **November 30, 2026 at 11:59 PM** with no additional development budget. Prefer a reliable keyless Growth Loop and a small number of scenarios over unfinished integrations. Gemini features remain optional. This plan is a sequence of acceptance gates, not a commitment to ship every stretch feature before the deadline.
