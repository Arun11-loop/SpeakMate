export const voiceSessionStates = [
  "idle",
  "requesting-permission",
  "listening",
  "processing",
  "speaking",
  "closing",
  "paused",
  "completed",
  "error",
  "typing",
] as const;

export type VoiceSessionState = (typeof voiceSessionStates)[number];
export type SessionMode = "voice" | "typed";

export type SessionEvent =
  | { type: "START_VOICE" }
  | { type: "PERMISSION_GRANTED"; promptAvailable: boolean }
  | { type: "RECOGNITION_STARTED" }
  | { type: "RECOGNITION_STOPPED" }
  | { type: "PROMPT_FINISHED"; mode: SessionMode }
  | { type: "START_TYPED"; promptAvailable: boolean }
  | { type: "DONE_SPEAKING" }
  | { type: "SUBMIT_TYPED" }
  | { type: "NEXT_PROMPT"; mode: SessionMode; hasNext: boolean; promptAvailable: boolean }
  | { type: "REPEAT_PROMPT"; mode: SessionMode; promptAvailable: boolean }
  | { type: "PAUSE" }
  | { type: "RESUME"; mode: SessionMode; promptAvailable: boolean }
  | { type: "FAIL" }
  | { type: "START_CLOSING"; synthesisAvailable: boolean }
  | { type: "CLOSING_FINISHED" }
  | { type: "FINISH" }
  | { type: "RESET" };

function promptState(mode: SessionMode, promptAvailable: boolean): VoiceSessionState {
  if (promptAvailable) return "speaking";
  return mode === "voice" ? "processing" : "typing";
}

export function transitionSessionState(
  current: VoiceSessionState,
  event: SessionEvent,
): VoiceSessionState {
  switch (event.type) {
    case "START_VOICE":
      return current === "idle" || current === "error" ? "requesting-permission" : current;
    case "PERMISSION_GRANTED":
      return current === "requesting-permission"
        ? (event.promptAvailable ? "speaking" : "processing")
        : current;
    case "RECOGNITION_STARTED":
      return current === "requesting-permission" || current === "processing" ? "listening" : current;
    case "RECOGNITION_STOPPED":
      return current === "listening" || current === "processing" ? "paused" : current;
    case "PROMPT_FINISHED":
      if (current !== "speaking") return current;
      return event.mode === "voice" ? "processing" : "typing";
    case "START_TYPED":
      return current === "idle" || current === "error"
        ? promptState("typed", event.promptAvailable)
        : current;
    case "DONE_SPEAKING":
      return current === "listening" || current === "paused" || current === "error" ? "processing" : current;
    case "SUBMIT_TYPED":
      return current === "typing" ? "processing" : current;
    case "NEXT_PROMPT":
      if (current !== "processing") return current;
      if (!event.hasNext) return event.promptAvailable ? "closing" : "completed";
      return promptState(event.mode, event.promptAvailable);
    case "REPEAT_PROMPT":
      if (current === "completed" || current === "error" || current === "idle") return current;
      return promptState(event.mode, event.promptAvailable);
    case "PAUSE":
      return isSessionActive(current) ? "paused" : current;
    case "RESUME":
      return current === "paused" ? promptState(event.mode, event.promptAvailable) : current;
    case "FAIL":
      return current === "completed" ? current : "error";
    case "START_CLOSING":
      return current === "idle" ? current : event.synthesisAvailable ? "closing" : "completed";
    case "CLOSING_FINISHED":
      return current === "closing" ? "completed" : current;
    case "FINISH":
      return current === "idle" || current === "completed" ? current : "completed";
    case "RESET":
      return current === "completed" || current === "error" ? "idle" : current;
    default:
      return current;
  }
}

export function isSessionActive(state: VoiceSessionState): boolean {
  return state === "requesting-permission" ||
    state === "listening" ||
    state === "processing" ||
    state === "speaking" ||
    state === "closing" ||
    state === "typing";
}
