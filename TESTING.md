# SpeakMate testing policy

## Incremental verification

Run checks at the smallest useful layer while building a feature, then run the full project checks before completing the phase.

| Change | Verification approach |
| --- | --- |
| Scenario data, configuration types and validation | Prefer focused Vitest unit cases for valid choices, invalid values, required technical audiences, and URL serialization. If the registry is unavailable, use Node's built-in test runner for pure logic and document the fallback. |
| Page navigation and user-visible setup | Use Playwright to cover landing CTAs, all four scenario choices, difficulty and language selection, the conditional technical audience, Continue to Studio, keyboard operation, and invalid/missing configuration recovery. Include a narrow viewport check. |
| HTTP APIs, when introduced | Use Thunder Client for manual request/response checks, including missing inputs and error responses. Save reusable collections without secrets; Phase 2B has no API endpoints. |
| Source quality | Run `npm run lint` and `npm run typecheck` after implementation changes. |
| Production integration | Run `npm run build` before completing a phase. |
| Continuous integration | GitHub Actions should install from the lockfile and run lint, typecheck, Vitest, Playwright, and the production build as those suites are configured. Keep checks keyless and do not expose API secrets to browser tests. |

Prefer small tests for pure logic, then interaction coverage for complete user paths. A test should assert observable behavior rather than implementation details. Do not claim browser, speech, AI, persistence, or analytics capability from a passing build alone.

## Current infrastructure

- ESLint, TypeScript, Next.js build, npm and Vitest are configured. `npm test` runs one Vitest pass; `npm run test:watch` starts Vitest in watch mode.
- Vitest 5.1.2 and `@types/node` 24 are development dependencies. Playwright is not installed or configured in this workspace.
- Thunder Client is not used by Phase 2B or Phases 2C/3 because those phases add no HTTP API.
- No GitHub Actions workflow is present yet.

## Phase 2B verification results — 2026-11-27

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed. `/` was statically prerendered; `/practice` and `/studio` were partially prerendered with dynamic, streamed query-driven content.
- Scenario configuration logic — passed a one-off Node check for all four scenario configuration round-trips, including the technical audience; it also rejected a missing technical audience, invalid scenario and language values, and an audience attached to a nontechnical scenario. Node printed its `MODULE_TYPELESS_PACKAGE_JSON` performance warning while importing the TypeScript module; the command exited successfully.
- Browser and HTTP interaction checks — not completed. The computer-use inventory returned no browser or app windows. Local HTTP requests to the existing development server and a temporary production server timed out in this environment. The existing dev process was left untouched; no result is claimed for rendered click-through behavior.

Vitest, Playwright and Thunder Client checks above are policy for their relevant layers; they were not run for Phase 2B. No test suite or testing dependency was added for that phase.

## Phase 2C and Phase 3 verification — 2026-11-28

- Scenario URL initialization — passed: `scenario=technical-project` resolved to the Technical Project scenario.
- Studio configuration transfer — passed: the validated scenario, difficulty, language preference and audience serialized to the expected Studio query values.
- `npm run lint` — passed on 2026-11-28.
- `npm run typecheck` — passed on 2026-11-28.
- `npm test` — passed on 2026-11-28: 7 tests covering voice/typed state transitions, recoverable errors, interim-to-final transcript merging, duplicate result handling, empty interim cleanup, transcript corrections and typed-versus-speech source labeling.
- `npm run build` — passed on 2026-11-28. `/` and `/_not-found` are static; `/practice` and `/studio` are partially prerendered with dynamic, streamed query-driven content.
- Scenario route/configuration check — passed on 2026-11-28: `scenario=technical-project` initialized Technical Project; a validated assisted / English–Kannada preference / recruiter configuration round-tripped to `/studio?scenario=technical-project&difficulty=assisted&language=english-kannada&audience=recruiter` and validated back to the same configuration.
- At this phase checkpoint, Vitest setup was not completed because npm registry DNS resolution failed, so the tests used Node's built-in runner. This historical status is superseded by the Vitest migration and results below.
- Browser navigation and live microphone testing — not completed. The computer-use inventory exposed no browser/app windows, and local HTTP requests to the development and production servers timed out in this environment. Microphone tests below remain required.

### Manual microphone checks still required

Use a supported browser on `localhost` or another secure origin. Confirm the permission disclosure is visible before starting. Then check:

1. The browser asks for microphone permission only after **Start voice practice** is selected. Denying permission leaves typed practice available.
2. The prompt is spoken before recognition starts. Repeat the prompt while listening and confirm recognition stops before speech synthesis begins.
3. Speak in complete thoughts with natural pauses. Confirm interim/final text remains in the current turn and the next prompt does not appear until **Done Speaking** is selected. Confirm Done stops recognition, commits the final transcript once, and advances.
4. Compare each response duration with total listening time. The sum should match after every response is finalized; coach playback and pauses should add no listening time.
5. Pause and resume mid-response. Confirm recognized text and timing continue on the same response. Let recognition end unexpectedly and confirm it waits for Resume or Done instead of advancing or restarting repeatedly.
6. Finish early and complete all prompts. Confirm a spoken/visual closing where speech synthesis is available, suggested duration is distinct from actual elapsed time, and **Start another session** resets the transcript and timers.
7. Navigate away while recognition or speech synthesis is active. Confirm the microphone stream, recognition and speech synthesis stop during cleanup.
8. Test permission denial, silence, network loss or unavailable speech service, unsupported recognition, and a missing microphone. Confirm clear recovery messages and the typed fallback.
9. Submit typed responses and confirm they are labeled **Typed response · not measured speech** and do not increase listening time. Correct recognized text and confirm the original recognition remains separately available.
10. In English mode, confirm recognition and spoken prompts request `en-IN`. The English–Kannada choice remains a preference only; Kannada assistance is not implemented.

Browser speech recognition may use an external service; these checks do not establish offline audio processing. No manual microphone test should be reported as complete until run in a real supported browser.

## Initial Vitest setup and verification — 2026-11-28

- The earlier Node built-in test runner suite was migrated to Vitest. The initial Vitest 3.2.4 setup passed the 28 tests and project checks below. It was subsequently upgraded; see the security remediation results later in this document for the current dependency versions and final verification.
- `npm test` — passed: 28 tests passed, 0 failed, across 4 test files.
- Scenario tests cover scenario data, valid setup, URL configuration round-trips, all three technical audiences, missing/duplicate/invalid values, and audience rules for technical versus other scenarios.
- Voice-state tests cover permission, speaking, listening, processing, pause, resume, typed fallback, error recovery, and completion transitions.
- Transcript tests cover interim/final replacement, duplicate results, result-index ordering, stale interim cleanup, corrected transcript provenance, and typed-versus-spoken labels and duration.
- Browser speech error tests cover permission denial, missing audio capture, network/service failure, silence, unsupported language, aborted recognition, and unknown errors.
- These are deterministic unit tests; they do not request microphone access, run browser speech APIs, or verify real microphone behavior. No browser API mocks are used in this suite.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed. `/` and `/_not-found` are static; `/practice` and `/studio` are partially prerendered with dynamic, streamed query-driven content.
- Real-browser navigation and microphone checks remain outstanding as listed above.

## Targeted dependency security remediation — 2026-11-28

- Upgraded Vitest from 3.2.4 to 5.1.2, a stable release compatible with Node.js 24.14.0 and beyond the reported vulnerable Vitest range.
- Updated `@types/node` from 20 to 24 to satisfy Vitest 5's Node type peer requirement and match the project's Node 24 runtime. No additional test or browser dependencies were added.
- Migrated the Vitest config file from `.ts` to `.mts` for ESM config loading; the rest of the test configuration and all 28 tests were preserved.
- `npm audit` — passed: 0 vulnerabilities.
- `npm audit --omit=dev` — passed: 0 vulnerabilities.
- `npm test` — passed: 28 tests passed, 0 failed, across 4 test files.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed. `/` and `/_not-found` are static; `/practice` and `/studio` are partially prerendered with dynamic, streamed query-driven content.
- Real microphone behavior was not tested as part of this dependency-only remediation.

## Phase 3 voice reliability follow-up — 2026-11-28

### User-reported manual sessions and reproduced defect

- Campus Interview: 37 seconds elapsed, 16.9 seconds total listening, and 3 captured responses. Each individual response showed `0.0 sec`; the session advanced and completed after the third predefined prompt.
- Everyday Conversation: 34 seconds elapsed, 15.4 seconds total listening, and 3 captured responses. Each individual response showed `0.0 sec`; the session advanced and completed after the third predefined prompt.
- These are observations supplied by the user from manual browser testing; they were not independently repeated in this environment.
- The timing defect was reproduced in the source path: `createTranscriptEntry` ran inside React's deferred functional state updater, while the mutable per-response listening clock was reset immediately after scheduling that updater. The updater therefore read the reset clock and stored zero, despite the aggregate clock having counted the recognition interval.

### Reliability and experience changes

- Speech transcript entries and their listening duration are now created synchronously before queuing React state updates. A monotonic listening clock accumulates only recognition-active segments; playback and explicit pause intervals are excluded. Each response takes its own duration from that clock; when all turns are explicitly finalized, their durations sum to the session listening total.
- Recognition now uses continuous interim capture and does not advance a response on `onend`. The learner chooses **Done Speaking**, which calls `stop()` and waits for final results. Natural or unexpected endings preserve the current text and clock, show a recoverable state, and never trigger an automatic restart loop. Recognition instance tokens and duplicate-end guards reject stale or repeated callbacks.
- Resumed recognition appends after earlier result indexes. Corrections update the review text while `originalText` preserves the recognized words separately.
- Everyday Conversation now introduces the teammate and the issue before asking for a response. The studio labels the prompts as scripted browser practice; later prompts do not adapt to the learner's answers.
- Completed and early-finished sessions now play and display a closing message when speech synthesis is available. The studio distinguishes suggested duration from actual elapsed session time and allows starting a fresh session with the same setup.
- The prompt, orb, live state and controls were rearranged for responsive access. The scenario heading includes a visible and accessible space before “Studio”; the root now declares `data-scroll-behavior="smooth"` for Next.js navigation.
- Difficulty levels and Kannada remain preferences only; coaching cues and Kannada assistance are still not active.

### Verification limits

- Mocked unit checks cover microphone request/release orchestration and recognition/synthesis teardown. They do not verify real browser permissions, captured audio, speech-service behavior, or navigation cleanup in a live browser.
- No browser was attached to this environment during this follow-up, so pause/resume, navigation, synthesized prompt ordering, and microphone permission behavior still require live-browser verification. The user-provided two-session observations above remain the only manual microphone results recorded here.
- `npm test` — passed: 42 tests passed, 0 failed, across 5 test files.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed. The production routes built successfully; Next.js emitted no smooth-scroll navigation warning.
- `npm audit` — passed: 0 vulnerabilities.
- `npm audit --omit=dev` — passed: 0 vulnerabilities.
