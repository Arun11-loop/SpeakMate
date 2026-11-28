import { describe, expect, it, vi } from "vitest";
import { createGeminiFeedbackProvider, type GeminiFeedbackClientFactory } from "./gemini-feedback-provider";
import { readGeminiEnvironment } from "./gemini-config";
import { feedbackRequest, rawFeedback } from "@/test/feedback-fixtures";

const environment = readGeminiEnvironment({ GEMINI_API_KEY: "synthetic-key", GEMINI_FEEDBACK_ENABLED: "true" });
function mockProvider() {
  const generateContent = vi.fn().mockResolvedValue({ text: JSON.stringify(rawFeedback()) });
  const factory: GeminiFeedbackClientFactory = () => ({ models: { generateContent } }) as unknown as ReturnType<GeminiFeedbackClientFactory>;
  return { generateContent, provider: createGeminiFeedbackProvider(factory) };
}
describe("Gemini feedback provider (mocked)", () => {
  it("requests structured JSON and grounds the response", async () => {
    const { provider, generateContent } = mockProvider();
    const result = await provider.generateFeedback(feedbackRequest(), environment);
    expect(result.sessionId).toBe("session-1");
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(generateContent.mock.calls[0][0]).toMatchObject({ model: "gemini-3.5-flash-lite", config: { responseMimeType: "application/json", temperature: 0.3 } });
  });
  it("does not call a disabled provider", async () => {
    const { provider, generateContent } = mockProvider();
    await expect(provider.generateFeedback(feedbackRequest(), { ...environment, feedbackEnabled: false })).rejects.toMatchObject({ code: "FEEDBACK_DISABLED" });
    expect(generateContent).not.toHaveBeenCalled();
  });
  it("rejects malformed and ungrounded provider output", async () => {
    const { provider, generateContent } = mockProvider();
    generateContent.mockResolvedValueOnce({ text: "invalid JSON" });
    await expect(provider.generateFeedback(feedbackRequest(), environment)).rejects.toMatchObject({ code: "UNEXPECTED_PROVIDER_RESPONSE" });
    generateContent.mockResolvedValueOnce({ text: JSON.stringify({ ...rawFeedback(), strengths: [] }) });
    await expect(provider.generateFeedback(feedbackRequest(), environment)).rejects.toMatchObject({ code: "UNEXPECTED_PROVIDER_RESPONSE" });
  });
  it("classifies quota errors without retrying in application code", async () => {
    const { provider, generateContent } = mockProvider();
    generateContent.mockRejectedValueOnce({ status: 429, message: "private detail" });
    await expect(provider.generateFeedback(feedbackRequest(), environment)).rejects.toMatchObject({ code: "QUOTA_EXHAUSTED" });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});
