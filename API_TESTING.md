# API testing — Phase 7A and Phase 7B

These examples target the local development server at `http://127.0.0.1:3000`. Start it with `npm run dev`; the script binds to loopback only. These endpoints do not require a database.

**A successful `POST /api/voice/token` makes a real request to Google's token provisioning API, and a Live browser session sends audio and conversation content to Google. Do not make either request without explicit approval.** The automated tests mock or isolate the provider and never make Gemini calls. A token response is a credential: do not save it to a shared Thunder Client collection, screenshot it, export it, or paste it into chat.

## `GET /api/health`

No headers or credentials are required. The handler makes no external request.

```http
GET http://127.0.0.1:3000/api/health
```

Expected: `200 OK`

```json
{
  "status": "ok",
  "service": "SpeakMate"
}
```

## `GET /api/config`

No headers or credentials are required, including `Origin` and `Authorization`. The handler makes no external request. `browserSpeech.fallbackAvailable` means typed practice is available without browser speech recognition. The server cannot detect the requesting browser's recognition support, so `serverCapability` is `unknown`; the browser performs that capability check. The response also distinguishes configured Gemini settings from provider verification and never claims Gemini is reachable merely because a key is present.

`live.tokenIssuanceConfigured` is true only in development when the request URL and `Host` identify the same `127.0.0.1` address and port, and all server-side token settings are valid. Next.js 16.4.6 may normalize the internal URL hostname to `localhost`; the check accounts for that while still rejecting external or mismatched `Host` values. This status check does not require an Origin or bearer header.

```http
GET http://127.0.0.1:3000/api/config
```

Expected: `200 OK`. With no `.env.local`, the response includes values similar to:

```json
{
  "status": "ok",
  "features": {
    "browserSpeech": {
      "fallbackAvailable": true,
      "serverCapability": "unknown",
      "capabilityCheck": "performed-in-browser"
    },
    "gemini": {
      "configured": false,
      "providerVerification": "not-configured",
      "live": {
        "enabled": false,
        "model": "gemini-3.8-live",
        "modelSupported": true,
        "tokenIssuanceConfigured": false,
        "localDevelopmentOnly": true,
        "localAuthorizationConfigured": false
      },
      "feedback": {
        "model": "gemini-3.5-flash-lite",
        "modelSupported": true,
        "enabled": false,
        "available": false,
        "localDevelopmentOnly": true,
        "localAuthorizationConfigured": false
      }
    },
    "configurationIssues": []
  }
}
```

The `providerVerification` field stays `not-checked` when a key is configured. This endpoint deliberately does not probe Google. A successful token request only verifies token provisioning at that time; it does not prove a client Live session can connect.

## `POST /api/voice/token`

This endpoint is disabled by default. It only runs in development, on the same-origin `127.0.0.1` address, with `GEMINI_LIVE_ENABLED=true`, a server API key, a valid local issuer secret, and valid bearer authentication. It allows at most five token requests per process per minute. `npm run dev` binds Next.js exclusively to `127.0.0.1`.

Next.js 16.4.6 normalizes the internal request URL hostname from `127.0.0.1` to `localhost`. The route therefore validates the external `Host` and `Origin` independently: both must identify `127.0.0.1` on the request's exact port, and the Origin must be the matching HTTP origin. Keep using the `127.0.0.1` URL shown above. Mismatched ports, other hosts, cross-origin values, and malformed headers are rejected. Forwarding headers are not used, and Host/Origin checks do not replace bearer authentication.

Required headers:

```http
Content-Type: application/json
Origin: http://127.0.0.1:3000
Authorization: Bearer {{localIssuerSecret}}
```

Thunder Client supplies the `Host` header for the request URL. Keep `localIssuerSecret` in a private local Thunder Client environment and do not export that environment. The bearer secret is separate from the permanent Gemini API key. Host and Origin checks are loopback and CSRF checks; they are not authentication by themselves.

With Live disabled (the default) and no credentials configured, a local POST returns `503 GEMINI_LIVE_DISABLED` and does not contact Google. A successful POST provisions a real token through Google's API; only enable the feature and send a success-bound request after approving that provider call.

Valid campus interview request:

```json
{
  "scenario": "campus-interview",
  "difficulty": "assisted",
  "language": "english"
}
```

Valid technical project request:

```json
{
  "scenario": "technical-project",
  "difficulty": "guided",
  "language": "english-kannada",
  "audience": "recruiter"
}
```

Supported scenarios are `campus-interview`, `technical-project`, `everyday-conversation`, and `classroom-discussion`. Difficulty is `guided`, `assisted`, or `independent`; language is `english` or `english-kannada`. Technical Project requires one of `technical-interviewer`, `recruiter`, or `nontechnical-audience`. Unknown fields such as `transcript` are rejected; this endpoint does not accept learner audio or conversation text.

Expected successful status: `200 OK`. The response contains the short-lived token and expiry information:

```json
{
  "token": "auth_tokens/<ephemeral-token-value>",
  "tokenType": "ephemeral",
  "model": "gemini-3.8-live",
  "expireTime": "<provider-expiry-time>",
  "newSessionExpireTime": "<provider-session-start-deadline>"
}
```

The actual response is sensitive and has `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. The server requests a single-use token, permits a new session for one minute, and sets a ten-minute session expiry. The server constrains the token to the allowlisted model and SpeakMate's audio configuration.

### Expected error statuses

| Status | Example codes | Meaning |
|---|---|---|
| `400` | `INVALID_JSON`, `INVALID_PRACTICE_CONFIGURATION` | Malformed JSON, unsupported fields, or invalid scenario settings |
| `401` | `UNAUTHORIZED` | Missing or invalid local bearer secret |
| `403` | `LOCAL_ORIGIN_REQUIRED` | Request is not same-origin loopback |
| `404` | `LOCAL_DEVELOPMENT_ONLY` | Token endpoint was called outside development |
| `413` | `REQUEST_TOO_LARGE` | Body exceeds 4 KB |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Request is not JSON |
| `429` | `RATE_LIMITED`, `GEMINI_QUOTA_EXHAUSTED` | Local rate limit or provider quota |
| `502` | `GEMINI_AUTHENTICATION_FAILED`, `GEMINI_RESPONSE_INVALID` | Provider rejected server credentials or returned an invalid response |
| `503` | `GEMINI_LIVE_DISABLED`, `GEMINI_NOT_CONFIGURED`, `GEMINI_MODEL_UNAVAILABLE`, `GEMINI_UNAVAILABLE` | Feature disabled, missing setup, model unavailable, or provider unavailable |
| `504` | `GEMINI_TIMEOUT` | Provider request exceeded the SDK timeout |

Example invalid request: technical project without a required audience.

```json
{
  "scenario": "technical-project",
  "difficulty": "guided",
  "language": "english"
}
```

Expected: `400` with `INVALID_PRACTICE_CONFIGURATION`.

## Keyless verification

With no `.env.local` file:

1. Run `npm run dev`.
2. Send the two GET requests above and confirm `200` responses.
3. Send the valid token request body with the required local headers. It should return `503` with `GEMINI_LIVE_DISABLED` and should not contact Google.
4. Continue to use browser speech, typed fallback, analytics, rule-based feedback, and post-session review as before.

## Optional local Gemini setup

Do not perform this setup unless provider testing has been explicitly approved. No live provider request was run for Phase 7A.

1. Check current model access, free-tier availability, quotas, and data-use terms in the Google account that will own the API key. Do not enable billing, add a payment method, or test a model that is not available at zero cost.
2. Copy `.env.example` to `.env.local` locally. Set `GEMINI_API_KEY` there; never use a `NEXT_PUBLIC_*` name.
3. Generate a separate local-only bearer secret with Node and store it only in `.env.local` and a private Thunder Client environment. For example: `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`.
4. Set `GEMINI_TOKEN_ISSUER_SECRET` to that value and set `GEMINI_LIVE_ENABLED=true`. Keep the documented model defaults unless the allowlist is deliberately reviewed and changed.
5. Restart `npm run dev`. Use the token POST only for the approved manual verification, then clear Thunder Client response history and any copied token.

The API key remains on the server. The token route sends the selected scenario's pre-authored prompt/objective and validated preferences to Google's token service as constraints; it does not send a learner transcript or audio. Phase 7B's browser Live mode sends captured audio and conversation content directly to Google only after the learner checks the in-page consent. Google documents that free-tier content may be used to improve its products; paid-tier content is not used for that purpose, but paid usage can incur charges. The project budget is zero, so billing must remain disabled and free-tier/model access must be verified manually ([Google Gemini API pricing and data-use tiers](https://ai.google.dev/gemini-api/docs/pricing)).

## Optional Live browser session — Phase 7B

The Studio's **Gemini Live AI Coach** mode is a client-side audio session. It is shown as available only when `GET /api/config` reports `live.tokenIssuanceConfigured: true`. The browser asks for microphone access only after the learner checks the Google processing consent and selects **Start Gemini Live practice**. It obtains a fresh token from the local endpoint, connects with the installed `@google/genai` SDK, then streams microphone audio directly to Google. The permanent API key stays on the server. The SDK receives the short-lived token only for this session.

Before a future manual test, verify free-tier/model access and zero-cost operation in the Google account. Do not enable billing. An approved manual test can follow these steps:

1. Start the development server with `npm run dev` and open `http://127.0.0.1:3000`.
2. Select a scenario and open its Studio. Browser Practice remains selected by default.
3. Select **Gemini Live AI Coach**. If local token issuance is unavailable, use the credential-free Browser Practice option.
4. Read the on-page notice, enter the separate local issuer secret in its masked input, and check the explicit consent box. Do not paste the permanent Gemini API key into the browser.
5. Select **Start Gemini Live practice** and grant microphone permission. Speak naturally, listen to the coach, and try **Done speaking**, interruption, **Stop and release microphone**, and **Finish session**.
6. Review learner and coach transcript separation. The finalized learner transcription drives recognized word/filler counts; corrected text does not change those counts. Speaking pace is unavailable because no reliable learner-only speaking timer exists.
7. Confirm that stop, finish, error, cancellation, or navigation away releases the microphone and closes the Live connection. Starting another session requires a new token; there is no automatic reconnect.

SpeakMate does not persist raw audio, the local bearer secret, or session transcripts. Google processes audio and conversation content during a Live session. Google notes that free-tier content may be used to improve its products; avoid confidential or sensitive details. No actual Gemini Live connection or microphone session was run while implementing Phase 7B.

The installed `@google/genai` version is `3.6.1`; both the server token issuer and browser Live client use the shared `v1alpha` SDK setting because that is the installed SDK's constrained-token contract. Google's current Live ephemeral-token guides also document a `v1beta` flow. This implementation has not claimed an end-to-end provider compatibility check; verify it with an approved zero-cost manual session before treating the integration as provider-validated. See Google's [Live API overview](https://aistudio.google.com/docs/live-api), [WebSocket guide](https://aistudio.google.com/docs/live-api/get-started-websocket), [Live capabilities](https://aistudio.google.com/docs/live-api/capabilities), and [ephemeral-token guide](https://aistudio.google.com/docs/live-api/ephemeral-tokens).

## SDK and model notes

The installed official SDK is `@google/genai` `3.6.1`. The current [Google model catalog](https://ai.google.dev/gemini-api/docs/models) documents `gemini-3.8-live` as its default Live model and `gemini-3.5-flash-lite` as the feedback model. It lists `gemini-3.1-flash-live-preview` as a legacy preview option, so account access is not assumed. The SDK's `Tokens.create` type documents ephemeral token support on `v1alpha`; Google's current [ephemeral-token guide](https://ai.google.dev/gemini-api/docs/ephemeral-tokens) and [Live API reference](https://ai.google.dev/api/live) show `v1beta`. This implementation pins the SDK and follows its explicit `Tokens.create` contract. The Live connection client is not part of Phase 7A. Re-check the SDK and official docs before changing that version.


## Phase 7C — `POST /api/feedback`

Use `http://127.0.0.1:3000` in development only. Set `GEMINI_FEEDBACK_ENABLED=true` in ignored `.env.local` only for an approved manual request; retain the existing server key and separate local authorization secret. Restart dev. `GET /api/config` should report `features.gemini.feedback.available=true` locally, without checking Google. Production and keyless startup do not call Gemini.

In Thunder Client, use POST `http://127.0.0.1:3000/api/feedback`, `Content-Type: application/json`, `Origin: http://127.0.0.1:3000`, and Bearer Auth with your local issuer secret (not the API key). Do not screenshot or export the authorization value. Use only synthetic practice data, for example:

```json
{
  "sessionId": "manual-feedback-1",
  "scenario": "campus-interview",
  "difficulty": "assisted",
  "language": "english",
  "practiceMode": "browser",
  "attempt": { "kind": "baseline", "number": 1, "baselineSessionId": "manual-feedback-1" },
  "responses": [{
    "id": "manual-response-1", "promptIndex": 0, "source": "typed",
    "completion": "completed", "text": "I built a small app to help students practise explaining their projects.",
    "edited": false, "listeningDurationMs": null, "coachQuestion": "Tell me about your project."
  }],
  "measurements": {
    "recognizedWordCount": null, "estimatedSpeakingPaceWpm": null,
    "recognizedFillerCount": null, "potentialFillerPhraseCount": null,
    "fillerOccurrencesPer100Words": null, "actualSessionDurationMs": null,
    "aggregateListeningDurationMs": null, "completedResponseCount": 1,
    "completedSpeechResponseCount": 0, "incompleteResponseCount": 0,
    "typedResponseCount": 1, "spokenResponseCount": 0
  }
}
```

Without authorization, expect 401; with a nonmatching Origin, 403; with an empty responses array and valid authorization, 400. None should contact Google. With explicit approval, make one authorized valid request; if the provider succeeds, expect 200 with `feedback.source=gemini`, `assessmentKind=ai-assessed`, the same session ID, grounded observations, technique, goal and retry challenge. Verify the evidence quotes manually. The request limit is 32 KiB, at most 20 responses, 2,000 characters per response text, 500 per coach prompt, and 12,000 combined transcript/prompt characters. Local rate limit is ten requests per process per minute; provider quotas are separate. Do not retry repeatedly after a provider error. Timeout, quota, invalid response and unavailable model errors leave rule-based coaching intact. Remove sensitive request history afterward. The actual provider schema/model/SDK behavior remains unverified until a real request succeeds.
