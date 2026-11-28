# SpeakMate development plan

The plan keeps the prototype runnable without paid services or credentials. A phase is complete only when its acceptance criteria are met and reported. Work proceeds only on phases approved by the user.

## Phase 1 — Foundation (implemented)

- Scaffold Next.js App Router with TypeScript, Tailwind CSS, ESLint, and npm.
- Add product, architecture, and development guidance; configure environment and Git hygiene.
- Replace the starter screen with a small SpeakMate status page.

**Acceptance:** the app starts without credentials; the page shows the product name, tagline, and development status; lint, TypeScript, and production build complete successfully; startup is checked locally; no external font fetch is needed.

## Phase 2 — Practice shell and scenario design (implemented)

- Establish accessible navigation and a compact practice flow for a few placement and early-career scenarios.
- Define typed scenario, attempt, and learner settings contracts before building feedback UI.
- Support keyboard use, visible focus, clear mic permission messaging, and a non-voice interaction path.

**Acceptance:** a learner can choose a scenario and understand the practice steps; all controls work with keyboard navigation; voice is not claimed as available before a support check; the app still works without secrets or a database.

## Phase 3 — Keyless speaking practice (implemented)

- Add a browser capability adapter for Web Speech recognition and honest unsupported/denied/error states.
- Let learners complete a practice attempt, review the recognized transcript, edit it if needed, and retry.
- Keep typed input available when microphone speech recognition cannot be used.

**Acceptance:** no microphone permission is requested until the learner starts voice practice; results are explicitly identified as browser speech recognition; unsupported browsers can complete typed practice; the main path works with no API key.

## Phase 4 — Evidence-based speech analytics and post-session analysis (implemented)

- Count words, conservative filler words and potential filler phrases from original browser-recognized text; estimate speaking pace only where enough finalized speech and measured listening time are available.
- Separate typed responses, corrected transcript text, incomplete responses, completed listening time, and unassigned listening time.
- Show a responsive post-session analysis with response details, methodology, unavailable states, and one transparent rule-based practice suggestion.
- Keep a typed result model for baseline and retry attempts and a future comparison contract. Results remain in memory; the controlled retry/compare/transfer implementation is described in Phase 5 below.

**Acceptance:** completed or early-finished sessions produce a result from actual session data; typed text and corrections do not affect speech measurements; invalid, missing, zero, incomplete, or too-short values never create fabricated metrics; rule triggers are disclosed as prototype prompts, not universal targets. Vitest, lint, TypeScript, production build and dependency audits pass; real-browser speech behavior still requires manual validation.

## Phase 5 — Controlled Growth Loop (implemented)

- Start from either completed review, select the active coaching goal/technique, and use a single fixed browser question for a reference and independent retry. Reuse an eligible first scripted response; otherwise collect a separately labeled post-coaching calibration, including after Gemini Live.
- Compare comparable original recognition measurements; preserve unavailable values and typed/text-only review. Offer a fresh scenario-specific transfer prompt and an explicitly self-reported reflection. All state is page-local; no credentials or extra provider requests are required.
- Acceptance: complete voice and typed paths, compare same-question samples, reject incomplete/mismatched samples, check cleanup/cancellation, ensure the goal and session remain isolated, and complete transfer without claiming verified mastery. Run full Vitest/lint/typecheck/build locally before merging.

### Adaptive difficulty and communication transfer (Phases 6/8)

- Implement level-specific browser scaffolds, optional counted rescue hints and learner-controlled next-session recommendations. Complexity/time pressure are deferred.
- Include engineering-to-nontechnical explanation scenarios and English–Kannada support for instructions or scaffolding.
- Avoid equating accent with communication ability.

**Acceptance:** learners can see and control difficulty; assistance changes are understandable; technical concepts can be practiced for distinct audiences; language help does not replace the learner's own response.

## Phase 8 — Local profile (combined with Phase 6 adaptive coaching)

- Opt-in save of bounded, versioned summary history in LocalStorage; no raw transcripts or audio.
- Preserve the already implemented optional Gemini Live integration; do not alter its audio engine.
- Keep a keyless practice mode and allow local progress to be cleared.

**Acceptance:** saved progress survives reload on the same browser and can be cleared; no profile requires an account; missing AI credentials do not prevent startup; real-time voice is shown as available only after a successful connection.

## Phase 9 — Docker packaging and submission hardening

- Package the production app with Docker Compose and a keyless GitHub Actions container smoke workflow; verify both on a Docker-enabled host before claiming delivery.
- Review accessibility, privacy copy, responsive behavior, error states, and setup instructions.
- Publish the approved prototype to a public GitHub repository.

**Acceptance:** the CI workflow builds the Docker image; the documented keyless path works; optional secrets are not in Git history or client bundles; the repository includes setup and demo instructions.

### Phase 7A — Secure Gemini API foundation (implemented)

- Add the official server-side Gemini SDK with validated model configuration and lazy initialization.
- Add keyless health and safe configuration endpoints, plus a local-development-only ephemeral token issuer.
- Keep token issuance disabled by default, authenticate it with a separate local bearer secret, and constrain tokens to one short-lived session and an approved Live model/configuration.
- Add mocked tests and Thunder Client instructions. Do not make real Gemini calls as part of tests or builds.

**Acceptance:** all existing practice behavior remains keyless; health/config endpoints make no external requests; the token endpoint rejects production, non-loopback, cross-origin, unauthorized, oversized, and invalid requests; provider errors are sanitized; test, lint, typecheck, build, dependency audits, and whitespace checks pass.

### Phase 7B — Live session experience (implemented; manual provider verification pending)

- Add an optional client Live connection flow using the single-use short-lived token; keep the permanent API key on the server and retain the credential-free browser/typed fallback.
- Require explicit in-page consent before requesting microphone access or sending audio. Explain Google's processing and free-tier data-use terms; do not save raw audio, token secrets or transcripts beyond the current page session.
- Convert mono audio to PCM16/16 kHz, stream it with the installed SDK, play PCM output, and keep coach text separate from learner transcription. Release all resources on stop, finish, error, cancel, or unmount; do not reconnect automatically.
- Keep analysis limited to original finalized learner transcription counts. Report speaking pace unavailable because learner-only speaking time is not measured.
- Verify model access, regional/account availability, free-tier quotas and zero-cost operation manually only after explicit approval. No real provider request or microphone session is part of automated checks.

**Acceptance:** learners understand when audio leaves the browser and consent before capture; missing credentials or provider failures leave the existing keyless experience usable; token/model configuration is constrained to the approved client session; audio/transcript cleanup and error paths are verified in automated unit tests; no model output is presented as measured analytics. Real provider and microphone behavior remains pending an approved manual browser check.

### Phase 7C — Optional personalized feedback (implemented; verification pending)

- Provide qualitative, evidence-linked coaching in both completed-session reviews, using the existing server-side Gemini SDK and an independently enabled local feedback endpoint.
- Require explicit consent and local bearer authorization; validate bounded completed-response data and grounded structured output. Preserve keyless rule-based coaching and reset feedback when session evidence changes.
- Acceptance requires passing automated regression checks plus an explicitly approved real feedback request and browser session-isolation check. No acoustic, confidence or objective AI scores. The full retry/compare/transfer loop and profile are not part of this phase.

## Time and scope guardrail

The hackathon deadline is **November 30, 2026 at 11:59 PM** with no additional development budget. Prefer a reliable keyless Growth Loop and a small number of scenarios over unfinished integrations. Gemini features remain optional. This plan is a sequence of acceptance gates, not a commitment to ship every stretch feature before the deadline.
