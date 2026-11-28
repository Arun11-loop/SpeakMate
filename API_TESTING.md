# API testing — Phase 7A

These examples target the local development server at `http://127.0.0.1:3000`. Start it with `npm run dev`; the script binds to loopback only. These endpoints do not require a database.

**A successful `POST /api/voice/token` makes a real request to Google's token provisioning API. Do not send that request without explicit approval.** The automated tests mock the provider and never make Gemini calls. A token response is a credential: do not save it to a shared Thunder Client collection, screenshot it, export it, or paste it into chat.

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
        "implementation": "not-included-in-phase-7a"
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

The API key remains on the server. The token route sends the selected scenario's pre-authored prompt/objective and validated preferences to Google's token service as constraints; it does not send a learner transcript or audio. A later browser Live session would send captured audio and conversation content directly to Google. Before adding that flow, obtain clear learner consent and explain external processing. Google documents that free-tier content may be used to improve its products; paid-tier content is not used for that purpose, but paid usage can incur charges. The project budget is zero, so billing must remain disabled and free-tier/model access must be verified manually ([Google Gemini API pricing and data-use tiers](https://ai.google.dev/gemini-api/docs/pricing)).

## SDK and model notes

The installed official SDK is `@google/genai` `3.6.1`. The current [Google model catalog](https://ai.google.dev/gemini-api/docs/models) documents `gemini-3.8-live` as its default Live model and `gemini-3.5-flash-lite` as the feedback model. It lists `gemini-3.1-flash-live-preview` as a legacy preview option, so account access is not assumed. The SDK's `Tokens.create` type documents ephemeral token support on `v1alpha`; Google's current [ephemeral-token guide](https://ai.google.dev/gemini-api/docs/ephemeral-tokens) and [Live API reference](https://ai.google.dev/api/live) show `v1beta`. This implementation pins the SDK and follows its explicit `Tokens.create` contract. The Live connection client is not part of Phase 7A. Re-check the SDK and official docs before changing that version.
