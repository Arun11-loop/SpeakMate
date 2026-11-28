import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getConfig } from "@/app/api/config/route";
import { GET as getHealth } from "@/app/api/health/route";

function configRequest(options: { url?: string; host?: string } = {}): NextRequest {
  return new NextRequest(options.url ?? "http://127.0.0.1:3000/api/config", {
    headers: { host: options.host ?? "127.0.0.1:3000" },
  });
}

function stubValidTokenSettings(): void {
  vi.stubEnv("GEMINI_API_KEY", "synthetic-api-key-for-tests");
  vi.stubEnv("GEMINI_LIVE_ENABLED", "true");
  vi.stubEnv("GEMINI_FEEDBACK_ENABLED", "true");
  vi.stubEnv("GEMINI_LIVE_MODEL", "gemini-3.8-live");
  vi.stubEnv("GEMINI_FEEDBACK_MODEL", "gemini-3.5-flash-lite");
  vi.stubEnv("GEMINI_TOKEN_ISSUER_SECRET", "synthetic-local-secret-".padEnd(43, "x"));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/health", () => {
  it("returns a lightweight keyless health response without contacting a provider", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GEMINI_LIVE_ENABLED", "false");
    vi.stubEnv("GEMINI_FEEDBACK_ENABLED", "false");

    const response = getHealth();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ status: "ok", service: "SpeakMate" });
  });
});

describe("GET /api/config", () => {
  it("reports keyless browser fallback and unverified Gemini status without exposing secrets", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GEMINI_LIVE_ENABLED", "false");
    vi.stubEnv("GEMINI_FEEDBACK_ENABLED", "false");
    vi.stubEnv("GEMINI_TOKEN_ISSUER_SECRET", "");

    const response = getConfig(configRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      status: "ok",
      features: {
        browserSpeech: {
          fallbackAvailable: true,
          serverCapability: "unknown",
          capabilityCheck: "performed-in-browser",
        },
        gemini: {
          configured: false,
          providerVerification: "not-configured",
          live: {
            enabled: false,
            model: "gemini-3.8-live",
            tokenIssuanceConfigured: false,
            localDevelopmentOnly: true,
          },
          feedback: {
            model: "gemini-3.5-flash-lite",
            enabled: false,
            available: false,
            modelSupported: true,
            localDevelopmentOnly: true,
            localAuthorizationConfigured: false,
          },
        },
      },
    });
  });

  it("distinguishes a present API key from an actual provider check", async () => {
    vi.stubEnv("NODE_ENV", "development");
    stubValidTokenSettings();

    const request = configRequest();
    expect(new URL(request.url).hostname).toBe("localhost");
    expect(request.headers.has("origin")).toBe(false);
    expect(request.headers.has("authorization")).toBe(false);

    const body = await getConfig(request).json();
    const responseText = JSON.stringify(body);

    expect(body).toMatchObject({
      features: {
        gemini: {
          configured: true,
          providerVerification: "not-checked",
          feedback: { enabled: true, available: true, localAuthorizationConfigured: true },
          live: {
            enabled: true,
            modelSupported: true,
            tokenIssuanceConfigured: true,
            localAuthorizationConfigured: true,
          },
        },
      },
    });
    expect(responseText).not.toContain("synthetic-api-key-for-tests");
    expect(responseText).not.toContain("synthetic-local-secret-");
  });

  it.each([
    ["external Host", { host: "example.invalid:3000" }],
    ["mismatched Host port", { host: "127.0.0.1:3001" }],
    ["malformed Host", { host: "127.0.0.1:03000" }],
    ["external request URL", { url: "http://example.invalid:3000/api/config" }],
  ] as const)("does not enable local token issuance for %s", async (_label, options) => {
    vi.stubEnv("NODE_ENV", "development");
    stubValidTokenSettings();

    const body = await getConfig(configRequest(options)).json();

    expect(body).toMatchObject({
      features: {
        gemini: {
          live: { tokenIssuanceConfigured: false },
          feedback: { enabled: true, available: false },
        },
      },
    });
  });

  it("keeps local token issuance unconfigured in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    stubValidTokenSettings();

    const body = await getConfig(configRequest()).json();

    expect(body).toMatchObject({
      features: {
        gemini: {
          configured: true,
          feedback: { enabled: true, available: false },
          live: {
            enabled: true,
            modelSupported: true,
            localAuthorizationConfigured: true,
            tokenIssuanceConfigured: false,
          },
        },
      },
    });
  });
});
