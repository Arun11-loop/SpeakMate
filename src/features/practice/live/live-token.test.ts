import { describe, expect, it } from "vitest";
import { practiceScenarios, type PracticeConfiguration } from "../scenarios";
import { buildLiveTokenRequest, parseEphemeralLiveToken } from "./live-token";

const configuration: PracticeConfiguration = {
  scenarioId: practiceScenarios[1].id,
  difficulty: "assisted",
  language: "english-kannada",
  technicalAudience: "recruiter",
};
const valid = {
  token: "auth_tokens/synthetic-ephemeral-token",
  tokenType: "ephemeral",
  model: "gemini-3.8-live",
  expireTime: "2026-11-28T10:10:00.000Z",
  newSessionExpireTime: "2026-11-28T10:01:00.000Z",
};

describe("Live token handoff", () => {
  it("sends the local bearer secret only in the authorization header", () => {
    const secret = "synthetic-local-secret-that-must-not-be-in-body";
    const request = buildLiveTokenRequest(configuration, secret);
    const body = String(request.body);

    expect(request).toMatchObject({ method: "POST", credentials: "same-origin" });
    expect(new Headers(request.headers).get("authorization")).toBe(`Bearer ${secret}`);
    expect(new Headers(request.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(body)).toEqual({
      scenario: "technical-project",
      difficulty: "assisted",
      language: "english-kannada",
      audience: "recruiter",
    });
    expect(body).not.toContain(secret);
  });

  it("accepts a fresh, model-bound ephemeral token response", () => {
    expect(parseEphemeralLiveToken(valid, "gemini-3.8-live", Date.parse("2026-11-28T10:00:00.000Z"))).toEqual({
      token: valid.token,
      model: valid.model,
      expireTime: valid.expireTime,
      newSessionExpireTime: valid.newSessionExpireTime,
    });
  });

  it.each([
    [{ ...valid, token: "AIza-permanent-key" }, "gemini-3.8-live", "2026-11-28T10:00:00.000Z"],
    [valid, "other-model", "2026-11-28T10:00:00.000Z"],
    [{ ...valid, expireTime: "2026-11-28T09:59:59.000Z" }, "gemini-3.8-live", "2026-11-28T10:00:00.000Z"],
    [{ ...valid, newSessionExpireTime: "bad-date" }, "gemini-3.8-live", "2026-11-28T10:00:00.000Z"],
  ] as const)("rejects malformed, expired, or mismatched token responses", (body, model, now) => {
    expect(() => parseEphemeralLiveToken(body, model, Date.parse(now))).toThrow("Invalid token response");
  });
});
