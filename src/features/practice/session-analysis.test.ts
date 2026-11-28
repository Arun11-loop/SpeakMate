import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { practiceScenarios } from "./scenarios";
import { createPracticeSessionResult } from "./session-analytics";
import { CompletedSessionAnalysis } from "./session-analysis";
import { correctTranscriptEntry, createSpeechTranscriptSnapshot } from "./transcript";

function speechTranscript(completion: "completed" | "incomplete" = "completed") {
  return createSpeechTranscriptSnapshot({
    id: "response-1",
    promptIndex: 0,
    prompt: "Describe a moment you solved a problem.",
    text: "I made a useful plan for the team",
    createdAt: 1,
    listeningDurationMs: 3_000,
    completion,
  });
}

function makeResult(transcripts: ReturnType<typeof speechTranscript>[]) {
  return createPracticeSessionResult({
    id: "session-1",
    scenarioId: practiceScenarios[0].id,
    attempt: { kind: "baseline", number: 1, baselineSessionId: "session-1" },
    startedAt: 1,
    completedAt: 10_001,
    actualSessionDurationMs: 10_000,
    aggregateListeningDurationMs: transcripts.reduce((total, transcript) => total + transcript.listeningDurationMs, 0),
    transcripts,
  });
}

function renderReview({
  sessionState,
  result,
}: {
  sessionState: "closing" | "completed" | "listening";
  result: ReturnType<typeof makeResult> | null;
}) {
  const transcripts = result?.transcripts ?? [];
  return renderToStaticMarkup(createElement(CompletedSessionAnalysis, {
    sessionState,
    scenario: practiceScenarios[0],
    result,
    transcripts,
    priorAttemptCount: 0,
    onEditTranscript: () => {},
    onStartAnotherSession: () => {},
  }));
}

describe("completed session analysis rendering", () => {
  it("renders the complete analysis as soon as the session enters closing, before synthesis ends", () => {
    const result = makeResult([speechTranscript()]);
    const markup = renderReview({ sessionState: "closing", result });

    expect(markup).toContain("Practice Complete");
    expect(markup).toContain("View My Analysis");
    expect(markup).toContain("Recognized words");
    expect(markup).toContain("Estimated speaking pace");
    expect(markup).toContain("I made a useful plan for the team");
    expect(markup).toContain("160 WPM");
    expect(markup).toContain("Wait until the current session or feedback request has finished.");
  });

  it("shows valid measurements when only one response was completed", () => {
    const result = makeResult([speechTranscript()]);
    const markup = renderReview({ sessionState: "completed", result });

    expect(markup).toContain("1 completed response");
    expect(markup).toContain("8</strong>");
    expect(markup).not.toContain("Speech analysis unavailable");
    expect(markup).toContain("Start Growth Loop");
  });

  it("renders an informative unavailable-data state when no speech was captured", () => {
    const result = makeResult([]);
    const markup = renderReview({ sessionState: "completed", result });

    expect(markup).toContain("Practice Complete");
    expect(markup).toContain("Speech analysis unavailable");
    expect(markup).toContain("No finalized browser-recognized speech");
    expect(markup).not.toContain("Start Growth Loop");
    expect(markup).toContain("Unavailable");
  });

  it("keeps the original and corrected transcript visible in the completed review", () => {
    const corrected = correctTranscriptEntry([speechTranscript()], "response-1", "I explained a practical plan for everyone");
    const markup = renderReview({ sessionState: "closing", result: makeResult(corrected) });

    expect(markup).toContain("Original recognition");
    expect(markup).toContain("I made a useful plan for the team");
    expect(markup).toContain("I explained a practical plan for everyone");
    expect(markup).toContain("Corrections are not used for the measurements above.");
  });

  it("keeps an early-finished response visible and labels it incomplete", () => {
    const incomplete = speechTranscript("incomplete");
    const markup = renderReview({ sessionState: "closing", result: makeResult([incomplete]) });

    expect(markup).toContain("1 incomplete");
    expect(markup).toContain("Incomplete response");
    expect(markup).toContain("I made a useful plan for the team");
  });

  it("does not expose the post-session review while practice is still listening", () => {
    expect(renderReview({ sessionState: "listening", result: null })).toBe("");
  });
});
