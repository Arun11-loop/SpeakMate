import { describe, expect, it } from "vitest";
import { createLoopSummary, MAX_HISTORY, parseProfile, profilePracticeHref, techniqueLabel, upsertProgress, type ProgressEntry } from "./profile-model";
import type { GrowthSample } from "../growth/growth-loop";
const entry: ProgressEntry = { id: "test-1", savedAt: 10, configuration: { scenarioId: "technical-project", difficulty: "guided", language: "english", technicalAudience: "recruiter" }, mode: "browser", completedResponses: 2, metrics: { words: 30, pace: 120, fillerRate: 3.3 }, loop: null };
const sample: GrowthSample = { id: "first", prompt: "private prompt", text: "private learner text", originalText: "private recognition", source: "browser-speech", words: 25, pace: 110, fillerRate: 4 };
const evidence = { spokenRetry: true, spokenTransfer: true, retryHints: 0, transferHints: 0, retryReflection: "Applied the technique", transferReflection: "Applied the technique" } as const;
const loop = createLoopSummary(evidence, "STAR", sample, { ...sample, id: "second", words: 30 });
const encode = (entries: unknown[]) => JSON.stringify({ version: 1, entries });
describe("local summary profile", () => {
  it("round-trips a validated summary", () => expect(parseProfile(encode([entry]))).toEqual([entry]));
  it("never stores the raw text, prompt or unknown properties", () => {
    const result = upsertProgress([], { ...entry, loop, transcript: "private transcript" } as ProgressEntry);
    expect(JSON.stringify(result)).not.toContain("private");
    expect(result[0].loop?.retry?.words).toBe(30);
    expect(techniqueLabel("arbitrary private words")).toBe("Custom technique");
  });
  it("preserves the loop when saving the same session again and avoids double counting", () => {
    expect(upsertProgress([{ ...entry, loop }], entry)).toEqual([{ ...entry, loop }]);
    expect(upsertProgress([entry], { ...entry, loop })).toEqual([{ ...entry, loop }]);
  });
  it("caps history and rejects duplicate persisted IDs", () => {
    const rows = Array.from({ length: MAX_HISTORY }, (_, index) => ({ ...entry, id: `id-${index}` }));
    expect(upsertProgress(rows, entry)).toHaveLength(MAX_HISTORY);
    expect(parseProfile(encode([entry, entry]))).toEqual([entry]);
  });
  it("rejects invalid versions, malformed data, empty sessions and bad configuration", () => {
    expect(parseProfile("{" )).toEqual([]);
    expect(parseProfile(JSON.stringify({ version: 2, entries: [entry] }))).toEqual([]);
    expect(parseProfile(encode([{ ...entry, completedResponses: 0 }, { ...entry, configuration: { ...entry.configuration, difficulty: "invalid" } }]))).toEqual([]);
  });
  it("drops invalid metrics and unknown reflections", () => {
    const [result] = parseProfile(encode([{ ...entry, metrics: { words: -5, pace: "100", fillerRate: null }, loop: { ...loop, retryReflection: "private text" } }]));
    expect(result.metrics).toEqual({ words: null, pace: null, fillerRate: null });
    expect(result.loop?.retryReflection).toBeNull();
  });
  it("does not store speech comparisons for typed, mismatched or identical attempts", () => {
    expect(createLoopSummary(evidence, "STAR", sample, { ...sample, id: "second", source: "typed" }).start).toBeNull();
    expect(createLoopSummary(evidence, "STAR", sample, { ...sample, id: "second", prompt: "different" }).retry).toBeNull();
    expect(createLoopSummary(evidence, "STAR", sample, sample).retry).toBeNull();
  });
  it("links back to valid settings with audience preserved", () => expect(profilePracticeHref(entry.configuration)).toBe("/practice?scenario=technical-project&difficulty=guided&language=english&audience=recruiter"));
});
