import { configurationToSearchParams, validatePracticeConfiguration, type PracticeConfiguration } from "../practice/scenarios";
import { reflectionOptions, type PracticeReflection, type Reflection } from "../coaching/adaptive-coaching";
import type { GrowthSample } from "../growth/growth-loop";
import type { SessionSpeechAnalytics } from "../practice/session-analytics";

export const PROFILE_KEY = "speakmate.progress.v1";
export const MAX_HISTORY = 40;
const techniques = ["STAR", "Problem → Action → Result", "Simple analogies", "Respond → Bridge → Open Question", "PREP", "Custom technique"] as const;
type Technique = (typeof techniques)[number];
export type Metrics = { words: number | null; pace: number | null; fillerRate: number | null };
export type LoopSummary = PracticeReflection & { technique: Technique; start: Metrics | null; retry: Metrics | null };
export type ProgressEntry = { id: string; savedAt: number; configuration: PracticeConfiguration; mode: "browser" | "gemini-live"; completedResponses: number; metrics: Metrics; loop: LoopSummary | null };

export function techniqueLabel(name: string): Technique {
  if (/\bSTAR\b|situation.*task.*action.*result/i.test(name)) return "STAR";
  if (/problem.*action.*result/i.test(name)) return "Problem → Action → Result";
  if (/analog/i.test(name)) return "Simple analogies";
  if (/respond.*bridge.*open question/i.test(name)) return "Respond → Bridge → Open Question";
  if (/\bPREP\b|point.*reason.*example.*point/i.test(name)) return "PREP";
  return "Custom technique";
}

export function createProgressEntry(id: string, configuration: PracticeConfiguration, mode: ProgressEntry["mode"], analytics: SessionSpeechAnalytics): ProgressEntry {
  const words = analytics.completedSpeechWordCount;
  return { id, savedAt: 0, configuration, mode, completedResponses: analytics.completedResponseCount,
    metrics: { words, pace: analytics.estimatedSpeakingPaceWpm, fillerRate: words !== null && words >= 15 ? analytics.completedSpeechFillerOccurrencesPer100Words : null }, loop: null };
}

export function createLoopSummary(evidence: PracticeReflection, technique: string, baseline: GrowthSample, retry: GrowthSample): LoopSummary {
  const comparable = baseline.id !== retry.id && baseline.prompt === retry.prompt && baseline.source === "browser-speech" && retry.source === "browser-speech";
  const metrics = (sample: GrowthSample): Metrics => ({ words: sample.words, pace: sample.pace, fillerRate: sample.fillerRate });
  return { ...evidence, technique: techniqueLabel(technique), start: comparable ? metrics(baseline) : null, retry: comparable ? metrics(retry) : null };
}

const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
function metric(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null; }
function readMetrics(value: unknown): Metrics | null {
  const r = record(value);
  return r ? { words: metric(r.words), pace: metric(r.pace), fillerRate: metric(r.fillerRate) } : null;
}
function reflection(value: unknown): Reflection | null {
  return reflectionOptions.find((option) => option === value) ?? null;
}
function readLoop(value: unknown): LoopSummary | null {
  const r = record(value);
  if (!r || typeof r.spokenRetry !== "boolean" || typeof r.spokenTransfer !== "boolean" || !count(r.retryHints) || !count(r.transferHints)) return null;
  const technique = techniques.find((item) => item === r.technique) ?? "Custom technique";
  const start = readMetrics(r.start), retry = readMetrics(r.retry);
  return { spokenRetry: r.spokenRetry, spokenTransfer: r.spokenTransfer, retryHints: r.retryHints, transferHints: r.transferHints,
    retryReflection: reflection(r.retryReflection), transferReflection: reflection(r.transferReflection), technique,
    start: start && retry && r.spokenRetry ? start : null, retry: start && retry && r.spokenRetry ? retry : null };
}
function readEntry(value: unknown): ProgressEntry | null {
  const r = record(value), c = record(r?.configuration);
  if (!r || !c || typeof r.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(r.id) || !count(r.savedAt) || r.savedAt > 8.64e15 || !count(r.completedResponses) || r.completedResponses === 0 || (r.mode !== "browser" && r.mode !== "gemini-live")) return null;
  const configuration = validatePracticeConfiguration({ scenario: typeof c.scenarioId === "string" ? c.scenarioId : undefined,
    difficulty: typeof c.difficulty === "string" ? c.difficulty : undefined, language: typeof c.language === "string" ? c.language : undefined,
    audience: typeof c.technicalAudience === "string" ? c.technicalAudience : undefined });
  const metrics = readMetrics(r.metrics);
  if (!configuration || !metrics) return null;
  return { id: r.id, savedAt: r.savedAt, configuration, mode: r.mode, completedResponses: r.completedResponses, metrics, loop: readLoop(r.loop) };
}

export function parseProfile(raw: string | null): ProgressEntry[] {
  if (!raw || raw.length > 200_000) return [];
  try {
    const data = record(JSON.parse(raw));
    if (data?.version !== 1 || !Array.isArray(data.entries)) return [];
    const seen = new Set<string>();
    return data.entries.slice(0, MAX_HISTORY).flatMap((item) => {
      const entry = readEntry(item);
      if (!entry || seen.has(entry.id)) return [];
      seen.add(entry.id);
      return [entry];
    });
  } catch { return []; }
}

export function upsertProgress(entries: readonly ProgressEntry[], entry: ProgressEntry): ProgressEntry[] {
  const validated = readEntry(entry);
  if (!validated) throw new Error("Invalid progress summary");
  const previous = entries.find((item) => item.id === validated.id);
  return [{ ...validated, loop: validated.loop ?? previous?.loop ?? null }, ...entries.filter((item) => item.id !== validated.id)].slice(0, MAX_HISTORY);
}

export function profilePracticeHref(configuration: PracticeConfiguration): string {
  return `/practice?${configurationToSearchParams(configuration).toString()}`;
}
