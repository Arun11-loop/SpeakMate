import type { PracticeConfiguration } from "../scenarios";

export type LiveConnectionState =
  | "idle"
  | "requesting-permission"
  | "connecting"
  | "listening"
  | "speaking"
  | "finishing"
  | "completed"
  | "error"
  | "cancelled";

export type LiveConnectionEvent =
  | "start"
  | "permission-granted"
  | "connected"
  | "coach-audio"
  | "learner-audio"
  | "finish"
  | "complete"
  | "failure"
  | "cancel";

const transitions: Record<LiveConnectionState, Partial<Record<LiveConnectionEvent, LiveConnectionState>>> = {
  idle: { start: "requesting-permission" },
  "requesting-permission": { "permission-granted": "connecting", failure: "error", cancel: "cancelled" },
  connecting: { connected: "speaking", failure: "error", cancel: "cancelled", finish: "finishing" },
  listening: { "coach-audio": "speaking", finish: "finishing", failure: "error", cancel: "cancelled" },
  speaking: { "learner-audio": "listening", "coach-audio": "speaking", finish: "finishing", failure: "error", cancel: "cancelled" },
  finishing: { complete: "completed", failure: "error", cancel: "cancelled" },
  completed: { start: "requesting-permission" },
  error: { start: "requesting-permission", cancel: "cancelled" },
  cancelled: { start: "requesting-permission" },
};

export function transitionLiveConnection(state: LiveConnectionState, event: LiveConnectionEvent): LiveConnectionState {
  return transitions[state][event] ?? state;
}

/** Owns asynchronous browser resources and disposes each one once, in reverse order. */
export class CleanupScope {
  private cleanups: Array<() => void> = [];
  private disposed = false;

  defer(cleanup: () => void): void {
    if (this.disposed) {
      cleanup();
      return;
    }
    this.cleanups.push(cleanup);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanups.reverse()) {
      try { cleanup(); } catch { /* Continue releasing the remaining resources. */ }
    }
    this.cleanups = [];
  }
}

export const DEFAULT_LIVE_SESSION_LIMIT_MS = 8 * 60 * 1_000;

export function configurationIsolationKey(configuration: PracticeConfiguration): string {
  return [
    configuration.scenarioId,
    configuration.difficulty,
    configuration.language,
    configuration.technicalAudience ?? "",
  ].join("|");
}

export type FreshLiveSessionSnapshot = {
  state: LiveConnectionState;
  errorMessage: null;
  notice: null;
  messages: never[];
  transcripts: never[];
  learnerDraft: string;
  elapsedMs: number;
  sessionLimitMs: number;
  manualEndRequested: boolean;
  consentGiven: boolean;
  issuerSecret: string;
};

export function createFreshLiveSessionSnapshot(): FreshLiveSessionSnapshot {
  return {
    state: "idle",
    errorMessage: null,
    notice: null,
    messages: [],
    transcripts: [],
    learnerDraft: "",
    elapsedMs: 0,
    sessionLimitMs: DEFAULT_LIVE_SESSION_LIMIT_MS,
    manualEndRequested: false,
    consentGiven: false,
    issuerSecret: "",
  };
}

export function sanitizedLiveError(error: unknown): string {
  const record = typeof error === "object" && error !== null ? error as Record<string, unknown> : {};
  const status = typeof record.status === "number" ? record.status : undefined;
  const name = typeof record.name === "string" ? record.name.toLowerCase() : "";
  if (status === 401 || status === 403) return "Gemini could not authorize this Live session. Check local setup and model access.";
  if (status === 429) return "Gemini is not accepting another Live session right now. Try later or use Browser Practice.";
  if (status === 404) return "The configured Live model is unavailable to this account. Use Browser Practice for now.";
  if (status === 400) return "Gemini rejected the Live session configuration. Check model compatibility or use Browser Practice.";
  if (status === 408 || status === 504) return "The Gemini Live connection timed out. Try again or use Browser Practice.";
  if (/notallowed|permission/.test(name)) return "Microphone access was not granted. You can use Browser Practice instead.";
  if (/notfounderror/.test(name)) return "This browser does not provide the audio features needed for Live practice.";
  if (/timeout|abort/.test(name)) return "The Live session timed out before it was ready. Try again or use Browser Practice.";
  return "The Gemini Live session could not continue. Your audio was not saved; you can use Browser Practice instead.";
}
