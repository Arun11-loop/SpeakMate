import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanupBrowserSpeech,
  createBrowserRecognition,
  recognitionErrorMessage,
  requestAndReleaseMicrophone,
} from "./browser-speech";
import type { BrowserSpeechRecognition } from "./speech-types";

afterEach(() => vi.unstubAllGlobals());

describe("browser speech error messages", () => {
  it.each([
    ["not-allowed", /permission was denied/i],
    ["audio-capture", /could not access a microphone/i],
    ["network", /external service/i],
    ["no-speech", /no speech was recognized/i],
    ["language-not-supported", /does not support en-IN/i],
    ["aborted", /recognition stopped/i],
  ])("provides a recovery message for %s", (error, expectedMessage) => {
    expect(recognitionErrorMessage({ error })).toMatch(expectedMessage);
  });

  it("uses the browser message or a clear fallback for unknown errors", () => {
    expect(recognitionErrorMessage({ error: "unexpected", message: "Speech service failed." })).toBe("Speech service failed.");
    expect(recognitionErrorMessage({ error: "unexpected" })).toMatch(/ended unexpectedly/i);
  });

  it("configures continuous interim recognition for en-IN", () => {
    class MockRecognition {
      continuous = false;
      interimResults = false;
      lang = "";
      maxAlternatives = 0;
      onstart = null;
      onresult = null;
      onerror = null;
      onend = null;
      start() {}
      stop() {}
      abort() {}
    }
    vi.stubGlobal("window", { SpeechRecognition: MockRecognition });

    expect(createBrowserRecognition("en-IN")).toMatchObject({
      continuous: true,
      interimResults: true,
      lang: "en-IN",
      maxAlternatives: 1,
    });
  });

  it("releases mock microphone tracks after the explicit permission request resolves", async () => {
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    await requestAndReleaseMicrophone();

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(stop).toHaveBeenCalledOnce();
  });

  it("cleans up recognition and synthesized speech on session teardown", () => {
    const abort = vi.fn();
    const cancel = vi.fn();
    vi.stubGlobal("window", { speechSynthesis: { cancel } });

    cleanupBrowserSpeech({ abort } as unknown as BrowserSpeechRecognition);

    expect(abort).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
  });
});
