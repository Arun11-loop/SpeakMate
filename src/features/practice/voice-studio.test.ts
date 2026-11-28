import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ useVoicePractice: vi.fn() }));

vi.mock("./use-voice-practice", () => ({ useVoicePractice: mocks.useVoicePractice }));
vi.mock("../../components/voice-orb", () => ({ VoiceOrb: () => null }));

import { practiceScenarios } from "./scenarios";
import { createPracticeSessionResult } from "./session-analytics";
import { VoiceStudio } from "./voice-studio";
import { createSpeechTranscriptSnapshot } from "./transcript";

const scenario = practiceScenarios[0];
const transcript = createSpeechTranscriptSnapshot({
  id: "spoken-1",
  promptIndex: 0,
  prompt: scenario.initialPrompt,
  text: "I explained my approach to the project team",
  createdAt: 1,
  listeningDurationMs: 3_000,
});
const result = createPracticeSessionResult({
  id: "finished-session-1",
  scenarioId: scenario.id,
  attempt: { kind: "baseline", number: 1, baselineSessionId: "finished-session-1" },
  startedAt: 1,
  completedAt: 10_001,
  actualSessionDurationMs: 10_000,
  aggregateListeningDurationMs: 3_000,
  transcripts: [transcript],
});

describe("VoiceStudio completion integration", () => {
  beforeEach(() => {
    mocks.useVoicePractice.mockReturnValue({
      capabilities: { recognition: true, synthesis: true, microphonePermission: true },
      capabilitiesChecked: true,
      sessionState: "closing",
      mode: "voice",
      promptIndex: 0,
      promptCount: 3,
      activePrompt: scenario.initialPrompt,
      transcripts: [transcript],
      sessionResult: result,
      sessionResults: [result],
      finalTranscript: "",
      interimTranscript: "",
      draft: "",
      setDraft: vi.fn(),
      errorMessage: undefined,
      notice: undefined,
      sessionElapsedMs: 10_000,
      listeningDurationMs: 3_000,
      canCompleteVoiceResponse: false,
      startVoicePractice: vi.fn(),
      startTypedPractice: vi.fn(),
      pauseSession: vi.fn(),
      resumeSession: vi.fn(),
      repeatCurrentPrompt: vi.fn(),
      doneSpeaking: vi.fn(),
      finishPractice: vi.fn(),
      startAnotherSession: vi.fn(),
      submitTypedResponse: vi.fn(),
      editTranscript: vi.fn(),
    });
  });

  it("mounts the result, completion heading and analysis action while closing speech is pending", () => {
    const markup = renderToStaticMarkup(createElement(VoiceStudio, {
      scenario,
      configuration: { scenarioId: scenario.id, difficulty: "guided", language: "english" },
    }));

    expect(markup).toContain("Practice Complete");
    expect(markup).toContain("aria-pressed=\"true\"");
    expect(markup).toContain("Credential-free speech and typed fallback");
    expect(markup).toContain("Gemini Live AI Coach");
    expect(markup).toContain("View My Analysis");
    expect(markup).toContain("Recognized words");
    expect(markup).toContain("I explained my approach to the project team");
    expect(markup).not.toContain("Your prompt");
  });
});
