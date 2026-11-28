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

## Phase 4 speech analytics and post-session analysis — 2026-11-28

### Implementation covered by the automated suite

- Added a pure typed analytics module for recognized word counts, conservative definite fillers, potential “you know” phrases, per-response and overall pace estimates, filler frequency, measured listening time, response completion counts, and actual session time.
- Analytics use original browser-recognized text. Corrected review text is retained separately; typed responses do not contribute speech metrics.
- Completed response listening, incomplete response listening, and unassigned listening are reported separately. Zero, missing, inconsistent, invalid, empty, and too-short inputs produce unavailable values where a measurement cannot be supported.
- The studio shows a post-session review after natural completion or early finish, with response-level observations, transcript correction, measurement methodology, and one clearly labeled rule-based suggestion. Results and retry history remain in page memory; comparison is not implemented.
- Added 15 focused analytics tests. The prior 42 scenario, transcript, browser speech, state-machine, and voice timing regression tests remain in place.

### Verification results

- `npm test` — passed: 57 tests passed, 0 failed, across 6 test files (2026-11-28).
- `npm run lint` — passed (2026-11-28).
- `npm run typecheck` — passed (2026-11-28).
- `npm run build` — passed (2026-11-28). `/` and `/_not-found` are static; `/practice` and `/studio` are partially prerendered.
- `npm audit` — passed: 0 vulnerabilities (2026-11-28).
- `npm audit --omit=dev` — passed: 0 vulnerabilities (2026-11-28).
- `git diff --check` — passed after the final source and documentation edits (2026-11-28).
- Browser-rendered analysis, keyboard interaction, and live speech capture were not available for verification in this environment. The automated tests validate the pure analytics logic; they do not verify microphone permission, browser recognition accuracy, or audio timing in a live browser.

### Manual Phase 4 checks still required

Use a supported browser on `localhost` or another secure origin. Start a scenario and complete or finish it early. Check that:

1. The session analysis appears only after completion/closing. It shows the actual elapsed duration separately from the scenario’s suggested practice duration.
2. For speech responses, compare each displayed duration with the aggregate listening time. Coach playback, prompt repeats, and paused time should not add listening duration. If the totals are inconsistent, the aggregate should be shown as unavailable.
3. Correct a recognized transcript and confirm the edited text is available for review while word, filler, and pace measurements remain based on the original recognition.
4. Complete a mixed voice/typed session. Confirm typed responses appear in the response count but do not affect recognized words, filler counts, or estimated pace.
5. Finish while speaking and confirm a response with recognized text is marked incomplete. Finish after listening with no finalized text and confirm leftover listening appears as unfinished or unassigned rather than being assigned to another response.
6. Try a very short response, silence, and a zero-duration or missing transcript case. Confirm unsupported measurements say “Unavailable” and no `NaN`, `Infinity`, score, or fabricated value appears.
7. Review the filler panel and methodology. Exact recognized words such as “um”, “uh”, and “erm” are definite counts; “you know” is a potential phrase. Browser recognition may miss or misrecognize them.
8. Review the suggestion and its evidence. It should be identified as rule-based, with disclosed prototype thresholds. It should not describe an accent as good/bad or claim a universal ideal speaking rate.
9. Use Tab/Shift+Tab and screen reader labels across response edits, methodology disclosure, and **Start another practice session**. Check a narrow viewport for overflow and readable cards.
10. Start another session and confirm the attempt is labeled Retry while earlier attempt data remains only in memory. Navigate away and return; prior results should be cleared.

These live checks are still outstanding; a successful build and mocked/unit tests do not establish microphone behavior or browser speech-service accuracy.

## Phase 7A Gemini API foundation — 2026-11-28

### Automated coverage

- Added 51 mocked checks across four test files; no test calls the Gemini API.
- Configuration tests cover keyless defaults, model allowlists, strict enable flags, blank credentials, and local issuer-secret validation.
- Provider tests cover lazy client creation, configured model and session constraints, one-use expiry settings, SDK API version and timeout, malformed provider results, and sanitized auth/quota/model/timeout/network/unexpected errors.
- API tests cover health and config responses, secret non-disclosure, keyless and disabled states, endpoint production/origin/auth guards, request content type and size limits, scenario validation, provider error mapping, rate limiting, and no-store token responses.
- The original 65 tests remain. Final suite: 116 tests passed, 0 failed, across 12 test files.

### Verification results

- `npm test` — passed: 116 tests passed, 0 failed, across 12 test files.
- `npm run lint` — passed with no warnings.
- `npm run typecheck` — passed.
- `npm run build` — passed. `/api/config` and `/api/voice/token` are dynamic; `/api/health` is static and provider-independent.
- `npm audit` — passed: 0 vulnerabilities.
- `npm audit --omit=dev` — passed: 0 vulnerabilities.
- `git diff --check` — passed; Git emitted only configured LF-to-CRLF working-copy warnings.
- At that verification point, `.env.local` was absent and ignored by `.gitignore`; `.env.example` remains tracked.
- `npm start -- --hostname 127.0.0.1 --port 3101` — Next.js reported `Ready` without `.env.local`. Subsequent local HTTP requests timed out in the execution environment, so no HTTP status is claimed for the running process.
- No API key was created or used, and no live Gemini request was made. Provider availability, model access, and account-specific free-tier quota remain unverified.

### Manual/provider verification still required

Only send a success-bound `POST /api/voice/token` after approving a real Gemini request. A keyless POST while Live is disabled is safe and stops before provider access. A successful token response verifies token provisioning only; it does not verify a browser Live session, which belongs to Phase 7B. The token endpoint remains disabled by default and unavailable in production.

## Phase 4 post-session analysis visibility fix — 2026-11-28

### Root cause found

- `useVoicePractice` created `sessionResult` only when `transition()` reached `completed`. With speech synthesis enabled, the final response and early-finish paths first entered `closing`, and `completed` depended on the browser firing the closing utterance's `onend` or `onerror` callback. If neither callback arrived, the state remained `closing` and no result was created.
- `VoiceStudio` rendered `SessionAnalysis` only when `sessionResult` was non-null. Its regular completion panel was likewise gated on `completed`. Therefore a stalled closing utterance left the session without either the analysis or a visible analysis path. No CSS rule hid `.session-analysis`; it was never mounted in that case.
- Early finish also waited indefinitely for recognition `onend` before saving the partial response and completing the session.
- Transcript updates themselves were synchronous in a ref before React state updates, and correction updates retained the original transcript. That data path was preserved.

### Fix and regression coverage

- The session result is now recorded when learner practice enters `closing` or `completed`. The practice timer freezes at that point; closing speech is presentation and cannot block the result. The result remains in React state through closing and completion until **Start another practice session** clears the current result or the studio unmounts.
- `VoiceStudio` mounts the completion review for both `closing` and `completed`, brings it into view after the result arrives, and respects reduced-motion preferences. The review starts with **Practice Complete** and **View My Analysis**.
- If no original browser-recognized words were captured, the review explicitly says speech analysis is unavailable. A single valid spoken response still renders its measured values.
- Early finish now waits up to 1.5 seconds for recognition's final events, then safely snapshots any finalized words as an incomplete response and finishes the session if `onend` never arrives. Transcript refs preserve original and corrected text.
- Added component rendering tests for the actual completion-review component and the `VoiceStudio` integration while state is `closing`, plus one-response analytics, no-speech unavailability, early-finish transcript visibility, and original/corrected transcript display. The original 57 tests remain.

### Verification results

- `npm test` — passed: 65 tests passed, 0 failed, across 8 test files (2026-11-28).
- `npm run lint` — passed (2026-11-28).
- `npm run typecheck` — passed (2026-11-28).
- `npm run build` — passed (2026-11-28). `/` and `/_not-found` are static; `/practice` and `/studio` are partially prerendered.
- `npm audit` — passed: 0 vulnerabilities (2026-11-28).
- `npm audit --omit=dev` — passed: 0 vulnerabilities (2026-11-28).
- `git diff --check` — passed after the final source and documentation changes (2026-11-28).
- No browser was available in the computer-use environment, so this fix has component-level rendering coverage but has not yet been verified with live browser speech synthesis or microphone capture.

### Manual checks still required

1. In a supported browser, complete a voice session and confirm analysis appears as the closing message starts, without waiting for the synthesis callback. Confirm auto-scroll and **View My Analysis** work.
2. Finish early during speech. Confirm recognition final events are retained when available; if recognition never ends, the session still completes after the fallback and labels the response incomplete.
3. Finish with typed-only input or silence. Confirm **Practice Complete** appears with the unavailable-data explanation and no invented speech measurements.
4. Complete one valid spoken response, then finish early. Confirm its actual word, pace, filler, and timing measurements appear even though the other prompts were not completed.
5. Correct a transcript and confirm both the original recognition and correction remain visible, while measures continue to use the original.
6. Test keyboard navigation, reduced motion, and narrow-screen layout; then start another session and confirm the prior current result is cleared.

## Phase 7A Next.js loopback URL normalization fix — 2026-11-28

### Confirmed root cause and fix

- Next.js 16.4.6 `NextRequest`/`NextURL` normalizes `http://127.0.0.1:3000/...` to an internal URL with hostname `localhost`. The actual development server showed `protocol=http:`, `hostname=localhost`, `port=3000`, while the incoming `Host` and `Origin` remained `127.0.0.1:3000` and `http://127.0.0.1:3000`. The former check compared the normalized hostname directly to `127.0.0.1`, causing the false `403 LOCAL_ORIGIN_REQUIRED`.
- The guard now accepts the verified Next.js `localhost` normalization only when the external Host and canonical Origin still exactly match `127.0.0.1` on the normalized request URL's port. HTTP-only, same-origin, port, external-host, and malformed-header checks remain strict. The dev script still binds exclusively to `127.0.0.1`; development-only checks, bearer authentication, rate limiting, and disabled-by-default behavior are unchanged.
- Added regression coverage for the actual `NextRequest` normalization and rejected cross-origin, wrong-port, external-host, and malformed Origin/Host cases. All 116 prior tests remain; the expanded suite has 126 tests.
- Temporary request-metadata logging was removed after the live reproduction. No authorization headers, tokens, keys, or request bodies were logged.

### Verification results

- `npm test` — passed: 126 tests passed across 12 files.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed; `/api/config` and `/api/voice/token` remain dynamic routes.
- `npm audit` — passed: 0 vulnerabilities.
- `git diff --check` — passed; Git emitted only the repository's LF-to-CRLF working-copy warnings.
- Actual HTTP before/after against `npm run dev` on `127.0.0.1:3000` — with the original strict hostname check temporarily restored, the keyless POST returned `403 LOCAL_ORIGIN_REQUIRED`; the permitted metadata showed `http:`, `localhost`, port `3000`, Host `127.0.0.1:3000`, and Origin `http://127.0.0.1:3000`. With the fix reapplied, the same POST returned `503 GEMINI_LIVE_DISABLED`. `.env.local` had no nonblank Gemini API key or local issuer secret, and Live was disabled, so neither request made a Gemini call or issued a token.

## Phase 7A config endpoint loopback normalization fix — 2026-11-28

### Root cause and fix

- `GET /api/config` duplicated the previous loopback check and compared `request.url`'s hostname directly with `127.0.0.1`, then compared `Host` with the normalized URL host. Under Next.js 16.4.6, a local `NextRequest` URL normalizes to `localhost`, so a valid `127.0.0.1` request incorrectly reported `live.tokenIssuanceConfigured: false`.
- The config route now uses the shared `isLocalLoopbackRequest` helper. It accepts the verified internal `localhost` normalization only when the external Host is exactly `127.0.0.1` on the same port. It does not require Origin or Authorization. The POST route retains its stricter same-origin check and mandatory bearer authentication.
- Regression coverage verifies a normalized `NextRequest` with no Origin or Authorization, true token-issuance configuration from synthetic settings, rejected external/malformed Hosts and mismatched ports, and production mode. All 126 prior tests remain in the expanded suite, which now has 131 tests.

### Verification results

- `npm test` — passed: 131 tests across 12 files.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed from a temporary source copy that excluded `.env.local`.
- `npm audit` — passed: 0 vulnerabilities.
- `npm audit --omit=dev` — passed: 0 vulnerabilities.
- `git diff --check` — passed after the documentation update.
- No development server or Gemini request is used for this verification.
