import { analyzePracticeSession } from "../practice/session-analytics";
import type { PracticeScenario } from "../practice/scenarios";
import type { TranscriptEntry } from "../practice/transcript";
import type { FeedbackImprovementGoal, FeedbackTechnique } from "@/lib/ai/feedback-contract";

export type GrowthSample = {
  id: string;
  prompt: string;
  source: "browser-speech" | "typed";
  text: string;
  originalText: string | null;
  words: number | null;
  fillerRate: number | null;
  pace: number | null;
};

export type GrowthPlan = {
  prompt: string;
  transferPrompt: string;
  baseline: GrowthSample | null;
  goal: FeedbackImprovementGoal;
  technique: FeedbackTechnique;
  guidanceSource: "AI-assessed" | "rule-based";
};

const TRANSFER_PROMPTS: Record<PracticeScenario["id"], string> = {
  "campus-interview": "Imagine a new teammate asks how you handled a setback outside your usual project. Describe your contribution and what you learned.",
  "technical-project": "Explain a different technical decision to a friend with no engineering background. Why did it matter, and how would you show that it helped?",
  "everyday-conversation": "You meet a student from another department at a college event. Open a conversation about a shared interest and invite them to respond.",
  "classroom-discussion": "Your class is discussing whether every team project should include a peer review. Share your own position and invite a different perspective.",
};

/** Use only completed responses to the exact fixed prompt; corrections never change speech metrics. */
export function captureGrowthSample(entry: TranscriptEntry, prompt: string): GrowthSample | null {
  if (entry.completion !== "completed" || entry.prompt !== prompt) return null;
  if (entry.source === "typed") {
    if (!entry.text.trim()) return null;
    return { id: entry.id, prompt, source: "typed", text: entry.text, originalText: null,
      words: null, fillerRate: null, pace: null };
  }
  if (entry.recognitionSource === "gemini" || entry.durationUnavailable || !entry.originalText?.trim()) return null;
  const analysis = analyzePracticeSession({ transcripts: [entry] }).responses[0];
  if (!analysis || !analysis.recognizedWordCount) return null;
  return { id: entry.id, prompt, source: "browser-speech", text: entry.text,
    originalText: entry.originalText, words: analysis.recognizedWordCount,
    fillerRate: analysis.recognizedWordCount >= 15 ? analysis.fillerOccurrencesPer100Words : null,
    pace: analysis.estimatedSpeakingPaceWpm };
}

export function createGrowthPlan(input: {
  scenario: PracticeScenario;
  practiceMode: "browser" | "gemini-live";
  transcripts: readonly TranscriptEntry[];
  goal: FeedbackImprovementGoal;
  technique: FeedbackTechnique;
  guidanceSource: GrowthPlan["guidanceSource"];
}): GrowthPlan {
  const prompt = input.scenario.initialPrompt;
  // Gemini Live dialogue is not the same fixed prompt or recognition engine.
  // Never silently label its original response a comparable baseline.
  const candidates = input.practiceMode === "browser"
    ? input.transcripts.filter((entry) => entry.promptIndex === 0).map((entry) => captureGrowthSample(entry, prompt))
    : [];
  const baseline = candidates.find((sample) => sample?.source === "browser-speech")
    ?? candidates.find((sample) => sample !== null) ?? null;
  return { prompt, baseline, transferPrompt: TRANSFER_PROMPTS[input.scenario.id],
    goal: { ...input.goal }, technique: { ...input.technique }, guidanceSource: input.guidanceSource };
}

export type GrowthComparisonRow = {
  label: string;
  unit: string;
  baseline: number | null;
  retry: number | null;
  delta: number | null;
};

export function compareGrowthSamples(baseline: GrowthSample, retry: GrowthSample): {
  comparable: boolean;
  reason: string;
  rows: GrowthComparisonRow[];
} {
  if (baseline.id === retry.id || baseline.prompt !== retry.prompt) {
    return { comparable: false, reason: "Comparison requires two distinct responses to the same question.", rows: [] };
  }
  if (baseline.source !== "browser-speech" || retry.source !== "browser-speech") {
    return { comparable: false, reason: "Speech changes are unavailable: both attempts must contain completed browser-recognized speech. You can still reflect on the response texts.", rows: [] };
  }
  function row(label: string, unit: string, left: number | null, right: number | null): GrowthComparisonRow {
    return { label, unit, baseline: left, retry: right,
      delta: left === null || right === null ? null : right - left };
  }
  return { comparable: true,
    reason: "Same question and browser recognition. Counts are descriptive, not communication scores. Recognition can omit or mishear words; listening time can include silence.",
    rows: [row("Recognized words", "", baseline.words, retry.words),
      row("Definite fillers per 100 words", "", baseline.fillerRate, retry.fillerRate),
      row("Estimated speaking pace", " WPM", baseline.pace, retry.pace)] };
}
