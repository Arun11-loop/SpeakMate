# SpeakMate

**From knowledge to expression. From assistance to independence.**

SpeakMate is a voice-first communication practice prototype for Indian college students, graduates, placement aspirants, and young professionals. It keeps the learner in control and supports the Growth Loop: **Speak → Analyze → Coach → Retry → Compare → Transfer**.

## Current prototype

The app includes four practice scenarios, credential-free browser speech and typed fallback, speech measurements based on recognized text, and a post-session review with rule-based suggestions. An optional Gemini Live AI Coach mode now uses a short-lived server-issued token for real-time browser audio sessions when local development settings are valid. It requires explicit in-page consent and is disabled by default; no provider session starts during startup, health checks, config checks, tests, or builds. AI transcription is shown separately from rule-based measurements, and speaking pace is unavailable for Live sessions because the browser does not have reliable learner-only timing.

## Reviewer quick start — Docker (no credentials required)

Install Docker Desktop (with Linux containers) or Docker Engine with the Compose plugin. From the repository root:

```bash
docker compose up --build
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) after startup. The first build needs internet to download the base image and locked npm dependencies. No API key, account, database or local Node.js installation is required. Select Browser Practice for the full voice-first keyless path, including the Growth Loop and local profile. Browser recognition may use a browser-provider service; grant microphone permission when requested, and use typed practice if speech recognition is unavailable. Gemini Live shows **Gemini API key not set** in this package; the AI token and feedback routes are intentionally disabled in production. The optional real-time AI mode is demonstrated separately using authorized local development (see below).

For status or smoke verification from a second terminal in the same directory:

```bash
docker compose ps
docker compose exec -T speakmate node scripts/docker-smoke.mjs
```

The smoke check covers health, keyless configuration, production API restrictions, and page HTTP responses. It does not test speech or browser interaction. Use `Ctrl+C` in the foreground Compose terminal, then `docker compose down` to stop and remove the container. If port 3000 is occupied, stop the conflicting local service before starting. Progress is browser-local, not container data; clearing the container does not delete browser summaries.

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

- `POST /api/feedback` — optional text-based personalized coaching after a completed session, with local bearer authorization and explicit consent. Disabled by default.

See [API_TESTING.md](API_TESTING.md) before making any manual provider request. Do not run that request without explicit approval. Never put the permanent API key in a `NEXT_PUBLIC_*` variable or commit `.env.local`.

The Studio defaults to **Browser Practice**. Select **Gemini Live AI Coach** only when the local config endpoint reports token issuance as configured. Read the data-use notice, enter the separate local bearer secret in the masked field, and check the consent box before starting. Live audio and conversation content are sent to Google; SpeakMate does not save raw audio or session transcripts. The browser path remains available without credentials.

## Personalized feedback (Phase 7C)

Browser and Gemini Live reviews include credential-free rule-based coaching. To try optional AI feedback locally, set `GEMINI_FEEDBACK_ENABLED=true` in the ignored `.env.local`, with the existing Gemini API key and local issuer secret. Restart the dev server. After completing a response, review the transcript, enter the separate local secret, read the Google data-use notice, and consent before requesting feedback. Original recognized and corrected text, coach prompts and session-wide measurements are sent; incomplete response text is excluded. Editing a transcript resets feedback and consent. The feedback is qualitative and text-based; pronunciation and confidence are not assessed. Production remains keyless, with no public AI issuer or feedback endpoint. Actual feedback model access and browser behavior require manual verification.

## Growth Loop (Phase 5)

After a completed session, review the coaching, then select **Start Growth Loop**. Browser Practice reuses an eligible completed answer to the first scripted question. If none exists, collect a new starting response. Gemini Live has dynamic questions and different transcription/timing, so its review launches a separate browser-speech calibration (after coaching), not a direct Live-versus-browser comparison. The chosen AI or rule-based goal and technique stay fixed for the loop. Retry the same question with one scripted prompt and an optional, counted rescue hint, compare the two completed responses, and apply the technique to a different scenario-specific question. The suggested AI challenge remains advisory; the same-question comparison deliberately uses a fixed task.

The comparison uses only original browser-recognized words, definite fillers per 100 words (minimum 15 recognized words per displayed sample), and estimated listening-based pace where available. More words, a faster pace, or fewer recognized fillers are not automatically improvements. Typed and mixed-mode responses can be reviewed but do not produce speech deltas. A transfer self-review is a learner reflection, not proof of mastery. No raw audio, transcripts or free-text goals are persisted; edits to the source session and navigation clear the in-memory loop. Only explicit summary saves persist. The drill uses browser speech APIs, which may need internet, and works without Gemini credentials (typed fallback available).

## Adaptive support and communication profile (Phases 6/8)

Browser Practice shows a three-part framework in Guided, one cue in Assisted, and no automatic cues in Independent. An optional “I'm stuck” cue provides a starting point, never a model answer. Growth Loop retry and transfer start without automatic cues; rescue requests are counted across restarts. Completing both spoken drills without rescue requests and reporting successful technique application suggests one level less support. Requesting a rescue hint or reporting “Not yet” suggests more support; otherwise the current level is retained. These are learner-controlled suggestions, not mastery tests. Live difficulty remains prompt guidance, not enforced by the browser; no provider changes are required.

At a completed review, choose **Save session summary** or at the completed loop choose **Save Growth Loop summary**. Visit **My profile** for recent history, comparable browser drill measurements, hint requests, technique categories, self-reports and recommended settings. Saving is opt-in each time, local to this origin/browser, bounded to 40 distinct sessions and deduplicated by session ID. There is no raw transcript, audio, quote, free-text goal, credential or account in the stored data. Use **Clear all saved progress** to delete this app's stored summaries. Shared browser users can see them; storage may be blocked or cleared by the browser. No cloud sync, automated skill scores, or timed difficulty changes.

## Verify

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm audit
npm audit --omit=dev
```

See [PRODUCT_SPEC.md](PRODUCT_SPEC.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), [TESTING.md](TESTING.md), and [AGENTS.md](AGENTS.md) for product scope, technical boundaries, phase gates, and verification policy. Phase 7B adds the client Live session path; real provider and microphone behavior still needs an explicitly approved manual browser check.
