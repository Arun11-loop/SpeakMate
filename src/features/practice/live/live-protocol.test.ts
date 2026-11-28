import { describe, expect, it } from "vitest";
import { isDuplicateFinalTranscript, mergeTranscriptText, parseLiveServerMessage } from "./live-protocol";

describe("Gemini Live protocol helpers", () => {
  it("merges repeated snapshots and overlapping fragments without duplicating words", () => {
    expect(mergeTranscriptText("I built a prototype", "I built a prototype")).toBe("I built a prototype");
    expect(mergeTranscriptText("I built a", "a prototype for class")).toBe("I built a prototype for class");
    expect(mergeTranscriptText("I built a", "I built a prototype")).toBe("I built a prototype");
  });

  it("rejects a repeated final learner event until a new input turn begins", () => {
    expect(isDuplicateFinalTranscript("", "I chose the design", "I chose the design")).toBe(true);
    expect(isDuplicateFinalTranscript("I chose", "I chose the design", "I chose the design")).toBe(false);
    expect(isDuplicateFinalTranscript("", "I chose another design", "I chose the design")).toBe(false);
  });

  it("keeps learner and coach transcripts separate while returning every audio part", () => {
    const parsed = parseLiveServerMessage({
      setupComplete: {},
      serverContent: {
        interimInputTranscription: { text: "I chose the", finished: false },
        inputTranscription: { text: "I chose the design", finished: true },
        outputTranscription: { text: "That is a clear choice.", finished: true },
        modelTurn: { parts: [
          { inlineData: { data: "AQI=", mimeType: "audio/pcm;rate=24000" } },
          { inlineData: { data: "AwQ=", mimeType: "audio/pcm;rate=24000" } },
        ] },
        generationComplete: true,
        turnComplete: true,
      },
    });

    expect(parsed).toMatchObject({
      setupComplete: true,
      inputInterim: "I chose the",
      inputFinal: "I chose the design",
      coachText: "That is a clear choice.",
      generationComplete: true,
      turnComplete: true,
    });
    expect(parsed.audioParts).toEqual([
      { data: "AQI=", mimeType: "audio/pcm;rate=24000" },
      { data: "AwQ=", mimeType: "audio/pcm;rate=24000" },
    ]);
  });

  it("surfaces interruption and server go-away signals", () => {
    expect(parseLiveServerMessage({ goAway: {} }).goAway).toBe(true);
    expect(parseLiveServerMessage({ serverContent: { interrupted: true, waitingForInput: true } })).toMatchObject({
      interrupted: true,
      waitingForInput: true,
    });
  });
});
