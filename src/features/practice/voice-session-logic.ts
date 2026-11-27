export type ListeningClock = {
  totalMs: number;
  responseMs: number;
  startedAt?: number;
};

export function createListeningClock(): ListeningClock {
  return { totalMs: 0, responseMs: 0 };
}

export function startListeningSegment(clock: ListeningClock, now: number): ListeningClock {
  return clock.startedAt === undefined ? { ...clock, startedAt: now } : clock;
}

export function closeListeningSegment(
  clock: ListeningClock,
  now: number,
): ListeningClock {
  if (clock.startedAt === undefined) return clock;
  const elapsedMs = Math.max(0, now - clock.startedAt);
  return {
    totalMs: clock.totalMs + elapsedMs,
    responseMs: clock.responseMs + elapsedMs,
  };
}

export function takeResponseListeningDuration(clock: ListeningClock): {
  durationMs: number;
  clock: ListeningClock;
} {
  return {
    durationMs: clock.responseMs,
    clock: { ...clock, responseMs: 0 },
  };
}

export function currentListeningTotal(clock: ListeningClock, now: number): number {
  return clock.totalMs + (clock.startedAt === undefined ? 0 : Math.max(0, now - clock.startedAt));
}

export type RecognitionEndIntent = "pause" | "repeat" | "done" | "finish" | null;
export type RecognitionEndAction = "pause" | "repeat" | "complete-response" | "finish" | "recover" | "unexpected";

/**
 * A Web Speech `onend` is not proof that a learner finished speaking. Only an
 * explicit Done Speaking action may complete a response.
 */
export function classifyRecognitionEnd(input: {
  intent: RecognitionEndIntent;
  hasFinalTranscript: boolean;
  hasError: boolean;
}): RecognitionEndAction {
  if (input.intent === "finish") return "finish";
  if (input.intent === "done") return input.hasFinalTranscript ? "complete-response" : "recover";
  if (input.hasError) return "recover";
  if (input.intent === "pause") return "pause";
  if (input.intent === "repeat") return "repeat";
  return "unexpected";
}

export function isCurrentRecognitionEvent(eventToken: number, currentToken: number): boolean {
  return eventToken === currentToken;
}

export function isFirstRecognitionEnd(
  eventToken: number,
  currentToken: number,
  lastEndedToken: number | undefined,
): boolean {
  return isCurrentRecognitionEvent(eventToken, currentToken) && eventToken !== lastEndedToken;
}
