import type {
  BrowserSpeechErrorEvent,
  BrowserSpeechRecognition,
} from "@/features/practice/speech-types";

export type BrowserSpeechCapabilities = {
  recognition: boolean;
  synthesis: boolean;
  microphonePermission: boolean;
};

export function inspectBrowserSpeechCapabilities(): BrowserSpeechCapabilities {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { recognition: false, synthesis: false, microphonePermission: false };
  }

  return {
    recognition: Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition),
    synthesis: "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined",
    microphonePermission: Boolean(navigator.mediaDevices?.getUserMedia),
  };
}

export function createBrowserRecognition(language = "en-IN"): BrowserSpeechRecognition {
  const Constructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Constructor) throw new Error("speech-recognition-unsupported");

  const recognition = new Constructor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = language;
  recognition.maxAlternatives = 1;
  return recognition;
}

export async function requestAndReleaseMicrophone(): Promise<void> {
  const getUserMedia = navigator.mediaDevices?.getUserMedia;
  if (!getUserMedia) throw new Error("microphone-permission-unavailable");

  const stream = await getUserMedia.call(navigator.mediaDevices, { audio: true });
  for (const track of stream.getTracks()) track.stop();
}

export function speakBrowserPrompt(
  text: string,
  language: string,
  handlers: { onEnd: () => void; onError: () => void },
): SpeechSynthesisUtterance | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    return undefined;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language;
  utterance.rate = 0.96;
  utterance.pitch = 1;
  utterance.onend = handlers.onEnd;
  utterance.onerror = handlers.onError;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find((voice) => voice.lang.toLowerCase() === language.toLowerCase());
  if (preferredVoice) utterance.voice = preferredVoice;

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function cancelBrowserSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

export function cleanupBrowserSpeech(recognition?: BrowserSpeechRecognition | null): void {
  try { recognition?.abort(); } catch { /* Recognition may already be stopped. */ }
  cancelBrowserSpeech();
}

export function recognitionErrorMessage(error: Pick<BrowserSpeechErrorEvent, "error" | "message">): string {
  switch (error.error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone or browser speech permission was denied. Allow it in your browser settings, or continue with typed practice.";
    case "audio-capture":
      return "The browser could not access a microphone. Check that one is connected, or continue with typed practice.";
    case "network":
      return "The browser speech service could not connect. Speech recognition may use an external service; check your connection or continue with typed practice.";
    case "no-speech":
      return "No speech was recognized this turn. Try again in a quieter place, repeat the prompt, or type your response.";
    case "language-not-supported":
      return "This browser speech service does not support en-IN. Try another browser or use typed practice.";
    case "aborted":
      return "Speech recognition stopped before it returned a transcript. You can resume or use typed practice.";
    default:
      return error.message || "Browser speech recognition ended unexpectedly. Finalized text remains in this session; try again or use typed practice.";
  }
}
