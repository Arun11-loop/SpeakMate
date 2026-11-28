export type PublicLiveConfig = { tokenIssuanceConfigured: boolean; model: string; apiKeyConfigured?: boolean };

export function parsePublicLiveConfig(value: unknown): PublicLiveConfig | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const features = (value as Record<string, unknown>).features;
  if (typeof features !== "object" || features === null) return undefined;
  const gemini = (features as Record<string, unknown>).gemini;
  if (typeof gemini !== "object" || gemini === null) return undefined;
  const live = (gemini as Record<string, unknown>).live;
  if (typeof live !== "object" || live === null) return undefined;
  const record = live as Record<string, unknown>;
  if (typeof record.tokenIssuanceConfigured !== "boolean" || typeof record.model !== "string") return undefined;
  const configured = (gemini as Record<string, unknown>).configured;
  return {
    tokenIssuanceConfigured: record.tokenIssuanceConfigured,
    model: record.model,
    ...(typeof configured === "boolean" ? { apiKeyConfigured: configured } : {}),
  };
}

export function shouldOfferCredentialFreeFallback(config: PublicLiveConfig | undefined): boolean {
  return config?.tokenIssuanceConfigured !== true;
}
