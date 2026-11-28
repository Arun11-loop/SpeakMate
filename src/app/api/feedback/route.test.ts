import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFeedbackPostHandler } from "./route";
import { createFixedWindowLimiter } from "@/lib/api/fixed-window-limiter";
import { validateAndGroundFeedbackResponse } from "@/lib/ai/feedback-contract";
import { GeminiFeedbackProviderError } from "@/lib/ai/gemini-feedback-provider";
import { feedbackRequest, rawFeedback } from "@/test/feedback-fixtures";

const secret = "synthetic-feedback-test-secret-".padEnd(43, "x");
function makeRequest(body = JSON.stringify(feedbackRequest()), headers: Record<string, string> = {}) {
  return new Request("http://127.0.0.1:3000/api/feedback", {
    method: "POST", body, headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", authorization: `Bearer ${secret}`, "content-type": "application/json", ...headers },
  });
}
function mockProvider() {
  return { generateFeedback: vi.fn(async () => validateAndGroundFeedbackResponse(rawFeedback(), feedbackRequest(), "gemini-3.5-flash-lite")!) };
}
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("GEMINI_API_KEY", "synthetic-server-key");
  vi.stubEnv("GEMINI_LIVE_ENABLED", "false");
  vi.stubEnv("GEMINI_FEEDBACK_ENABLED", "true");
  vi.stubEnv("GEMINI_LIVE_MODEL", "gemini-3.8-live");
  vi.stubEnv("GEMINI_FEEDBACK_MODEL", "gemini-3.5-flash-lite");
  vi.stubEnv("GEMINI_TOKEN_ISSUER_SECRET", secret);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/feedback", () => {
  it("accepts a valid authorized request, does not cache or expose credentials", async () => {
    const provider = mockProvider();
    const response = await createFeedbackPostHandler(provider)(makeRequest());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const text = await response.text();
    expect(JSON.parse(text).feedback.sessionId).toBe("session-1");
    expect(text).not.toContain(secret);
    expect(text).not.toContain("synthetic-server-key");
    expect(provider.generateFeedback).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["NODE_ENV", "production", 404],
    ["GEMINI_FEEDBACK_ENABLED", "false", 503],
    ["GEMINI_API_KEY", "", 503],
    ["GEMINI_TOKEN_ISSUER_SECRET", "short", 503],
  ] as const)("rejects %s=%s before provider calls", async (key, value, status) => {
    vi.stubEnv(key, value);
    const provider = mockProvider();
    expect((await createFeedbackPostHandler(provider)(makeRequest())).status).toBe(status);
    expect(provider.generateFeedback).not.toHaveBeenCalled();
  });
  it.each([
    [{ authorization: "Bearer wrong" }, 401],
    [{ origin: "http://evil.invalid" }, 403],
    [{ host: "127.0.0.1:3001" }, 403],
    [{ "content-type": "text/plain" }, 415],
  ] as const)("rejects invalid headers before provider calls", async (headers, status) => {
    const provider = mockProvider();
    expect((await createFeedbackPostHandler(provider)(makeRequest(undefined, headers))).status).toBe(status);
    expect(provider.generateFeedback).not.toHaveBeenCalled();
  });
  it.each([
    ["{", 400],
    [JSON.stringify({ ...feedbackRequest(), responses: [] }), 400],
    ["x".repeat(32769), 413],
  ] as const)("rejects invalid, empty or oversized bodies", async (body, status) => {
    const provider = mockProvider();
    expect((await createFeedbackPostHandler(provider)(makeRequest(body))).status).toBe(status);
    expect(provider.generateFeedback).not.toHaveBeenCalled();
  });
  it("limits repeated requests before a second provider call", async () => {
    const provider = mockProvider();
    const handler = createFeedbackPostHandler(provider, createFixedWindowLimiter(1, 60000));
    expect((await handler(makeRequest())).status).toBe(200);
    const limited = await handler(makeRequest());
    expect(limited.status).toBe(429);
    expect(limited.headers.has("retry-after")).toBe(true);
    expect(provider.generateFeedback).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["QUOTA_EXHAUSTED", 429], ["PROVIDER_TIMEOUT", 504], ["UNEXPECTED_PROVIDER_RESPONSE", 502],
  ] as const)("maps provider failure %s to a safe response", async (code, status) => {
    const provider = mockProvider();
    provider.generateFeedback.mockRejectedValueOnce(new GeminiFeedbackProviderError(code));
    const response = await createFeedbackPostHandler(provider)(makeRequest());
    expect(response.status).toBe(status);
    expect(await response.text()).not.toContain(secret);
  });
});
