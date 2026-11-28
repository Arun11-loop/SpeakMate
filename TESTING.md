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
- A keyless Docker build and smoke workflow is included; actual CI results must be checked on GitHub.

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

## Phase 7B handover audit and verification — 2026-11-28

### Handover scope

Phase 7B was implemented by OpenAI Codex, which reached its usage limit before completing final verification. This section documents the handover audit performed by the successor agent (Antigravity) on branch `phase-7b-recovery` at commit `3b782f6`.

### Defect found and fixed

**TypeScript null-safety error in `live-audio.test.ts` (TS18047 × 3).**

`PlaybackTimeline.schedule()` returns `{ startAt: number; generation: number } | null` but the existing test at the "schedules contiguous playback" case accessed `.startAt` and `.generation` on the return value without a null guard. This caused `tsc --noEmit` and `npm run build` to fail. Fixed by adding non-null assertions (`!`) at lines 52–55 of the test; the logical flow of that test makes null impossible (the queue is not full), so the assertion is correct.

No other genuine defects were found in the 24 changed files.

### SDK and integration compatibility audit

Verified against the installed `@google/genai` 3.6.1 type declarations:

- `GoogleGenAI.live.connect(params: LiveConnectParameters)` exists and returns `Promise<Session>`. The code uses it correctly.
- `Session.sendRealtimeInput(params: LiveSendRealtimeInputParameters)` and `Session.sendClientContent(params: LiveSendClientContentParameters)` are present and match the call sites.
- `LiveSendRealtimeInputParameters.audioStreamEnd` exists and is used correctly.
- `LiveConnectConfig.abortSignal` is a recognized field; placing it inside `config:` is correct per the type.
- `LiveCallbacks.onmessage` receives a typed `LiveServerMessage` class (not a raw `MessageEvent`). The `parseLiveServerMessage` function accepts `LiveServerMessageShape` (a local structural type). Because `LiveServerMessage` is structurally compatible — it has the same optional `setupComplete`, `goAway`, and `serverContent` fields — the callback type contract is satisfied without a cast.
- `LiveServerContent` fields (`interrupted`, `generationComplete`, `turnComplete`, `waitingForInput`, `inputTranscription`, `interimInputTranscription`, `outputTranscription`, `modelTurn`) match the shape expected by `parseLiveServerMessage`.
- `onerror` callback type is `((e: ErrorEvent) => void)`. `sanitizedLiveError` accepts `unknown`, so this is compatible.
- `onclose` callback type is `((e: CloseEvent) => void)`. The implementation does not use the event argument, which is valid.
- `AuthTokens.create` and `liveConnectConstraints` in `CreateAuthTokenConfig` exist and match the `gemini-provider.ts` usage.
- `Modality.AUDIO` is exported from the SDK and used correctly.
- API version `v1alpha` is the installed SDK's constrained-token API path and is consistent between the server provider and browser client.

No invented API methods or unsupported features were detected.

### Session lifecycle and cleanup audit

- `createResources` / `CleanupScope` correctly disposes: microphone tracks, audio context, source/worklet/gain nodes, WebSocket session, abort controllers, timers, and playback source nodes — all in reverse registration order.
- `generationRef` generation counter prevents stale callbacks from affecting later sessions.
- No automatic reconnect is attempted.
- 8-minute session cap plus remaining token lifetime cap are both applied.
- `issuerSecret` is cleared before the Gemini connection begins.
- No audio is written to disk; transcript and messages are React state only, cleared on `startAnother()` or component unmount.

### Analytics integrity audit

- `durationUnavailable: true` is set on every Gemini Live transcript entry; `analyzeResponse` returns `listeningDurationMs: null` and `estimatedSpeakingPaceWpm: null` for such entries.
- Speaking pace is explicitly labelled "Unavailable" in the review UI.
- Coach words are never added to `transcripts` (learner-only array); coach content goes into `messages` only.
- `analytics.recognizedWordCount` and `analytics.recognizedFillerCount` count original finalized Gemini transcription only.

### Verification results

- `npm test` — passed: **152 tests**, 0 failed, across 16 test files (2026-11-28).
- `npm run lint` — passed (2026-11-28).
- `npm run typecheck` — passed after fix (2026-11-28).
- `npm run build` — passed without `.env.local` after fix (2026-11-28). `/api/config` and `/api/voice/token` are dynamic; `/api/health` and the page routes build correctly.
- `npm audit` — passed: 0 vulnerabilities (2026-11-28).
- `npm audit --omit=dev` — passed: 0 vulnerabilities (2026-11-28).
- `git diff --check` — passed (2026-11-28).
- No development server, real microphone, or Gemini API call was used for this verification.

### Manual browser acceptance tests still required

No real Gemini Live or microphone session was run. The end-to-end provider audio-to-audio flow requires a consented, zero-cost manual check. See the step-by-step procedure in `API_TESTING.md` and the Gemini Live manual test procedure below.

### Manual Gemini Live session procedure

Before starting, verify that the Google account has free-tier access to `gemini-3.8-live`, confirm zero-cost operation, and have your private `.env.local` and local bearer secret ready. Do not enable billing.

1. **Restore private configuration.** Copy your private `.env.local` (kept outside the workspace) back to `E:\Projects\SpeakMate\.env.local`. Confirm it sets `GEMINI_API_KEY`, `GEMINI_TOKEN_ISSUER_SECRET` (≥ 32 characters, URL-safe base64), and `GEMINI_LIVE_ENABLED=true`.
2. **Start the development server.** Run `npm run dev` from the project root. Wait for `Ready on http://127.0.0.1:3000`.
3. **Open the app.** Navigate to `http://127.0.0.1:3000` in a supported browser (Chromium-based recommended). Do not use Firefox for microphone AudioWorklet testing.
4. **Select a scenario.** On the landing page, choose a scenario such as Campus Interview. Configure difficulty, language, and audience (if applicable). Select "Continue to Studio".
5. **Select Gemini Live mode.** In the Studio, click **Gemini Live AI Coach** in the mode selector. The panel should load and display the privacy notice, the masked secret input, and the consent checkbox.
6. **Check configuration.** Confirm the configuration notice shows "Maximum local session: 8 minutes…" and that the secret input is visible. If a "keyless fallback" notice appears instead, `GET /api/config` did not report `tokenIssuanceConfigured: true`. Check server logs and `.env.local`.
7. **Enter the bearer secret.** Type your local issuer secret into the masked input. Do not paste the permanent `GEMINI_API_KEY` here.
8. **Give privacy consent.** Read the data-use notice and tick the checkbox: "I understand that my microphone audio and conversation will be sent to Google for this Gemini Live session."
9. **Start the session.** Click **Start Gemini Live practice**. The browser will request microphone permission — grant it. Status should progress: `requesting-permission` → `connecting` → `speaking`.
10. **Listen to the coach.** You should hear a brief scenario introduction followed by the opening question spoken by the AI. If no audio plays within 15 seconds, check audio output devices and browser console for errors.
11. **Respond naturally.** Speak your answer into the microphone. The live transcription panel should show your words as you speak. When finished, click **Done speaking**. Status should change to `speaking` as the coach formulates a reply.
12. **Receive a contextual follow-up.** The coach should ask a relevant follow-up question. Continue the conversation for two or three exchanges.
13. **Inspect the transcript panel.** Confirm learner and coach messages appear in separate labelled sections. Learner text shows "Your words · Gemini transcription"; coach text shows "Gemini coach".
14. **Test an interruption.** While the coach is speaking, start speaking. The status should change to `listening` and coach audio should stop.
15. **Finish the session.** Click **Finish session** or allow the 8-minute cap to expire. The session should transition to `completed` and the review panel should appear.
16. **Review analytics.** Confirm: finalized learner words and filler counts are present; speaking pace shows "Unavailable — No reliable learner speaking duration is measured."; session duration in minutes:seconds is shown; completed response count is correct.
17. **Verify microphone release.** Check the browser's address-bar microphone indicator. It should be inactive. The timer panel should show "Microphone: off".
18. **Credential-free fallback.** Click **Switch to Browser Practice** or select the Browser Practice mode tab. Confirm that browser speech recognition and typed input remain available without entering any credentials.
19. **Navigate away.** Confirm that browser navigation does not leave the microphone indicator active.

### Troubleshooting

| Symptom | Likely cause | Resolution |
|---|---|---|
| Secret input not visible | `tokenIssuanceConfigured: false` from `/api/config` | Check `.env.local` for `GEMINI_LIVE_ENABLED=true`, valid API key, and valid issuer secret; restart dev server |
| Token request returns `401` | Bearer secret mismatch | Re-enter the secret exactly as set in `GEMINI_TOKEN_ISSUER_SECRET` |
| Token request returns `503 GEMINI_LIVE_DISABLED` | Feature not enabled | Set `GEMINI_LIVE_ENABLED=true` in `.env.local` |
| Token request returns `503 GEMINI_MODEL_UNAVAILABLE` | Account lacks access to `gemini-3.8-live` | Verify model access in Google AI Studio; check regional availability |
| Token request returns `502 GEMINI_AUTHENTICATION_FAILED` | Invalid or revoked API key | Regenerate the API key in Google AI Studio; update `.env.local` |
| No audio from coach | Audio context suspended or output muted | Check OS audio output; click anywhere on the page to unblock AudioContext; check browser console |
| Microphone not captured | Worklet load failure | Confirm `public/live-audio-capture-worklet.js` exists; use a Chromium-based browser; check for security errors in console |
| Connection times out at `connecting` | Network issue or model overloaded | Retry; check if Gemini Live is experiencing an outage; fall back to Browser Practice |
| Session ends immediately with error | Token expired before connection | Reduce latency between token request and session start; ensure local clock is synchronized |
| Learner transcript empty | VAD (voice activity detection) not triggering | Increase microphone gain; check that microphone is not muted at OS level; ensure `echoCancellation` is not suppressing your own voice |

## Phase 7B manual acceptance test and final fixes — 2026-11-28

### User-verified manual Gemini Live results

- **Real-time voice conversation:** Live audio-to-audio Gemini session verified in the browser.
- **Multilingual conversations tested:** English, Kannada, and Hindi conversations were manually tested with Gemini Live and succeeded. SpeakMate's practice configurator and token payload support `english` and `english-kannada` preferences only; dedicated Hindi configuration support is not implemented or claimed.
- **Configuration switching:** Next.js server logs and manual testing confirmed switching between Campus Interview and Technical Project scenarios, Assisted and Independent difficulty, English and English–Kannada language preferences, and Recruiter audience configuration.
- **Ephemeral token issuance:** Two independent `POST /api/voice/token` requests returned HTTP `200` in `726 ms` and `630 ms`. The Gemini SDK emitted a non-fatal warning that ephemeral token support is experimental; ephemeral token authentication remains enforced and no permanent client-side API keys are used.
- **Completed session analytics & transcripts:** A completed Campus Interview session (3 minutes 31 seconds) produced 203 recognized learner words and 11 finalized learner responses (prior to the transcription-segment turn-aggregation fix below). Post-session analytics and editable transcripts worked, and speaking pace displayed as unavailable.

### Final acceptance fixes applied

1. **Mode-aware studio heading and configuration descriptions:** Updated `VoiceStudio` so selecting Gemini Live mode displays `Gemini Live conversation · optional generative AI` instead of `Scripted browser practice · no generative AI`, and updates the Support preference and Language descriptions to reflect the active mode accurately.
2. **Start button microphone icon size:** Added `className="icon"` to the microphone `<Icon>` inside the `Start Gemini Live practice` button in `GeminiLivePractice` so it matches the 18px button icon sizing.
3. **Session isolation:** Keyed `VoiceStudio` in `/studio` on the full serialized configuration (`scenario`, `difficulty`, `language`, and `audience`), reset Browser Practice when switching to Gemini Live mode, remounted/reset `GeminiLivePractice` across mode switches and configuration changes, added defensive `resetSessionState` across session starts/restarts (clearing timers, transcripts, analytics, refs, consent, secret, and audio playback/capture state), and added `cache: "no-store"` on `buildLiveTokenRequest`.
4. **Finalized transcription segment over-counting fix:** Confirmed that `parseLiveServerMessage` ignored `inputTranscription.finished === false` and `GeminiLivePractice` committed a separate `completed` learner response on every `inputTranscription` chunk. Updated `live-protocol.ts` and `gemini-live-practice.tsx` with `advanceLiveTurn` to keep unfinished segments in draft and aggregate finalized segments within one learner conversational turn into a single learner response.
5. **Regression tests:** Added 8 focused tests across `voice-studio.test.ts`, `live-protocol.test.ts`, and `live-session.test.ts` covering mode-specific headings/descriptions, Start button icon sizing, configuration/mode/fresh-session isolation, uncached token requests, `finished: false` handling, multi-segment turn aggregation, and coach interruption handling.

### Automated verification results

- `npm test` — passed: **160 tests**, 0 failed, across 16 test files.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed without `.env.local` or live Gemini API calls.
- `git diff --check` — passed.


## Phase 7C regression and manual acceptance

New mocked tests in `src/features/feedback/feedback-client.test.ts`, `src/app/api/feedback/route.test.ts` and `src/lib/ai/gemini-feedback-provider.test.ts` cover request shape, completed-only evidence, source and timing provenance, exact response-ID quote grounding, JSON data separation, session keys, fallback, local access restrictions, bounded requests, rate limiting and sanitized errors. They do not prove model instruction compliance, microphone behavior, or actual Google service availability.

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm audit`, `npm audit --omit=dev`, and `git diff --check` with private credentials outside the workspace. Then manually verify:

1. With credentials absent, finish a Browser Practice session and confirm deterministic coaching and its retry suggestion appear; no AI request is made. Finish without a response and confirm AI feedback is not offered.
2. Restore credentials for approved local testing and enable the feedback flag. Confirm config availability, complete a short synthetic spoken response, and review it. Check that consent and authorization are required, then request AI feedback once. Verify each quoted excerpt matches the original or edited learner text; coach prompts are context, not learner evidence.
3. Edit a transcript after feedback appears: the old feedback and consent disappear. Change scenario, mode or session while a request is pending: only the new session should be visible. Try a rapid double click and confirm only one POST starts. Cancellation is local and may not stop a provider request already in flight.
4. Repeat a short completed response in Gemini Live, where pace must remain unavailable. Confirm unfinished turns do not enter the submitted learner-response list. Check that a provider failure leaves rule-based coaching and the completed-session review usable.
5. Test keyboard access and narrow viewports. Do not claim full accessibility compliance or a real feedback test until these checks are actually performed.

Feedback is text-based and client-reported measurements are not independently verified. Exact quote matching does not guarantee the semantic accuracy of AI advice. No real API calls are required by automated tests.

## Phase 5 Growth Loop acceptance (pending local execution)

The new `growth-loop.test.ts` suite covers exact prompt matching, source eligibility, completed vs incomplete entries, edits and original metrics, same-question comparisons, typed alternatives, insufficient filler samples, distinct responses and transfer prompts. The existing feedback suite also covers stale coach context and short-reply instructions. The implementation adds no dependencies. Run the full `npm test`, `npm run lint`, `npm run typecheck`, and keyless `npm run build` before committing. No real microphone, browser UI, or Gemini calls have been performed by the patch author.

Manual checks (use `http://127.0.0.1:3000` with a supported browser):

1. Without credentials, complete the first scripted question with voice; press Done Speaking, finish the session and wait for closing playback. Open Growth Loop; confirm the original first response is the reference and the selected rule-based goal is shown.
2. Start the voice retry, speak to the same question, press Done Speaking, review/correct the text and accept. Verify the original recognized counts, filler rate and WPM against the comparison; short filler samples must be unavailable. No positive/negative skill score is inferred.
3. Start transfer; confirm a different scenario-specific prompt, no new answer or hints, and an optional self-review after completion. Check microphone cleanup and absence of additional Gemini requests.
4. Repeat using typed fallback; check no speech deltas for typed or mixed input. Finish early or cancel during recording; no incomplete sample should be accepted and microphone/playback must stop. Retry with a fresh prompt state.
5. Edit the original transcript or change scenario, language, audience or mode; the prior Growth Loop and any outstanding feedback should be discarded. Restarting a drill must not reuse its previous transcript.
6. With optional AI feedback enabled and explicit consent, confirm the selected AI goal is carried into the loop. From a completed Gemini Live review, confirm the starting response is a separate browser calibration, not the original Live metrics. Verify the fixed same-question retry and transfer work without another Gemini request.
7. Check keyboard controls, narrow viewport wrapping and readability. Confirm no raw transcript data or credentials enter localStorage, sessionStorage or the network through the drill implementation. Browser speech services may independently process audio.

## Phases 6/8 manual acceptance

- Keyless Browser Practice: compare Guided (3 cues), Assisted (1 cue) and Independent (0 automatic cues); request a rescue hint. Verify next prompt starts with a fresh cue state.
- Complete a Growth Loop with a rescue request, including a restarted retry if desired. Verify comparison labels disclose rescue use, metrics remain based on original recognition, and next-session recommendation gives more support. Complete another loop without rescue requests and self-report both spoken drills as applied; verify one-step reduction suggestion. Typed or uncertain evidence must not reduce support.
- Before choosing Save, visit My profile (in a separate tab) and verify no new summary. Save the completed session and then the completed loop; verify one entry and one loop, not duplicates. Reload the profile, use suggested settings and verify they are editable. Clear all saved progress and reload; history must be empty. Test storage-blocked failure if possible. Inspect only the app-specific localStorage value; it must have no raw transcripts, prompt text, audio, keys or free-text feedback.
- Verify both review modes can save summary, and Gemini Live remains optional with unchanged audio engine. Full npm test/lint/typecheck/build and real-browser verification are required before merging.

## Phase 9 container acceptance

- On a Docker-enabled machine, run `docker compose up --build` from a clean checkout without `.env.local`.
- In another terminal, confirm `docker compose ps` reports healthy and run `docker compose exec -T speakmate node scripts/docker-smoke.mjs`.
- Open `http://127.0.0.1:3000`, try Browser Practice voice (permission and browser recognition required), typed fallback, Growth Loop, and optional profile save/clear. Select Gemini Live and confirm the missing-key notice and fallback.
- Stop the foreground run and use `docker compose down`. Verify GitHub Actions completes its Linux container checks.
- No real provider calls or browser voice testing are performed by the HTTP smoke script. Container/CI and manual browser results must be recorded separately.
