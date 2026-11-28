import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFixedWindowLimiter } from "@/lib/api/fixed-window-limiter";
import { GeminiProviderError, type LiveTokenResult } from "@/lib/ai/gemini-provider";
import { createTokenPostHandler } from "@/app/api/voice/token/route";

const LOCAL_SECRET = "local-test-secret-".padEnd(43, "x");
const VALID_BODY = JSON.stringify({
  scenario: "campus-interview",
  difficulty: "assisted",
  language: "english",
});
const ISSUED_TOKEN: LiveTokenResult = {
  token: "auth_tokens/mock-ephemeral-token",
  model: "gemini-3.8-live",
  expireTime: "2026-11-28T10:10:00.000Z",
  newSessionExpireTime: "2026-11-28T10:01:00.000Z",
};

function makeProvider(issue = vi.fn(async (): Promise<LiveTokenResult> => ISSUED_TOKEN)) {
  return { createLiveToken: issue };
}

function makeRequest(options: {
  body?: string;
  contentType?: string;
  host?: string;
  origin?: string;
  authorization?: string;
  contentLength?: string;
} = {}): Request {
  const headers = new Headers({
    host: options.host ?? "127.0.0.1:3000",
    origin: options.origin ?? "http://127.0.0.1:3000",
    authorization: options.authorization ?? `Bearer ${LOCAL_SECRET}`,
    "content-type": options.contentType ?? "application/json",
  });
  if (options.contentLength !== undefined) headers.set("content-length", options.contentLength);

  return new Request("http://127.0.0.1:3000/api/voice/token", {
    method: "POST",
    headers,
    body: options.body ?? VALID_BODY,
  });
}

function makeNextRequest(options: {
  body?: string;
  host?: string;
  origin?: string;
  authorization?: string;
} = {}): NextRequest {
  return new NextRequest("http://127.0.0.1:3000/api/voice/token", {
    method: "POST",
    headers: {
      host: options.host ?? "127.0.0.1:3000",
      origin: options.origin ?? "http://127.0.0.1:3000",
      authorization: options.authorization ?? `Bearer ${LOCAL_SECRET}`,
      "content-type": "application/json",
    },
    body: options.body ?? VALID_BODY,
  });
}

function json(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("GEMINI_API_KEY", "fake-server-key-for-tests");
  vi.stubEnv("GEMINI_LIVE_MODEL", "gemini-3.8-live");
  vi.stubEnv("GEMINI_FEEDBACK_MODEL", "gemini-3.5-flash-lite");
  vi.stubEnv("GEMINI_LIVE_ENABLED", "true");
  vi.stubEnv("GEMINI_TOKEN_ISSUER_SECRET", LOCAL_SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/voice/token", () => {
  it("returns a no-store ephemeral token response for a valid local request", async () => {
    const provider = makeProvider();
    const response = await createTokenPostHandler(provider)(makeRequest());
    const body = await json(response);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(body).toEqual({
      token: ISSUED_TOKEN.token,
      tokenType: "ephemeral",
      model: ISSUED_TOKEN.model,
      expireTime: ISSUED_TOKEN.expireTime,
      newSessionExpireTime: ISSUED_TOKEN.newSessionExpireTime,
    });
    expect(JSON.stringify(body)).not.toContain("fake-server-key-for-tests");
    expect(provider.createLiveToken).toHaveBeenCalledWith(
      { scenarioId: "campus-interview", difficulty: "assisted", language: "english" },
      expect.objectContaining({ apiKeyConfigured: true, liveEnabled: true }),
    );
  });

  it("accepts a NextRequest after NextURL normalizes the loopback hostname", async () => {
    const request = makeNextRequest();
    expect(new URL(request.url).hostname).toBe("localhost");

    const provider = makeProvider();
    const response = await createTokenPostHandler(provider)(request);

    expect(response.status).toBe(200);
    expect(provider.createLiveToken).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["cross-origin Origin", { origin: "http://evil.example:3000" }],
    ["mismatched Origin port", { origin: "http://127.0.0.1:3001" }],
    ["mismatched Host port", { host: "127.0.0.1:3001" }],
    ["localhost external Host", { host: "localhost:3000" }],
    ["external Host", { host: "192.168.1.10:3000" }],
    ["noncanonical Host port", { host: "127.0.0.1:03000" }],
    ["Origin with a path", { origin: "http://127.0.0.1:3000/path" }],
    ["malformed Origin", { origin: "http://[" }],
    ["opaque Origin", { origin: "null" }],
  ] as const)("rejects a normalized NextRequest with %s", async (_label, options) => {
    const provider = makeProvider();
    const response = await createTokenPostHandler(provider)(makeNextRequest(options));

    expect(response.status).toBe(403);
    expect(provider.createLiveToken).not.toHaveBeenCalled();
  });

  it("rejects production, non-loopback, cross-origin, and missing bearer authorization", async () => {
    const provider = makeProvider();
    const handler = createTokenPostHandler(provider);

    vi.stubEnv("NODE_ENV", "production");
    expect((await handler(makeRequest())).status).toBe(404);
    vi.stubEnv("NODE_ENV", "development");

    expect((await handler(makeRequest({ host: "192.168.1.10:3000" }))).status).toBe(403);
    expect((await handler(makeRequest({ origin: "http://evil.example" }))).status).toBe(403);
    expect((await handler(makeRequest({ authorization: "" }))).status).toBe(401);
    expect((await handler(makeRequest({ authorization: "Bearer wrong-secret" }))).status).toBe(401);
    expect(provider.createLiveToken).not.toHaveBeenCalled();
  });

  it.each([
    [{ GEMINI_LIVE_ENABLED: "false" }, 503, "GEMINI_LIVE_DISABLED"],
    [{ GEMINI_API_KEY: "" }, 503, "GEMINI_NOT_CONFIGURED"],
    [{ GEMINI_LIVE_MODEL: "unknown-model" }, 503, "GEMINI_CONFIGURATION_INVALID"],
    [{ GEMINI_TOKEN_ISSUER_SECRET: "short" }, 503, "GEMINI_CONFIGURATION_INVALID"],
    [{ GEMINI_TOKEN_ISSUER_SECRET: "" }, 503, "LOCAL_TOKEN_ISSUER_NOT_CONFIGURED"],
  ] as const)("fails closed for incomplete or invalid configuration", async (overrides, status, code) => {
    for (const [key, value] of Object.entries(overrides)) {
      vi.stubEnv(key, value ?? "");
    }
    const provider = makeProvider();
    const response = await createTokenPostHandler(provider)(makeRequest());
    const body = await json(response);

    expect(response.status).toBe(status);
    expect(body).toMatchObject({ error: { code } });
    expect(provider.createLiveToken).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid JSON", "{broken", "application/json", 400, "INVALID_JSON", undefined],
    ["wrong content type", VALID_BODY, "text/plain", 415, "UNSUPPORTED_MEDIA_TYPE", undefined],
    ["declared body above limit", VALID_BODY, "application/json", 413, "REQUEST_TOO_LARGE", "5000"],
    ["stream body above limit", "x".repeat(5_000), "application/json", 413, "REQUEST_TOO_LARGE", undefined],
  ] as const)("rejects %s", async (_label, bodyText, contentType, status, code, contentLength) => {
    const response = await createTokenPostHandler(makeProvider())(makeRequest({
      body: bodyText,
      contentType,
      contentLength,
    }));
    expect(response.status).toBe(status);
    expect(await json(response)).toMatchObject({ error: { code } });
  });

  it.each([
    ["unknown scenario", { scenario: "made-up", difficulty: "assisted", language: "english" }],
    ["missing technical audience", { scenario: "technical-project", difficulty: "guided", language: "english" }],
    ["audience on a nontechnical scenario", { scenario: "campus-interview", difficulty: "guided", language: "english", audience: "recruiter" }],
    ["unknown difficulty", { scenario: "campus-interview", difficulty: "expert", language: "english" }],
    ["unknown language", { scenario: "campus-interview", difficulty: "guided", language: "klingon" }],
    ["unrecognized transcript input", { scenario: "campus-interview", difficulty: "guided", language: "english", transcript: "private learner content" }],
    ["non-string configuration value", { scenario: "campus-interview", difficulty: ["guided"], language: "english" }],
  ] as const)("rejects %s using the existing scenario rules", async (_label, bodyValue) => {
    const provider = makeProvider();
    const response = await createTokenPostHandler(provider)(makeRequest({ body: JSON.stringify(bodyValue) }));

    expect(response.status).toBe(400);
    expect(await json(response)).toMatchObject({
      error: { code: "INVALID_PRACTICE_CONFIGURATION" },
    });
    expect(provider.createLiveToken).not.toHaveBeenCalled();
  });

  it.each([
    { scenario: "technical-project", difficulty: "guided", language: "english", audience: "technical-interviewer" },
    { scenario: "technical-project", difficulty: "assisted", language: "english-kannada", audience: "recruiter" },
    { scenario: "technical-project", difficulty: "independent", language: "english", audience: "nontechnical-audience" },
  ])("accepts validated technical audience config %o", async (configuration) => {
    const provider = makeProvider();
    const response = await createTokenPostHandler(provider)(makeRequest({ body: JSON.stringify(configuration) }));

    expect(response.status).toBe(200);
    expect(provider.createLiveToken).toHaveBeenCalledWith(
      expect.objectContaining({ scenarioId: "technical-project" }),
      expect.anything(),
    );
  });

  it.each([
    [new GeminiProviderError("AUTHENTICATION_FAILED"), 502, "GEMINI_AUTHENTICATION_FAILED"],
    [new GeminiProviderError("QUOTA_EXHAUSTED"), 429, "GEMINI_QUOTA_EXHAUSTED"],
    [new GeminiProviderError("MODEL_UNAVAILABLE"), 503, "GEMINI_MODEL_UNAVAILABLE"],
    [new GeminiProviderError("PROVIDER_TIMEOUT"), 504, "GEMINI_TIMEOUT"],
    [new GeminiProviderError("NETWORK_FAILURE"), 503, "GEMINI_UNAVAILABLE"],
    [new GeminiProviderError("UNEXPECTED_PROVIDER_RESPONSE"), 502, "GEMINI_RESPONSE_INVALID"],
  ] as const)("maps provider failures to sanitized responses", async (providerError, status, code) => {
    const provider = makeProvider(vi.fn().mockRejectedValue(
      Object.assign(providerError, { message: "private-key learner transcript" }),
    ));
    const response = await createTokenPostHandler(provider)(makeRequest());
    const responseText = await response.text();

    expect(response.status).toBe(status);
    expect(responseText).toContain(code);
    expect(responseText).not.toMatch(/private-key|learner transcript|fake-server-key-for-tests/i);
  });

  it("limits successful-credential callers to five issuance attempts per minute", async () => {
    const provider = makeProvider();
    const handler = createTokenPostHandler(provider, createFixedWindowLimiter(5, 60_000));

    for (let index = 0; index < 5; index += 1) {
      expect((await handler(makeRequest())).status).toBe(200);
    }
    const limited = await handler(makeRequest());

    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect(await json(limited)).toMatchObject({ error: { code: "RATE_LIMITED" } });
    expect(provider.createLiveToken).toHaveBeenCalledTimes(5);
  });
});
