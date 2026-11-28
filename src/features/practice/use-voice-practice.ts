"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelBrowserSpeech,
  cleanupBrowserSpeech,
  createBrowserRecognition,
  inspectBrowserSpeechCapabilities,
  recognitionErrorMessage,
  requestAndReleaseMicrophone,
  speakBrowserPrompt,
  type BrowserSpeechCapabilities,
} from "@/features/practice/browser-speech";
import {
  isSessionActive,
  transitionSessionState,
  type SessionEvent,
  type SessionMode,
  type VoiceSessionState,
} from "@/features/practice/session-machine";
import {
  correctTranscriptEntry,
  createSpeechTranscriptSnapshot,
  createTranscriptEntry,
  emptyRecognitionBuffer,
  getFinalTranscript,
  getInterimTranscript,
  mergeRecognitionSegments,
  type RecognitionTranscriptBuffer,
  type TranscriptEntry,
} from "@/features/practice/transcript";
import {
  classifyRecognitionEnd,
  closeListeningSegment as closeListeningClockSegment,
  createListeningClock,
  currentListeningTotal,
  isFirstRecognitionEnd,
  isCurrentRecognitionEvent,
  startListeningSegment,
  takeResponseListeningDuration,
  type ListeningClock,
  type RecognitionEndIntent,
} from "@/features/practice/voice-session-logic";
import type { PracticeScenario } from "@/features/practice/scenarios";
import {
  createPracticeSessionResult,
  type PracticeSessionResult,
  type SessionAttempt,
} from "@/features/practice/session-analytics";

type RecognitionFailure = { message: string; fatal: boolean };

const closingMessage = "That’s the end of this practice. Take a moment with your words. You can start another session whenever you’re ready.";

const defaultCapabilities: BrowserSpeechCapabilities = {
  recognition: false,
  synthesis: false,
  microphonePermission: false,
};

function monotonicNow(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function errorName(error: unknown): string | undefined {
  return error instanceof DOMException ? error.name : undefined;
}

function permissionFailureMessage(error: unknown): string {
  const name = errorName(error);
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone permission was denied. Allow it in your browser settings, or continue with typed practice.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone was found. Connect a microphone or continue with typed practice.";
  }
  return "The browser could not request microphone permission. Check browser support and try typed practice.";
}

function isFatalRecognitionError(error: string): boolean {
  return error === "not-allowed" ||
    error === "service-not-allowed" ||
    error === "audio-capture" ||
    error === "language-not-supported";
}

export function useVoicePractice(scenario: PracticeScenario, singlePrompt?: string) {
  const prompts = useMemo(
    () => singlePrompt === undefined ? [scenario.initialPrompt, ...scenario.followUpPrompts] : [singlePrompt],
    [scenario.followUpPrompts, scenario.initialPrompt, singlePrompt],
  );
  const promptsRef = useRef(prompts);

  const [capabilities, setCapabilities] = useState(defaultCapabilities);
  const [capabilitiesChecked, setCapabilitiesChecked] = useState(false);
  const [sessionState, setSessionState] = useState<VoiceSessionState>("idle");
  const sessionStateRef = useRef<VoiceSessionState>("idle");
  const [mode, setMode] = useState<SessionMode | null>(null);
  const modeRef = useRef<SessionMode | null>(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const promptIndexRef = useRef(0);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [draft, setDraft] = useState("");
  const [errorMessage, setErrorMessage] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [sessionElapsedMs, setSessionElapsedMs] = useState(0);
  const [listeningDurationMs, setListeningDurationMs] = useState(0);
  const [sessionResult, setSessionResult] = useState<PracticeSessionResult | null>(null);
  const [sessionResults, setSessionResults] = useState<PracticeSessionResult[]>([]);

  const mountedRef = useRef(true);
  const recognitionRef = useRef<ReturnType<typeof createBrowserRecognition> | null>(null);
  const finishFallbackTimerRef = useRef<number | undefined>(undefined);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const bufferRef = useRef<RecognitionTranscriptBuffer>(emptyRecognitionBuffer());
  const endIntentRef = useRef<RecognitionEndIntent>(null);
  const recognitionErrorRef = useRef<RecognitionFailure | undefined>(undefined);
  const recognitionTokenRef = useRef(0);
  const lastEndedRecognitionTokenRef = useRef<number | undefined>(undefined);
  const recognitionResultOffsetRef = useRef(0);
  const recognitionResultCountRef = useRef(0);
  const responseCommittedRef = useRef(false);
  const transcriptSequenceRef = useRef(0);
  const sessionResultSequenceRef = useRef(0);
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const sessionResultsRef = useRef<PracticeSessionResult[]>([]);
  const attemptRef = useRef<SessionAttempt>({ kind: "baseline", number: 1, baselineSessionId: "" });
  const sessionRecordedRef = useRef(false);
  const sessionStartedAtRef = useRef<number | undefined>(undefined);
  const listeningClockRef = useRef<ListeningClock>(createListeningClock());
  const sessionActiveSinceRef = useRef<number | undefined>(undefined);
  const sessionElapsedBeforeRef = useRef(0);
  const sessionStartedRef = useRef(false);
  const pendingResumeRef = useRef(false);
  const resumeNeedsPromptRef = useRef(false);
  const utteranceTokenRef = useRef(0);
  const playPromptRef = useRef<(index: number, promptMode: SessionMode, preserveResponse?: boolean) => void>(() => {});
  const resumeSessionRef = useRef<() => void>(() => {});
  const continueAfterResponseRef = useRef<(responseMode: SessionMode) => void>(() => {});
  const saveSpeechTranscriptRef = useRef<(completion?: "completed" | "incomplete") => boolean>(() => false);
  const finishSessionRef = useRef<() => void>(() => {});

  const clearFinishFallback = useCallback(() => {
    if (finishFallbackTimerRef.current !== undefined) {
      window.clearTimeout(finishFallbackTimerRef.current);
      finishFallbackTimerRef.current = undefined;
    }
  }, []);

  const appendTranscript = useCallback((entry: TranscriptEntry) => {
    const next = [...transcriptsRef.current, entry];
    transcriptsRef.current = next;
    setTranscripts(next);
  }, []);

  const updateTranscript = useCallback((id: string, text: string) => {
    const next = correctTranscriptEntry(transcriptsRef.current, id, text);
    transcriptsRef.current = next;
    setTranscripts(next);
  }, []);

  const recordSessionResult = useCallback((actualSessionDurationMs: number) => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const completedAt = Date.now();
    const startedAt = sessionStartedAtRef.current ?? completedAt;
    const id = `${scenario.id}-${completedAt}-${++sessionResultSequenceRef.current}`;
    const attempt = {
      ...attemptRef.current,
      baselineSessionId: attemptRef.current.baselineSessionId || id,
    };
    const result = createPracticeSessionResult({
      id,
      scenarioId: scenario.id,
      attempt,
      startedAt,
      completedAt,
      actualSessionDurationMs,
      aggregateListeningDurationMs: currentListeningTotal(listeningClockRef.current, monotonicNow()),
      transcripts: transcriptsRef.current,
    });
    const nextResults = [...sessionResultsRef.current, result];
    sessionResultsRef.current = nextResults;
    setSessionResults(nextResults);
    setSessionResult(result);
  }, [scenario.id]);

  useEffect(() => {
    mountedRef.current = true;
    const supportTimer = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setCapabilities(inspectBrowserSpeechCapabilities());
      setCapabilitiesChecked(true);
    }, 0);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(supportTimer);
      clearFinishFallback();
      recognitionTokenRef.current += 1;
      cleanupBrowserSpeech(recognitionRef.current);
      recognitionRef.current = null;
      utteranceTokenRef.current += 1;
      utteranceRef.current = null;
      sessionActiveSinceRef.current = undefined;
      listeningClockRef.current = { ...listeningClockRef.current, startedAt: undefined };
    };
  }, [clearFinishFallback]);

  useEffect(() => {
    promptsRef.current = prompts;
  }, [prompts]);

  useEffect(() => {
    if (!isSessionActive(sessionState)) return;

    const timer = window.setInterval(() => {
      const now = monotonicNow();
      const activeSince = sessionActiveSinceRef.current;
      setSessionElapsedMs(sessionElapsedBeforeRef.current + (activeSince !== undefined ? now - activeSince : 0));
      setListeningDurationMs(currentListeningTotal(listeningClockRef.current, now));
    }, 250);

    return () => window.clearInterval(timer);
  }, [sessionState]);

  const transition = useCallback((event: SessionEvent) => {
    const current = sessionStateRef.current;
    const next = transitionSessionState(current, event);
    if (next === current) return;

    const now = monotonicNow();
    if (isSessionActive(current) && !isSessionActive(next)) {
      const activeSince = sessionActiveSinceRef.current;
      if (activeSince !== undefined) sessionElapsedBeforeRef.current += now - activeSince;
      sessionActiveSinceRef.current = undefined;
      setSessionElapsedMs(sessionElapsedBeforeRef.current);
    } else if (!isSessionActive(current) && isSessionActive(next)) {
      if (!sessionStartedRef.current) {
        sessionStartedRef.current = true;
        sessionElapsedBeforeRef.current = 0;
        sessionStartedAtRef.current = Date.now();
        listeningClockRef.current = createListeningClock();
        setSessionElapsedMs(0);
        setListeningDurationMs(0);
      }
      sessionActiveSinceRef.current = now;
    }

    sessionStateRef.current = next;
    setSessionState(next);
    // The practice ends as soon as learner input ends. Closing speech is
    // presentation only; a stalled speechSynthesis callback must not gate the
    // session result or post-session analysis.
    if (next === "closing" || next === "completed") recordSessionResult(sessionElapsedBeforeRef.current);
  }, [recordSessionResult]);

  const closeListeningSegment = useCallback(() => {
    const previousClock = listeningClockRef.current;
    if (previousClock.startedAt === undefined) return;
    const nextClock = closeListeningClockSegment(previousClock, monotonicNow());
    listeningClockRef.current = nextClock;
    setListeningDurationMs(nextClock.totalMs);
  }, []);

  const forceStopRecognition = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognitionTokenRef.current += 1;
    recognitionRef.current = null;
    endIntentRef.current = null;
    try { recognition.abort(); } catch { /* Best-effort fallback after stop() failed. */ }
    closeListeningSegment();
  }, [closeListeningSegment]);

  const resetCurrentResponse = useCallback(() => {
    bufferRef.current = emptyRecognitionBuffer();
    recognitionResultOffsetRef.current = 0;
    recognitionResultCountRef.current = 0;
    responseCommittedRef.current = false;
    listeningClockRef.current = { ...listeningClockRef.current, responseMs: 0, startedAt: undefined };
    setFinalTranscript("");
    setInterimTranscript("");
  }, []);

  const saveSpeechTranscript = useCallback((completion: "completed" | "incomplete" = "completed"): boolean => {
    if (responseCommittedRef.current) return false;
    const text = getFinalTranscript(bufferRef.current).trim();
    if (!text) return false;

    const promptAtIndex = promptIndexRef.current;
    const prompt = promptsRef.current[promptAtIndex];
    if (!prompt) return false;

    // Capture timing and transcript synchronously. React may run its updater
    // later, after the clock has already moved to the next response.
    const timing = takeResponseListeningDuration(listeningClockRef.current);
    const entry = createSpeechTranscriptSnapshot({
      id: `speech-${Date.now()}-${++transcriptSequenceRef.current}`,
      promptIndex: promptAtIndex,
      prompt,
      text,
      createdAt: Date.now(),
      listeningDurationMs: timing.durationMs,
      completion,
    });
    listeningClockRef.current = timing.clock;
    responseCommittedRef.current = true;
    appendTranscript(entry);
    setListeningDurationMs(timing.clock.totalMs);
    bufferRef.current = emptyRecognitionBuffer();
    recognitionResultOffsetRef.current = 0;
    recognitionResultCountRef.current = 0;
    setFinalTranscript("");
    setInterimTranscript("");
    return true;
  }, [appendTranscript]);

  const startRecognition = useCallback((preserveResponse = false) => {
    if (!mountedRef.current) return;
    if (!preserveResponse) resetCurrentResponse();

    let recognition: ReturnType<typeof createBrowserRecognition>;
    try {
      recognition = createBrowserRecognition("en-IN");
    } catch {
      setErrorMessage("Speech recognition is not supported by this browser. You can continue with typed practice.");
      transition({ type: "FAIL" });
      return;
    }

    const token = recognitionTokenRef.current + 1;
    recognitionTokenRef.current = token;
    const resultOffset = preserveResponse ? recognitionResultOffsetRef.current : 0;
    recognitionResultCountRef.current = 0;
    recognitionErrorRef.current = undefined;
    endIntentRef.current = null;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      if (!mountedRef.current || !isCurrentRecognitionEvent(token, recognitionTokenRef.current)) return;
      listeningClockRef.current = startListeningSegment(listeningClockRef.current, monotonicNow());
      transition({ type: "RECOGNITION_STARTED" });
    };

    recognition.onresult = (event) => {
      if (!mountedRef.current || !isCurrentRecognitionEvent(token, recognitionTokenRef.current)) return;
      const results = Array.from(event.results, (result) => ({
        isFinal: result.isFinal,
        text: result[0]?.transcript ?? "",
      }));
      recognitionResultCountRef.current = Math.max(recognitionResultCountRef.current, results.length);
      bufferRef.current = mergeRecognitionSegments(bufferRef.current, event.resultIndex, results, resultOffset);
      setFinalTranscript(getFinalTranscript(bufferRef.current));
      setInterimTranscript(getInterimTranscript(bufferRef.current));
    };

    recognition.onerror = (event) => {
      if (!mountedRef.current || !isCurrentRecognitionEvent(token, recognitionTokenRef.current)) return;
      const fatal = isFatalRecognitionError(event.error);
      const message = recognitionErrorMessage(event);
      recognitionErrorRef.current = { message, fatal };
      setErrorMessage(message);
      closeListeningSegment();
      // Web Speech dispatches `end` after `error`. Leave finalization to that
      // single terminal callback; do not call abort() and provoke a second end.
      transition({ type: "RECOGNITION_STOPPED" });
      try { recognition.stop(); } catch { /* The service may already be stopping. */ }
    };

    recognition.onend = () => {
      if (!mountedRef.current || !isFirstRecognitionEnd(token, recognitionTokenRef.current, lastEndedRecognitionTokenRef.current)) return;
      clearFinishFallback();
      lastEndedRecognitionTokenRef.current = token;
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      closeListeningSegment();
      recognitionResultOffsetRef.current = resultOffset + recognitionResultCountRef.current;

      const intent = endIntentRef.current;
      endIntentRef.current = null;
      const failure = recognitionErrorRef.current;
      const hasFinalTranscript = Boolean(getFinalTranscript(bufferRef.current).trim());
      const action = classifyRecognitionEnd({
        intent,
        hasFinalTranscript,
        hasError: Boolean(failure),
      });

      if (action === "pause") {
        transition({ type: "RECOGNITION_STOPPED" });
        if (pendingResumeRef.current) {
          pendingResumeRef.current = false;
          resumeSessionRef.current();
        }
        return;
      }

      if (action === "repeat") {
        transition({ type: "REPEAT_PROMPT", mode: "voice", promptAvailable: capabilities.synthesis });
        playPromptRef.current(promptIndexRef.current, "voice", true);
        return;
      }

      if (action === "complete-response") {
        saveSpeechTranscriptRef.current();
        continueAfterResponseRef.current("voice");
        return;
      }

      if (action === "finish") {
        saveSpeechTranscriptRef.current("incomplete");
        finishSessionRef.current();
        return;
      }

      if (action === "recover") {
        if (failure?.fatal) transition({ type: "FAIL" });
        else transition({ type: "RECOGNITION_STOPPED" });
        if (!failure) {
          setErrorMessage("The browser did not return finalized speech for that response. Resume to keep speaking, or use typed practice.");
        }
        if (pendingResumeRef.current && !failure?.fatal) {
          pendingResumeRef.current = false;
          resumeSessionRef.current();
        } else {
          pendingResumeRef.current = false;
        }
        return;
      }

      // Natural pauses and spontaneous Web Speech endings never submit a turn.
      // Keep the transcript buffer and timing so the learner can resume or mark
      // the response complete explicitly.
      transition({ type: "RECOGNITION_STOPPED" });
      setNotice(hasFinalTranscript
        ? "Speech recognition stopped. Your finalized words and listening time are kept. Choose Done Speaking to submit, or Resume to continue."
        : "Speech recognition stopped before the response was finalized. Resume to keep speaking, or use typed practice.");
      if (pendingResumeRef.current) {
        pendingResumeRef.current = false;
        resumeSessionRef.current();
      }
    };

    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      closeListeningSegment();
      setErrorMessage("The browser could not start speech recognition. Try again or continue with typed practice.");
      transition({ type: "FAIL" });
    }
  }, [capabilities.synthesis, clearFinishFallback, closeListeningSegment, resetCurrentResponse, transition]);

  const playPrompt = useCallback((index: number, promptMode: SessionMode, preserveResponse = false) => {
    const prompt = promptsRef.current[index];
    if (!prompt) return;

    if (!capabilities.synthesis) {
      setNotice("Speech synthesis is unavailable in this browser. The prompt is shown as text.");
      transition({ type: "PROMPT_FINISHED", mode: promptMode });
      if (promptMode === "voice") startRecognition(preserveResponse);
      return;
    }

    utteranceTokenRef.current += 1;
    const utteranceToken = utteranceTokenRef.current;
    utteranceRef.current = null;
    cancelBrowserSpeech();
    const finishPrompt = () => {
      if (!mountedRef.current || utteranceTokenRef.current !== utteranceToken) return;
      utteranceRef.current = null;
      transition({ type: "PROMPT_FINISHED", mode: promptMode });
      if (promptMode === "voice") startRecognition(preserveResponse);
    };

    const utterance = speakBrowserPrompt(prompt, "en-IN", {
      onEnd: finishPrompt,
      onError: () => {
        if (!mountedRef.current || utteranceTokenRef.current !== utteranceToken) return;
        setNotice("The browser could not speak this prompt. It remains visible on screen.");
        finishPrompt();
      },
    });

    if (!utterance) {
      setNotice("Speech synthesis is unavailable in this browser. The prompt is shown as text.");
      transition({ type: "PROMPT_FINISHED", mode: promptMode });
      if (promptMode === "voice") startRecognition(preserveResponse);
      return;
    }

    utteranceRef.current = utterance;
  }, [capabilities.synthesis, startRecognition, transition]);

  const speakClosingMessage = useCallback(() => {
    if (!capabilities.synthesis) {
      transition({ type: "CLOSING_FINISHED" });
      return;
    }

    utteranceTokenRef.current += 1;
    const token = utteranceTokenRef.current;
    utteranceRef.current = null;
    cancelBrowserSpeech();
    const finishClosing = () => {
      if (!mountedRef.current || token !== utteranceTokenRef.current) return;
      utteranceRef.current = null;
      transition({ type: "CLOSING_FINISHED" });
    };
    const utterance = speakBrowserPrompt(closingMessage, "en-IN", {
      onEnd: finishClosing,
      onError: finishClosing,
    });
    if (!utterance) {
      finishClosing();
      return;
    }
    utteranceRef.current = utterance;
  }, [capabilities.synthesis, transition]);

  const continueAfterResponse = useCallback((responseMode: SessionMode) => {
    const nextIndex = promptIndexRef.current + 1;
    const hasNext = nextIndex < promptsRef.current.length;
    if (hasNext) {
      promptIndexRef.current = nextIndex;
      setPromptIndex(nextIndex);
      responseCommittedRef.current = false;
    }

    transition({
      type: "NEXT_PROMPT",
      mode: responseMode,
      hasNext,
      promptAvailable: capabilities.synthesis,
    });

    if (!hasNext) {
      if (capabilities.synthesis) speakClosingMessage();
      return;
    }
    if (capabilities.synthesis) playPrompt(nextIndex, responseMode);
    else if (responseMode === "voice") startRecognition();
  }, [capabilities.synthesis, playPrompt, speakClosingMessage, startRecognition, transition]);

  const completeVoiceResponse = useCallback(() => {
    if (!saveSpeechTranscript()) {
      transition({ type: "RECOGNITION_STOPPED" });
      setErrorMessage("The browser has not finalized any speech for this response yet. Resume and try again, or use typed practice.");
      return;
    }
    setErrorMessage(undefined);
    setNotice(undefined);
    continueAfterResponse("voice");
  }, [continueAfterResponse, saveSpeechTranscript, transition]);

  const finishSession = useCallback(() => {
    closeListeningSegment();
    if (modeRef.current === "voice") saveSpeechTranscript("incomplete");
    if (sessionStateRef.current === "typing" && modeRef.current === "typed" && draft.trim()) {
      const prompt = promptsRef.current[promptIndexRef.current];
      if (prompt) {
        const entry = createTranscriptEntry({
          id: `typed-${Date.now()}-${++transcriptSequenceRef.current}`,
          promptIndex: promptIndexRef.current,
          prompt,
          text: draft.trim(),
          mode: "typed",
          createdAt: Date.now(),
          listeningDurationMs: 0,
          completion: "incomplete",
        });
        appendTranscript(entry);
        setDraft("");
      }
    }

    recognitionTokenRef.current += 1;
    recognitionRef.current = null;
    endIntentRef.current = null;
    utteranceTokenRef.current += 1;
    utteranceRef.current = null;
    cancelBrowserSpeech();
    setErrorMessage(undefined);
    setNotice(undefined);
    transition({ type: "START_CLOSING", synthesisAvailable: capabilities.synthesis });
    if (capabilities.synthesis) speakClosingMessage();
  }, [appendTranscript, capabilities.synthesis, closeListeningSegment, draft, saveSpeechTranscript, speakClosingMessage, transition]);

  const startVoicePractice = useCallback(async () => {
    setErrorMessage(undefined);
    setNotice(undefined);
    if (!capabilities.recognition) {
      setErrorMessage("Speech recognition is not supported by this browser. No microphone permission was requested; use typed practice instead.");
      transition({ type: "FAIL" });
      return;
    }
    if (!capabilities.microphonePermission) {
      setErrorMessage("This browser does not expose microphone permission controls. Use typed practice instead.");
      transition({ type: "FAIL" });
      return;
    }

    const preserveInterruptedResponse = sessionStateRef.current === "error" && modeRef.current === "voice";
    modeRef.current = "voice";
    setMode("voice");
    transition({ type: "START_VOICE" });
    try {
      await requestAndReleaseMicrophone();
      if (!mountedRef.current || sessionStateRef.current !== "requesting-permission") return;
      transition({ type: "PERMISSION_GRANTED", promptAvailable: capabilities.synthesis });
      if (capabilities.synthesis) playPrompt(promptIndexRef.current, "voice", preserveInterruptedResponse);
      else startRecognition(preserveInterruptedResponse);
    } catch (error) {
      if (!mountedRef.current) return;
      setErrorMessage(permissionFailureMessage(error));
      transition({ type: "FAIL" });
    }
  }, [capabilities, playPrompt, startRecognition, transition]);

  const startTypedPractice = useCallback(() => {
    setErrorMessage(undefined);
    setNotice(undefined);
    modeRef.current = "typed";
    setMode("typed");
    transition({ type: "START_TYPED", promptAvailable: capabilities.synthesis });
    if (capabilities.synthesis) playPrompt(promptIndexRef.current, "typed");
  }, [capabilities.synthesis, playPrompt, transition]);

  const resumeSession = useCallback(() => {
    const resumeMode = modeRef.current ?? "typed";
    if (recognitionRef.current) {
      pendingResumeRef.current = true;
      return;
    }
    setErrorMessage(undefined);
    setNotice(undefined);
    if (resumeMode === "voice" && !resumeNeedsPromptRef.current) {
      transition({ type: "RESUME", mode: "voice", promptAvailable: false });
      startRecognition(true);
      return;
    }
    const needsPrompt = resumeNeedsPromptRef.current;
    resumeNeedsPromptRef.current = false;
    transition({ type: "RESUME", mode: resumeMode, promptAvailable: capabilities.synthesis });
    if (capabilities.synthesis) playPrompt(promptIndexRef.current, resumeMode, !needsPrompt);
    else if (resumeMode === "voice") startRecognition(true);
  }, [capabilities.synthesis, playPrompt, startRecognition, transition]);

  const pauseSession = useCallback(() => {
    if (sessionStateRef.current === "listening" && recognitionRef.current) {
      endIntentRef.current = "pause";
      closeListeningSegment();
      transition({ type: "PAUSE" });
      try { recognitionRef.current.stop(); } catch {
        forceStopRecognition();
      }
      return;
    }
    if (sessionStateRef.current === "speaking") {
      resumeNeedsPromptRef.current = true;
      utteranceTokenRef.current += 1;
      utteranceRef.current = null;
      cancelBrowserSpeech();
    }
    transition({ type: "PAUSE" });
  }, [closeListeningSegment, forceStopRecognition, transition]);

  const repeatCurrentPrompt = useCallback(() => {
    const currentMode = modeRef.current ?? "typed";
    if (recognitionRef.current && (sessionStateRef.current === "listening" || sessionStateRef.current === "paused")) {
      endIntentRef.current = "repeat";
      pendingResumeRef.current = false;
      closeListeningSegment();
      transition({ type: "DONE_SPEAKING" });
      try { recognitionRef.current.stop(); } catch {
        forceStopRecognition();
        transition({ type: "REPEAT_PROMPT", mode: currentMode, promptAvailable: capabilities.synthesis });
        playPrompt(promptIndexRef.current, currentMode, currentMode === "voice");
      }
      return;
    }

    utteranceTokenRef.current += 1;
    utteranceRef.current = null;
    cancelBrowserSpeech();
    transition({ type: "REPEAT_PROMPT", mode: currentMode, promptAvailable: capabilities.synthesis });
    if (capabilities.synthesis) playPrompt(promptIndexRef.current, currentMode, currentMode === "voice");
    else if (currentMode === "voice") startRecognition(true);
  }, [capabilities.synthesis, closeListeningSegment, forceStopRecognition, playPrompt, startRecognition, transition]);

  const doneSpeaking = useCallback(() => {
    if (modeRef.current !== "voice") return;
    setErrorMessage(undefined);
    setNotice(undefined);
    if (recognitionRef.current) {
      endIntentRef.current = "done";
      pendingResumeRef.current = false;
      closeListeningSegment();
      transition({ type: "DONE_SPEAKING" });
      try { recognitionRef.current.stop(); } catch {
        forceStopRecognition();
        completeVoiceResponse();
      }
      return;
    }
    transition({ type: "DONE_SPEAKING" });
    completeVoiceResponse();
  }, [closeListeningSegment, completeVoiceResponse, forceStopRecognition, transition]);

  const finishPractice = useCallback(() => {
    if (recognitionRef.current) {
      const pendingRecognition = recognitionRef.current;
      endIntentRef.current = "finish";
      pendingResumeRef.current = false;
      closeListeningSegment();
      transition({ type: "DONE_SPEAKING" });
      clearFinishFallback();
      finishFallbackTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current || recognitionRef.current !== pendingRecognition || endIntentRef.current !== "finish") return;
        forceStopRecognition();
        saveSpeechTranscript("incomplete");
        finishSessionRef.current();
      }, 1_500);
      try { recognitionRef.current.stop(); } catch {
        clearFinishFallback();
        forceStopRecognition();
        saveSpeechTranscript("incomplete");
        finishSession();
      }
      return;
    }
    finishSession();
  }, [clearFinishFallback, closeListeningSegment, finishSession, forceStopRecognition, saveSpeechTranscript, transition]);

  const startAnotherSession = useCallback(() => {
    clearFinishFallback();
    recognitionTokenRef.current += 1;
    cleanupBrowserSpeech(recognitionRef.current);
    recognitionRef.current = null;
    utteranceTokenRef.current += 1;
    utteranceRef.current = null;
    endIntentRef.current = null;
    recognitionErrorRef.current = undefined;
    bufferRef.current = emptyRecognitionBuffer();
    recognitionResultOffsetRef.current = 0;
    recognitionResultCountRef.current = 0;
    responseCommittedRef.current = false;
    listeningClockRef.current = createListeningClock();
    sessionActiveSinceRef.current = undefined;
    sessionElapsedBeforeRef.current = 0;
    sessionStartedRef.current = false;
    sessionStartedAtRef.current = undefined;
    sessionRecordedRef.current = false;
    const previousAttempts = sessionResultsRef.current.filter((result) => result.scenarioId === scenario.id);
    const baselineResult = previousAttempts.find((result) => result.attempt.kind === "baseline");
    attemptRef.current = {
      kind: previousAttempts.length > 0 ? "retry" : "baseline",
      number: previousAttempts.length + 1,
      baselineSessionId: baselineResult?.id ?? "",
    };
    pendingResumeRef.current = false;
    resumeNeedsPromptRef.current = false;
    promptIndexRef.current = 0;
    sessionStateRef.current = "idle";
    modeRef.current = null;
    setSessionState("idle");
    setMode(null);
    setPromptIndex(0);
    transcriptsRef.current = [];
    setTranscripts([]);
    setSessionResult(null);
    setFinalTranscript("");
    setInterimTranscript("");
    setDraft("");
    setErrorMessage(undefined);
    setNotice(undefined);
    setSessionElapsedMs(0);
    setListeningDurationMs(0);
  }, [clearFinishFallback, scenario.id]);

  const submitTypedResponse = useCallback(() => {
    const text = draft.trim();
    if (!text || sessionStateRef.current !== "typing") return;
    const currentIndex = promptIndexRef.current;
    const prompt = promptsRef.current[currentIndex];
    if (!prompt) return;

    const entry = createTranscriptEntry({
      id: `typed-${Date.now()}-${++transcriptSequenceRef.current}`,
      promptIndex: currentIndex,
      prompt,
      text,
      mode: "typed",
      createdAt: Date.now(),
      listeningDurationMs: 0,
    });
    appendTranscript(entry);
    setDraft("");
    transition({ type: "SUBMIT_TYPED" });
    continueAfterResponse("typed");
  }, [appendTranscript, continueAfterResponse, draft, transition]);

  const editTranscript = useCallback((id: string, text: string) => {
    updateTranscript(id, text);
  }, [updateTranscript]);

  useEffect(() => {
    playPromptRef.current = playPrompt;
    resumeSessionRef.current = resumeSession;
    continueAfterResponseRef.current = continueAfterResponse;
    saveSpeechTranscriptRef.current = saveSpeechTranscript;
    finishSessionRef.current = finishSession;
  }, [continueAfterResponse, finishSession, playPrompt, repeatCurrentPrompt, resumeSession, saveSpeechTranscript]);

  const activePrompt = prompts[promptIndex] ?? prompts[prompts.length - 1];

  return {
    capabilities,
    capabilitiesChecked,
    sessionState,
    mode,
    promptIndex,
    promptCount: prompts.length,
    activePrompt,
    transcripts,
    sessionResult,
    sessionResults,
    finalTranscript,
    interimTranscript,
    draft,
    setDraft,
    errorMessage,
    notice,
    sessionElapsedMs,
    listeningDurationMs,
    canCompleteVoiceResponse: Boolean(finalTranscript.trim()),
    startVoicePractice,
    startTypedPractice,
    pauseSession,
    resumeSession,
    repeatCurrentPrompt,
    doneSpeaking,
    finishPractice,
    startAnotherSession,
    submitTypedResponse,
    editTranscript,
  };
}
