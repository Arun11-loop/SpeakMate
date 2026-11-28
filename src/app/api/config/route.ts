import { jsonResponse } from "@/lib/api/json-response";
import { isLocalLoopbackRequest } from "@/lib/api/local-token-access";
import { readGeminiEnvironment } from "@/lib/ai/gemini-config";

export function GET(request: Request): Response {
  const environment = readGeminiEnvironment();
  const localDevelopment = process.env.NODE_ENV === "development";
  const loopbackRequest = isLocalLoopbackRequest(request);
  const tokenIssuanceConfigured =
    localDevelopment &&
    loopbackRequest &&
    environment.apiKeyConfigured &&
    environment.liveEnabled &&
    environment.liveModelSupported &&
    environment.tokenIssuerSecretValid;

  return jsonResponse({
    status: "ok",
    features: {
      browserSpeech: {
        fallbackAvailable: true,
        serverCapability: "unknown",
        capabilityCheck: "performed-in-browser",
      },
      gemini: {
        configured: environment.apiKeyConfigured,
        providerVerification: environment.apiKeyConfigured ? "not-checked" : "not-configured",
        live: {
          enabled: environment.liveEnabled,
          model: environment.liveModel,
          modelSupported: environment.liveModelSupported,
          tokenIssuanceConfigured,
          localDevelopmentOnly: true,
          localAuthorizationConfigured: environment.tokenIssuerSecretValid,
        },
        feedback: {
          model: environment.feedbackModel,
          modelSupported: environment.feedbackModelSupported,
          enabled: false,
          implementation: "not-included-in-phase-7a",
        },
      },
    },
    configurationIssues: environment.configurationIssues,
  });
}
