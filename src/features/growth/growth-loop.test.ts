import { describe, expect, it } from "vitest";
import { practiceScenarios } from "../practice/scenarios";
import { createTranscriptEntry, correctTranscriptEntry } from "../practice/transcript";
import type { TranscriptEntry } from "../practice/transcript";
import { captureGrowthSample, compareGrowthSamples, createGrowthPlan } from "./growth-loop";
import type { GrowthSample } from "./growth-loop";

const scenario = practiceScenarios[1];
const prompt = scenario.initialPrompt;
const goal = { id: "goal-1", dimension: "specificity" as const, goal: "Give one example", successCriteria: "Explain one actual action." };
const technique = { name: "PREP", description: "Point, reason, example, point", whyItFits: "Structure the explanation." };
const baselineText = "Um I designed a simple tool to help students share their ideas clearly with a new audience";
const retryText = "I designed a simple tool to help students explain their technical ideas clearly with a new audience";
function entry(overrides: Partial<TranscriptEntry> = {}): TranscriptEntry {
  return { ...createTranscriptEntry({ id: "entry-1", promptIndex: 0, prompt, text: baselineText, mode: "voice", createdAt: 1, listeningDurationMs: 10_000 }), ...overrides };
}
function plan(transcripts: readonly TranscriptEntry[], practiceMode: "browser" | "gemini-live" = "browser") {
  return createGrowthPlan({ scenario, practiceMode, transcripts, goal, technique, guidanceSource: "AI-assessed" });
}
function twoSamples(): [GrowthSample, GrowthSample] {
  return [captureGrowthSample(entry(), prompt)!, captureGrowthSample(entry({ id: "entry-2", text: retryText, originalText: retryText, listeningDurationMs: 12_000 }), prompt)!];
}

describe("Growth Loop evidence and comparisons", () => {
  it("reuses the completed first scripted browser response and snapshots coaching", () => {
    const result = plan([entry()]);
    expect(result.baseline?.id).toBe("entry-1");
    expect(result.goal).toEqual(goal);
    expect(result.goal).not.toBe(goal);
    expect(result.technique).not.toBe(technique);
    expect(result.guidanceSource).toBe("AI-assessed");
  });
  it("requires a separate calibration for a Live review", () => {
    expect(plan([entry({ recognitionSource: "gemini", durationUnavailable: true })], "gemini-live").baseline).toBeNull();
    expect(plan([entry()], "gemini-live").baseline).toBeNull();
  });
  it("does not reuse a later prompt or one with mismatched question text", () => {
    expect(plan([entry({ promptIndex: 1 })]).baseline).toBeNull();
    expect(plan([entry({ prompt: "Different question" })]).baseline).toBeNull();
  });
  it("excludes incomplete and empty original speech", () => {
    expect(captureGrowthSample(entry({ completion: "incomplete" }), prompt)).toBeNull();
    expect(captureGrowthSample(entry({ originalText: " " }), prompt)).toBeNull();
    expect(captureGrowthSample(entry({ originalText: "..." }), prompt)).toBeNull();
  });
  it("rejects provider-transcribed speech from a browser comparison", () => {
    expect(captureGrowthSample(entry({ recognitionSource: "gemini" }), prompt)).toBeNull();
    expect(captureGrowthSample(entry({ durationUnavailable: true }), prompt)).toBeNull();
  });
  it("compares original recognized counts, not edited text", () => {
    const original = captureGrowthSample(entry(), prompt)!;
    const corrected = captureGrowthSample(correctTranscriptEntry([entry()], "entry-1", "Totally revised text")[0], prompt)!;
    expect(corrected.words).toBe(original.words);
    expect(corrected.fillerRate).toBe(original.fillerRate);
    expect(corrected.pace).toBe(original.pace);
    expect(corrected.text).toBe("Totally revised text");
    expect(corrected.originalText).toBe(baselineText);
  });
  it("returns signed descriptive changes for distinct responses to the same question", () => {
    const [baseline, retry] = twoSamples();
    const result = compareGrowthSamples(baseline, retry);
    expect(result.comparable).toBe(true);
    expect(result.rows).toHaveLength(3);
    expect(result.rows[1].delta).toBeCloseTo(-100 / baseline.words!);
    expect(result.rows[2].delta).toBe(retry.pace! - baseline.pace!);
  });
  it("does not create a filler rate for short samples or missing pace", () => {
    const sample = captureGrowthSample(entry({ originalText: "Um hello", text: "Um hello", listeningDurationMs: 500 }), prompt)!;
    expect(sample.words).toBe(2);
    expect(sample.fillerRate).toBeNull();
    expect(sample.pace).toBeNull();
    const comparison = compareGrowthSamples(sample, twoSamples()[1]);
    expect(comparison.rows[1].delta).toBeNull();
    expect(comparison.rows[2].delta).toBeNull();
  });
  it("allows typed response review without speech metrics or mixed-source deltas", () => {
    const typed = captureGrowthSample(entry({ id: "typed-1", source: "typed", originalText: undefined }), prompt)!;
    expect(typed).toMatchObject({ source: "typed", words: null, fillerRate: null, pace: null });
    expect(compareGrowthSamples(typed, twoSamples()[1])).toMatchObject({ comparable: false, rows: [] });
    expect(compareGrowthSamples(typed, { ...typed, id: "typed-2" }).comparable).toBe(false);
  });
  it("prefers genuine speech when an eligible typed and spoken response coexist", () => {
    expect(plan([entry({ id: "typed-1", source: "typed", originalText: undefined }), entry()]).baseline?.source).toBe("browser-speech");
  });
  it("does not allow the same response to be compared to itself", () => {
    const [baseline] = twoSamples();
    expect(compareGrowthSamples(baseline, baseline)).toMatchObject({ comparable: false, rows: [] });
  });
  it("rejects comparisons across different questions", () => {
    const [baseline, retry] = twoSamples();
    expect(compareGrowthSamples(baseline, { ...retry, prompt: "Different question" })).toMatchObject({ comparable: false, rows: [] });
  });
  it("chooses a fresh transfer question for each scenario", () => {
    const transferPrompts = practiceScenarios.map((item) => {
      const result = createGrowthPlan({ scenario: item, transcripts: [], practiceMode: "browser", goal, technique, guidanceSource: "rule-based" });
      expect([item.initialPrompt, ...item.followUpPrompts]).not.toContain(result.transferPrompt);
      return result.transferPrompt;
    });
    expect(new Set(transferPrompts).size).toBe(practiceScenarios.length);
  });
});
