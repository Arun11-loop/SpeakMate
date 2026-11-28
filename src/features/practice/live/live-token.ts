import type { PracticeConfiguration } from "../scenarios";

export type EphemeralLiveToken = {
  token: string;
  model: string;
  expireTime: string;
  newSessionExpireTime: string;
};

export function buildLiveTokenRequest(
  configuration: PracticeConfiguration,
  issuerSecret: string,
): RequestInit {
  const body = {
    scenario: configuration.scenarioId,
    difficulty: configuration.difficulty,
    language: configuration.language,
    ...(configuration.technicalAudience ? { audience: configuration.technicalAudience } : {}),
  };
  return {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${issuerSecret}`,
    },
    body: JSON.stringify(body),
  };
}

export function parseEphemeralLiveToken(
  value: unknown,
  expectedModel: string,
  now = Date.now(),
): EphemeralLiveToken {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError("Invalid token response.");
  const record = value as Record<string, unknown>;
  const token = record.token;
  const model = record.model;
  const expireTime = record.expireTime;
  const newSessionExpireTime = record.newSessionExpireTime;
  const expiry = typeof expireTime === "string" ? Date.parse(expireTime) : Number.NaN;
  const sessionExpiry = typeof newSessionExpireTime === "string" ? Date.parse(newSessionExpireTime) : Number.NaN;
  if (
    record.tokenType !== "ephemeral" ||
    typeof token !== "string" || !/^auth_tokens\/[A-Za-z0-9._-]+$/.test(token) ||
    typeof model !== "string" || model !== expectedModel ||
    !Number.isFinite(expiry) || expiry <= now ||
    !Number.isFinite(sessionExpiry) || sessionExpiry <= now || sessionExpiry > expiry
  ) {
    throw new TypeError("Invalid token response.");
  }
  return { token, model, expireTime: expireTime as string, newSessionExpireTime: newSessionExpireTime as string };
}
