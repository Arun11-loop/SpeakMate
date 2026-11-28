import { describe, expect, it } from "vitest";
import {
  advanceLiveTurn,
  createLiveTurnAccumulator,
  isDuplicateFinalTranscript,
  mergeTranscriptText,
  parseLiveServerMessage,
} from "./live-protocol";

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

  it("treats unfinished inputTranscription chunks as interim instead of final segments", () => {
    const parsed = parseLiveServerMessage({
      serverContent: {
        inputTranscription: { text: "I worked on", finished: false },
      },
    });

    expect(parsed.inputInterim).toBe("I worked on");
    expect(parsed.inputFinal).toBeUndefined();
    expect(parsed.inputFinished).toBe(false);
  });

  it("aggregates multiple finalized transcription segments in one learner turn into a single conversational response", () => {
    let seq = 0;
    const nextId = () => `turn-${++seq}`;
    let turn = createLiveTurnAccumulator();
    const committed: Array<{ id: string; text: string; completion: string }> = [];
    const amended: Array<{ id: string; appendText: string }> = [];

    const messages = [
      // Turn 1: 4 transcription segments across pauses before the coach replies
      { serverContent: { inputTranscription: { text: "In my final year project", finished: false } } },
      { serverContent: { inputTranscription: { text: "we built a campus portal", finished: true } } },
      { serverContent: { inputTranscription: { text: "using Next.js and TypeScript", finished: true } } },
      { serverContent: { inputTranscription: { text: "and I owned the API layer.", finished: true } } },
      { serverContent: { outputTranscription: { text: "What trade-offs did you make?" }, modelTurn: { parts: [{ inlineData: { data: "AQI=", mimeType: "audio/pcm;rate=24000" } }] } } },
      // Late segment arriving during coach output for the same learner turn
      { serverContent: { inputTranscription: { text: "Specifically authentication.", finished: true } } },
      { serverContent: { turnComplete: true } },
      // Turn 2: 2 segments
      { serverContent: { inputTranscription: { text: "We kept tokens short-lived", finished: true } } },
      { serverContent: { inputTranscription: { text: "to protect user credentials.", finished: true } } },
      { serverContent: { outputTranscription: { text: "Good practice." }, turnComplete: true } },
    ];

    for (const raw of messages) {
      const reduction = advanceLiveTurn(turn, parseLiveServerMessage(raw), nextId);
      turn = reduction.state;
      committed.push(...reduction.learnerEntriesToCommit);
      if (reduction.learnerEntryToAmend) amended.push(reduction.learnerEntryToAmend);
    }

    expect(committed).toHaveLength(2);
    expect(committed[0]).toMatchObject({
      text: "In my final year project we built a campus portal using Next.js and TypeScript and I owned the API layer.",
      completion: "completed",
    });
    expect(amended).toEqual([{ id: committed[0].id, appendText: "Specifically authentication." }]);
    expect(committed[1]).toMatchObject({
      text: "We kept tokens short-lived to protect user credentials.",
      completion: "completed",
    });
  });

  it("commits pending turns separately when the learner interrupts the coach", () => {
    let seq = 0;
    const nextId = () => `turn-${++seq}`;
    let turn = createLiveTurnAccumulator();
    const committed: Array<{ id: string; text: string; completion: string }> = [];
    const coachMessages: string[] = [];

    const step = (raw: Parameters<typeof parseLiveServerMessage>[0]) => {
      const reduction = advanceLiveTurn(turn, parseLiveServerMessage(raw), nextId);
      turn = reduction.state;
      committed.push(...reduction.learnerEntriesToCommit);
      coachMessages.push(...reduction.coachMessagesToCommit);
    };

    step({ serverContent: { outputTranscription: { text: "Tell me about your project." }, turnComplete: true } });
    step({ serverContent: { inputTranscription: { text: "I built a queue", finished: true } } });
    step({ serverContent: { outputTranscription: { text: "Go on" } } });
    step({ serverContent: { interrupted: true, inputTranscription: { text: "Actually it was a scheduler.", finished: true } } });
    step({ serverContent: { outputTranscription: { text: "Got it." }, turnComplete: true } });

    expect(committed.map((entry) => entry.text)).toEqual([
      "I built a queue",
      "Actually it was a scheduler.",
    ]);
    expect(coachMessages).toEqual([
      "Tell me about your project.",
      "Go on",
      "Got it.",
    ]);
  });
});
