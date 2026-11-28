"use client";

import { GoogleGenAI, Modality, type Session } from "@google/genai";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../../components/icon";
import { extractLiveCoachQuestions } from "../../feedback/feedback-client";
import { PersonalizedFeedbackPanel } from "../../feedback/personalized-feedback-panel";
import { GEMINI_LIVE_API_VERSION } from "@/lib/ai/live-api-version";
import type { PracticeConfiguration, PracticeScenario } from "../scenarios";
import { analyzePracticeSession } from "../session-analytics";
import type { TranscriptEntry } from "../transcript";
import { parsePublicLiveConfig, shouldOfferCredentialFreeFallback, type PublicLiveConfig } from "./live-config";
import {
  AudioChunkBuffer,
  decodePcm16LeBase64,
  encodePcm16LeBase64,
  LIVE_INPUT_CHUNK_MS,
  LIVE_INPUT_SAMPLE_RATE,
  parsePcmSampleRate,
  PlaybackTimeline,
  StreamingLinearResampler,
} from "./live-audio";
import {
  advanceLiveTurn,
  createLiveTurnAccumulator,
  mergeTranscriptText,
  parseLiveServerMessage,
  type LiveTurnAccumulator,
} from "./live-protocol";
import {
  CleanupScope,
  configurationIsolationKey,
  createFreshLiveSessionSnapshot,
  DEFAULT_LIVE_SESSION_LIMIT_MS,
  sanitizedLiveError,
  type LiveConnectionState,
} from "./live-session";
import { buildLiveTokenRequest, parseEphemeralLiveToken } from "./live-token";

const MAX_SESSION_MS = DEFAULT_LIVE_SESSION_LIMIT_MS;
const CONNECT_TIMEOUT_MS = 15_000;

type LiveConversationMessage = { id: string; role: "learner" | "coach"; text: string; createdAt: number };

type LiveResources = {
  scope: CleanupScope;
  stream?: MediaStream;
  context?: AudioContext;
  source?: MediaStreamAudioSourceNode;
  worklet?: AudioWorkletNode;
  mutedOutput?: GainNode;
  session?: Session;
  timer?: number;
  setupTimer?: number;
  responseTimer?: number;
  connectAbort?: AbortController;
  fetchAbort?: AbortController;
  playbackSources: Set<AudioBufferSourceNode>;
  disposed: boolean;
};

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createResources(): LiveResources {
  const resources: LiveResources = { scope: new CleanupScope(), playbackSources: new Set(), disposed: false, fetchAbort: new AbortController() };
  resources.scope.defer(() => {
    if (resources.context && resources.context.state !== "closed") void resources.context.close().catch(() => undefined);
  });
  resources.scope.defer(() => resources.stream?.getTracks().forEach((track) => track.stop()));
  resources.scope.defer(() => {
    resources.worklet?.port.close();
    try { resources.worklet?.disconnect(); } catch { /* It may already be disconnected. */ }
    try { resources.source?.disconnect(); } catch { /* It may already be disconnected. */ }
    try { resources.mutedOutput?.disconnect(); } catch { /* It may already be disconnected. */ }
  });
  resources.scope.defer(() => { try { resources.session?.close(); } catch { /* The socket may already be closed. */ } });
  resources.scope.defer(() => resources.connectAbort?.abort());
  resources.scope.defer(() => {
    resources.playbackSources.forEach((source) => {
      source.onended = null;
      try { source.stop(); } catch { /* The source may already have ended. */ }
      try { source.disconnect(); } catch { /* It may already be disconnected. */ }
    });
    resources.playbackSources.clear();
  });
  resources.scope.defer(() => resources.fetchAbort?.abort());
  return resources;
}

function disposeResources(resources: LiveResources): void {
  resources.disposed = true;
  resources.scope.dispose();
}

export function GeminiLivePractice({
  active,
  scenario,
  configuration,
  onSwitchToBrowser,
  initialPublicConfig = null,
}: {
  active: boolean;
  scenario: PracticeScenario;
  configuration: PracticeConfiguration;
  onSwitchToBrowser: () => void;
  initialPublicConfig?: PublicLiveConfig | null;
}) {
  const [publicConfig, setPublicConfig] = useState<PublicLiveConfig | null>(initialPublicConfig);
  const [configState, setConfigState] = useState<"loading" | "ready" | "unavailable">(
    initialPublicConfig ? "ready" : "loading",
  );
  const [issuerSecret, setIssuerSecret] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [state, setState] = useState<LiveConnectionState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveConversationMessage[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [learnerDraft, setLearnerDraft] = useState("");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [sessionLimitMs, setSessionLimitMs] = useState(MAX_SESSION_MS);
  const [manualEndRequested, setManualEndRequested] = useState(false);
  const [liveSessionId, setLiveSessionId] = useState(() => `live-${randomId()}`);
  const resourcesRef = useRef<LiveResources | null>(null);
  const generationRef = useRef(0);
  const sessionStartedAtRef = useRef<number | null>(null);
  const turnRef = useRef<LiveTurnAccumulator>(createLiveTurnAccumulator());
  const outputIsGeneratingRef = useRef(false);
  const audioSendEnabledRef = useRef(false);
  const timelineRef = useRef(new PlaybackTimeline());
  const resamplerRef = useRef<StreamingLinearResampler | null>(null);
  const chunkBufferRef = useRef<AudioChunkBuffer | null>(null);
  const stateRef = useRef(state);
  const transcriptCountRef = useRef(0);
  const sessionLimitRef = useRef(MAX_SESSION_MS);
  const wasActiveRef = useRef(active);
  const configKey = configurationIsolationKey(configuration);
  const configKeyRef = useRef(configKey);

  useEffect(() => { stateRef.current = state; }, [state]);

  const release = useCallback((resources: LiveResources) => {
    if (resources.disposed) return;
    resources.disposed = true;
    audioSendEnabledRef.current = false;
    if (resources.timer !== undefined) window.clearInterval(resources.timer);
    if (resources.setupTimer !== undefined) window.clearTimeout(resources.setupTimer);
    if (resources.responseTimer !== undefined) window.clearTimeout(resources.responseTimer);
    disposeResources(resources);
    if (resourcesRef.current === resources) resourcesRef.current = null;
  }, []);

  const commitLearnerEntry = useCallback((id: string, text: string, completion: "completed" | "incomplete") => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const entry: TranscriptEntry = {
      id,
      promptIndex: transcriptCountRef.current,
      prompt: scenario.initialPrompt,
      text: cleaned,
      originalText: cleaned,
      source: "speech",
      recognitionSource: "gemini",
      durationUnavailable: true,
      createdAt: Date.now(),
      listeningDurationMs: 0,
      completion,
      corrected: false,
    };
    transcriptCountRef.current += 1;
    setTranscripts((current) => [...current, entry]);
    setMessages((current) => [...current, { id: entry.id, role: "learner", text: cleaned, createdAt: entry.createdAt }]);
  }, [scenario.initialPrompt]);

  const amendLearnerEntry = useCallback((id: string, appendText: string) => {
    const addition = appendText.trim();
    if (!addition) return;
    setTranscripts((current) => current.map((entry) => {
      if (entry.id !== id) return entry;
      const mergedOriginal = mergeTranscriptText(entry.originalText ?? entry.text, addition);
      const mergedText = entry.corrected ? entry.text : mergedOriginal;
      return { ...entry, originalText: mergedOriginal, text: mergedText };
    }));
    setMessages((current) => current.map((message) => (
      message.id === id
        ? { ...message, text: mergeTranscriptText(message.text, addition) }
        : message
    )));
  }, []);

  const commitCoachMessage = useCallback((text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const item = { id: randomId(), role: "coach" as const, text: cleaned, createdAt: Date.now() };
    setMessages((current) => [...current, item]);
  }, []);

  const resetSessionState = useCallback((clearConsentAndSecret: boolean) => {
    generationRef.current += 1;
    const resources = resourcesRef.current;
    if (resources) release(resources);
    const fresh = createFreshLiveSessionSnapshot();
    setState(fresh.state);
    setErrorMessage(fresh.errorMessage);
    setNotice(fresh.notice);
    setMessages(fresh.messages);
    setTranscripts(fresh.transcripts);
    setLearnerDraft(fresh.learnerDraft);
    setElapsedMs(fresh.elapsedMs);
    setSessionLimitMs(fresh.sessionLimitMs);
    setManualEndRequested(fresh.manualEndRequested);
    setLiveSessionId(`live-${randomId()}`);
    if (clearConsentAndSecret) {
      setConsentGiven(fresh.consentGiven);
      setIssuerSecret(fresh.issuerSecret);
    }
    sessionStartedAtRef.current = null;
    turnRef.current = createLiveTurnAccumulator();
    outputIsGeneratingRef.current = false;
    audioSendEnabledRef.current = false;
    timelineRef.current = new PlaybackTimeline();
    resamplerRef.current = null;
    chunkBufferRef.current = null;
    transcriptCountRef.current = 0;
    sessionLimitRef.current = MAX_SESSION_MS;
  }, [release]);

  const stopPlayback = useCallback((resources: LiveResources, atTime: number) => {
    timelineRef.current.interrupt(atTime);
    resources.playbackSources.forEach((source) => {
      source.onended = null;
      try { source.stop(); } catch { /* The source may already have ended. */ }
      try { source.disconnect(); } catch { /* It may already be disconnected. */ }
    });
    resources.playbackSources.clear();
    outputIsGeneratingRef.current = false;
  }, []);

  const finishSession = useCallback((finalState: "completed" | "cancelled" | "error", message?: string) => {
    generationRef.current += 1;
    const resources = resourcesRef.current;
    if (resources) release(resources);
    const pendingTurn = turnRef.current;
    if (pendingTurn.learnerDraft.trim() && pendingTurn.committedLearnerEntryId === null) {
      const completion = finalState === "completed" && pendingTurn.hasFinalSegment && !pendingTurn.hasUnfinishedSegment
        ? "completed"
        : "incomplete";
      commitLearnerEntry(randomId(), pendingTurn.learnerDraft, completion);
    }
    if (pendingTurn.coachDraft.trim()) commitCoachMessage(pendingTurn.coachDraft);
    turnRef.current = createLiveTurnAccumulator();
    setLearnerDraft("");
    outputIsGeneratingRef.current = false;
    audioSendEnabledRef.current = false;
    setManualEndRequested(false);
    setState(finalState);
    setIssuerSecret("");
    if (sessionStartedAtRef.current !== null) setElapsedMs(Date.now() - sessionStartedAtRef.current);
    if (message) setErrorMessage(message);
    if (finalState === "completed") setNotice("Session audio and transcript stayed in this page session. Nothing was saved to your device by SpeakMate.");
    if (finalState === "cancelled") setNotice("Live session stopped and microphone access was released.");
  }, [commitCoachMessage, commitLearnerEntry, release]);

  const armResponseTimeout = useCallback((resources: LiveResources, timeoutMs = 45_000) => {
    if (resources.responseTimer !== undefined) window.clearTimeout(resources.responseTimer);
    resources.responseTimer = window.setTimeout(() => {
      if (resourcesRef.current === resources && !resources.disposed) {
        finishSession("error", "The Live coach did not respond in time. The microphone was released; use Browser Practice or start a new session.");
      }
    }, timeoutMs);
  }, [finishSession]);

  useEffect(() => {
    if (configState !== "loading") return;
    let cancelled = false;
    void fetch("/api/config", { cache: "no-store" })
      .then(async (response) => response.ok ? parsePublicLiveConfig(await response.json()) : undefined)
      .then((result) => {
        if (cancelled) return;
        if (result) {
          setPublicConfig(result);
          setConfigState("ready");
        } else setConfigState("unavailable");
      })
      .catch(() => { if (!cancelled) setConfigState("unavailable"); });
    return () => { cancelled = true; };
  }, [configState]);

  useEffect(() => {
    if (wasActiveRef.current && !active) {
      resetSessionState(true);
    }
    wasActiveRef.current = active;
  }, [active, resetSessionState]);

  useEffect(() => {
    if (configKeyRef.current !== configKey) {
      configKeyRef.current = configKey;
      resetSessionState(true);
    }
  }, [configKey, resetSessionState]);

  useEffect(() => () => {
    generationRef.current += 1;
    const resources = resourcesRef.current;
    if (resources) release(resources);
  }, [release]);

  const appendAudio = useCallback((resources: LiveResources, data: string, mimeType?: string) => {
    if (!resources.context || resources.disposed) return;
    const samples = decodePcm16LeBase64(data);
    if (!samples.length) return;
    const rate = parsePcmSampleRate(mimeType);
    const duration = samples.length / rate;
    const scheduled = timelineRef.current.schedule(resources.context.currentTime, duration);
    if (!scheduled) {
      finishSession("error", "The coach audio queue exceeded its safe playback limit. The microphone was released; use Browser Practice.");
      return;
    }
    const buffer = resources.context.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples, 0);
    const source = resources.context.createBufferSource();
    source.buffer = buffer;
    source.connect(resources.context.destination);
    resources.playbackSources.add(source);
    source.onended = () => {
      resources.playbackSources.delete(source);
      try { source.disconnect(); } catch { /* It may already be disconnected. */ }
      if (resources.disposed || resources.playbackSources.size || outputIsGeneratingRef.current) return;
      if (timelineRef.current.isCurrent(scheduled.generation) && stateRef.current === "speaking") setState("listening");
    };
    source.start(scheduled.startAt);
  }, [finishSession]);

  async function startSession(): Promise<void> {
    if (!consentGiven || !issuerSecret.trim() || !publicConfig?.tokenIssuanceConfigured) return;
    const capturedSecret = issuerSecret;
    resetSessionState(false);
    const runId = ++generationRef.current;
    const resources = createResources();
    resourcesRef.current = resources;
    setState("requesting-permission");

    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) {
        throw new DOMException("AudioWorklet unavailable", "NotFoundError");
      }
      resources.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (runId !== generationRef.current) { release(resources); return; }

      resources.context = new AudioContext();
      await resources.context.audioWorklet.addModule("/live-audio-capture-worklet.js");
      await resources.context.resume();
      timelineRef.current.interrupt(resources.context.currentTime);
      if (runId !== generationRef.current) { release(resources); return; }
      resources.source = resources.context.createMediaStreamSource(resources.stream);
      resources.worklet = new AudioWorkletNode(resources.context, "speakmate-live-capture", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      resources.mutedOutput = resources.context.createGain();
      resources.mutedOutput.gain.value = 0;
      resources.source.connect(resources.worklet);
      resources.worklet.connect(resources.mutedOutput);
      resources.mutedOutput.connect(resources.context.destination);
      resamplerRef.current = new StreamingLinearResampler(resources.context.sampleRate, LIVE_INPUT_SAMPLE_RATE);
      chunkBufferRef.current = new AudioChunkBuffer(Math.round(LIVE_INPUT_SAMPLE_RATE * LIVE_INPUT_CHUNK_MS / 1000));
      resources.worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (!audioSendEnabledRef.current || resources.disposed || !resources.session || !(event.data instanceof Float32Array)) return;
        const resampled = resamplerRef.current?.push(event.data) ?? event.data;
        const chunks = chunkBufferRef.current?.push(resampled) ?? [];
        chunks.forEach((chunk) => {
          let squareSum = 0;
          for (const sample of chunk) squareSum += sample * sample;
          if (Math.sqrt(squareSum / chunk.length) > 0.012) armResponseTimeout(resources);
          resources.session?.sendRealtimeInput({
            audio: { data: encodePcm16LeBase64(chunk), mimeType: `audio/pcm;rate=${LIVE_INPUT_SAMPLE_RATE}` },
          });
        });
      };

      const secret = capturedSecret;
      setIssuerSecret("");
      resources.setupTimer = window.setTimeout(() => resources.fetchAbort?.abort(), CONNECT_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch("/api/voice/token", {
          ...buildLiveTokenRequest(configuration, secret),
          signal: resources.fetchAbort?.signal,
        });
      } finally {
        if (resources.setupTimer !== undefined) window.clearTimeout(resources.setupTimer);
        resources.setupTimer = undefined;
      }
      if (runId !== generationRef.current) { release(resources); return; }
      const body = await response.json() as unknown;
      if (!response.ok) throw new Error("Token request failed.");
      const token = parseEphemeralLiveToken(body, publicConfig.model);
      const remainingTokenMs = Date.parse(token.expireTime) - Date.now() - 5_000;
      const availableSessionMs = Math.min(MAX_SESSION_MS, remainingTokenMs);
      if (Date.parse(token.newSessionExpireTime) - Date.now() <= CONNECT_TIMEOUT_MS + 5_000 || availableSessionMs < 30_000) {
        throw new TypeError("Invalid token response.");
      }
      sessionLimitRef.current = availableSessionMs;
      setSessionLimitMs(availableSessionMs);

      setState("connecting");
      let resolveSetup!: () => void;
      let rejectSetup!: (error: Error) => void;
      const setupReady = new Promise<void>((resolve, reject) => { resolveSetup = resolve; rejectSetup = reject; });
      resources.setupTimer = window.setTimeout(() => {
        resources.connectAbort?.abort();
        rejectSetup(new DOMException("Setup timed out", "TimeoutError"));
      }, CONNECT_TIMEOUT_MS);
      const genAI = new GoogleGenAI({
        apiKey: token.token,
        httpOptions: { apiVersion: GEMINI_LIVE_API_VERSION },
      });
      resources.connectAbort = new AbortController();
      const sessionPromise = genAI.live.connect({
        model: token.model,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          sessionResumption: {},
          abortSignal: resources.connectAbort.signal,
        },
        callbacks: {
          onmessage: (message) => {
            try {
            const parsed = parseLiveServerMessage(message);
            if (parsed.setupComplete) resolveSetup();
            if (parsed.goAway) {
              finishSession("error", "Gemini is closing this Live connection. Your microphone has been released; use Browser Practice or start a new session.");
              return;
            }
            const liveResources = resourcesRef.current;
            if (!liveResources || liveResources !== resources || liveResources.disposed) return;
            if (parsed.coachText || parsed.audioParts.length || parsed.waitingForInput || parsed.turnComplete) {
              if (liveResources.responseTimer !== undefined) window.clearTimeout(liveResources.responseTimer);
              liveResources.responseTimer = undefined;
            }

            if (parsed.interrupted) {
              stopPlayback(liveResources, liveResources.context?.currentTime ?? 0);
              setState("listening");
              setManualEndRequested(false);
              audioSendEnabledRef.current = true;
            }
            const reduction = advanceLiveTurn(turnRef.current, parsed, randomId);
            turnRef.current = reduction.state;
            setLearnerDraft(reduction.state.learnerDraft);
            for (const entry of reduction.learnerEntriesToCommit) {
              commitLearnerEntry(entry.id, entry.text, entry.completion);
            }
            if (reduction.learnerEntryToAmend) {
              amendLearnerEntry(reduction.learnerEntryToAmend.id, reduction.learnerEntryToAmend.appendText);
            }
            for (const coachText of reduction.coachMessagesToCommit) {
              commitCoachMessage(coachText);
            }
            if (parsed.audioParts.length) {
              outputIsGeneratingRef.current = true;
              setState("speaking");
              for (const part of parsed.audioParts) appendAudio(liveResources, part.data, part.mimeType);
            }
            if (parsed.generationComplete || parsed.turnComplete) {
              outputIsGeneratingRef.current = false;
              if (!liveResources.playbackSources.size) setState("listening");
              if (parsed.turnComplete) {
                setManualEndRequested(false);
                audioSendEnabledRef.current = true;
              }
            }
            if (parsed.waitingForInput) {
              setState("listening");
              audioSendEnabledRef.current = true;
            }
            } catch (error) {
              if (runId === generationRef.current) finishSession("error", sanitizedLiveError(error));
            }
          },
          onerror: (event) => {
            if (runId === generationRef.current) finishSession("error", sanitizedLiveError(event));
          },
          onclose: () => {
            if (runId === generationRef.current && resourcesRef.current === resources && stateRef.current !== "finishing") {
              finishSession("error", "Gemini closed the Live connection. Use Browser Practice or start a new session.");
            }
          },
        },
      });
      resources.session = await sessionPromise;
      if (runId !== generationRef.current) { release(resources); return; }
      await setupReady;
      if (resources.setupTimer !== undefined) window.clearTimeout(resources.setupTimer);
      if (runId !== generationRef.current) { release(resources); return; }

      resources.session.sendClientContent({
        turns: [{
          role: "user",
          parts: [{ text: "Start the practice now. Briefly introduce the scenario in one sentence, then ask the starting question. Wait for the learner to answer in their own words." }],
        }],
        turnComplete: true,
      });
      audioSendEnabledRef.current = true;
      sessionStartedAtRef.current = Date.now();
      setState("speaking");
      armResponseTimeout(resources);
      resources.timer = window.setInterval(() => {
        const elapsed = Date.now() - (sessionStartedAtRef.current ?? Date.now());
        setElapsedMs(elapsed);
        if (elapsed >= sessionLimitRef.current) finishSession("completed");
      }, 500);
    } catch (error) {
      if (runId !== generationRef.current) { release(resources); return; }
      const message = error instanceof TypeError && error.message === "Invalid token response."
        ? "The local token endpoint returned an invalid or expired response. Check its settings and try again."
        : error instanceof Error && error.message === "Token request failed."
          ? "The local token endpoint could not issue a session. Check local configuration, then use Browser Practice if it remains unavailable."
          : sanitizedLiveError(error);
      finishSession("error", message);
    }
  }

  function doneSpeaking(): void {
    const resources = resourcesRef.current;
    if (!resources?.session || !audioSendEnabledRef.current) return;
    const remainder = chunkBufferRef.current?.drain();
    if (remainder?.length) resources.session.sendRealtimeInput({
      audio: { data: encodePcm16LeBase64(remainder), mimeType: `audio/pcm;rate=${LIVE_INPUT_SAMPLE_RATE}` },
    });
    resources.session.sendRealtimeInput({ audioStreamEnd: true });
    audioSendEnabledRef.current = false;
    if (resources.context) resamplerRef.current = new StreamingLinearResampler(resources.context.sampleRate, LIVE_INPUT_SAMPLE_RATE);
    chunkBufferRef.current = new AudioChunkBuffer(Math.round(LIVE_INPUT_SAMPLE_RATE * LIVE_INPUT_CHUNK_MS / 1000));
    armResponseTimeout(resources, 30_000);
    setManualEndRequested(true);
    setNotice("Sent the end-of-speech signal. The coach will respond when the current turn is complete.");
  }

  function stopEarly(): void {
    finishSession("completed");
  }

  function cancelConnection(): void {
    generationRef.current += 1;
    finishSession("cancelled");
  }

  function correctTranscript(id: string, text: string): void {
    setTranscripts((current) => current.map((entry) => entry.id === id
      ? { ...entry, text, corrected: true }
      : entry));
  }

  function startAnother(): void {
    resetSessionState(true);
  }

  const analytics = analyzePracticeSession({
    transcripts,
    aggregateListeningDurationMs: null,
    actualSessionDurationMs: ["completed", "cancelled", "error"].includes(state) ? elapsedMs : null,
  });
  const canStart = configState === "ready" && publicConfig?.tokenIssuanceConfigured === true && consentGiven && Boolean(issuerSecret.trim()) && ["idle", "error", "cancelled"].includes(state);
  const activeSession = ["requesting-permission", "connecting", "listening", "speaking", "finishing"].includes(state);

  return (
    <section aria-labelledby="gemini-live-title" className="gemini-live">
      <header className="gemini-live__header">
        <div>
          <p className="eyebrow">Optional Gemini Live conversation</p>
          <h2 id="gemini-live-title">Practice with a real-time AI coach</h2>
          <p>The coach asks one scenario question at a time. It does not score your accent, identity, confidence or intelligence.</p>
        </div>
        <span className={`gemini-live__status gemini-live__status--${state}`} aria-live="polite">{state.replaceAll("-", " ")}</span>
      </header>

      {state === "completed" ? (
        <section aria-labelledby="gemini-live-review-title" className="gemini-live__review">
          <p className="eyebrow">Gemini Live session review</p>
          <h3 id="gemini-live-review-title">Practice complete</h3>
          <p className="gemini-live__disclosure">Transcript text is generated by Gemini and may omit or misrecognize words. Counts below use the original finalized learner transcription only; they are not speech-quality scores.</p>
          <div className="gemini-live__metrics">
            <div><span>Finalized learner words</span><strong>{analytics.recognizedWordCount ?? "Unavailable"}</strong></div>
            <div><span>Recognized fillers</span><strong>{analytics.recognizedFillerCount ?? "Unavailable"}</strong></div>
            <div><span>Speaking pace</span><strong>Unavailable</strong><small>No reliable learner speaking duration is measured.</small></div>
            <div><span>Completed learner responses</span><strong>{analytics.completedSpeechResponseCount}</strong><small>{analytics.incompleteResponseCount} incomplete</small></div>
            <div><span>Session duration</span><strong>{Math.floor(elapsedMs / 60_000)}:{Math.floor((elapsedMs % 60_000) / 1_000).toString().padStart(2, "0")}</strong><small>Includes coach playback and pauses.</small></div>
          </div>
          {transcripts.map((entry, index) => (
            <article className="gemini-live__response" key={entry.id}>
              <div><strong>Learner response {index + 1}</strong><span>{entry.completion === "completed" ? "Finalized by Gemini" : "Incomplete"}</span></div>
              <p className="gemini-live__original"><strong>Original Gemini transcription:</strong> {entry.originalText || "No finalized words were transcribed."}</p>
              <label htmlFor={`gemini-transcript-${entry.id}`}>Review or correct this transcript</label>
              <textarea id={`gemini-transcript-${entry.id}`} rows={3} value={entry.text} onChange={(event) => correctTranscript(entry.id, event.currentTarget.value)} />
              {entry.corrected ? <small>Corrections are for review and do not change the counts above.</small> : null}
            </article>
          ))}
          <PersonalizedFeedbackPanel
            analytics={analytics}
            attempt={{ kind: "baseline", number: 1, baselineSessionId: liveSessionId }}
            coachQuestions={extractLiveCoachQuestions(messages)}
            configuration={configuration}
            practiceMode="gemini-live"
            scenario={scenario}
            sessionId={liveSessionId}
            transcripts={transcripts}
          />
          <div className="gemini-live__actions">
            <button className="button button--primary" onClick={startAnother} type="button">Start another Live session</button>
            <button className="button button--outline" onClick={onSwitchToBrowser} type="button">Switch to Browser Practice</button>
          </div>
        </section>
      ) : (
        <>
          <div className="gemini-live__privacy" role="note">
            <h3>Before you start</h3>
            <ul>
              <li>Your microphone audio is streamed to Google while the session is active, and the conversation is processed by Gemini.</li>
              <li>Google may use content from its free service tier to improve its products. Avoid confidential, identifying or sensitive details.</li>
              <li>SpeakMate does not save raw audio. Conversation and transcripts remain in page memory and are cleared when you leave this studio.</li>
              <li>You can stop the microphone or finish at any time. Browser Practice remains available without Gemini credentials.</li>
            </ul>
          </div>

          {configState === "loading" ? <p className="gemini-live__notice" role="status">Checking whether local Gemini Live is configured…</p> : null}
          {configState === "unavailable" ? <p className="gemini-live__error" role="alert">Local Gemini configuration could not be checked. Use Browser Practice or retry after reloading.</p> : null}
          {configState === "ready" && shouldOfferCredentialFreeFallback(publicConfig ?? undefined) ? (
            <div className="gemini-live__fallback" role="status">
              <p>{publicConfig?.apiKeyConfigured === false ? "Gemini API key not set. The keyless Browser Practice path is ready." : "Gemini Live token issuance is unavailable. The keyless Browser Practice path is ready."}</p>
              <button className="button button--outline" onClick={onSwitchToBrowser} type="button">Switch to Browser Practice</button>
            </div>
          ) : null}

          {publicConfig?.tokenIssuanceConfigured ? (
            <>
              <p className="gemini-live__configuration">Maximum local session: 8 minutes or the remaining token lifetime, whichever comes first.</p>
              <label className="gemini-live__secret-label" htmlFor="local-token-issuer-secret">Local token issuer secret</label>
              <input
                autoComplete="off"
                id="local-token-issuer-secret"
                onChange={(event) => setIssuerSecret(event.currentTarget.value)}
                placeholder="Enter the local bearer secret"
                type="password"
                value={issuerSecret}
              />
              <p className="gemini-live__small-note">This masked value is used only for the local token request and is cleared before the Gemini connection begins. It is not saved in browser storage or included in the session.</p>
              <label className="gemini-live__consent">
                <input checked={consentGiven} onChange={(event) => setConsentGiven(event.currentTarget.checked)} type="checkbox" />
                <span>I understand that my microphone audio and conversation will be sent to Google for this Gemini Live session.</span>
              </label>
              <div className="gemini-live__actions">
                {activeSession ? (
                  <>
                    <button className="button button--outline" onClick={cancelConnection} type="button">Stop and release microphone</button>
                    {state === "listening" && !manualEndRequested ? <button className="button button--primary" onClick={doneSpeaking} type="button">Done speaking</button> : null}
                    {state === "listening" || state === "speaking" ? <button className="button button--text" onClick={stopEarly} type="button">Finish session</button> : null}
                  </>
                ) : (
                  <button className="button button--primary" disabled={!canStart} onClick={() => void startSession()} type="button">
                    <Icon className="icon" name="mic" /> Start Gemini Live practice
                  </button>
                )}
                <button className="button button--outline" onClick={onSwitchToBrowser} type="button">Use Browser Practice</button>
              </div>
            </>
          ) : null}

          {errorMessage ? <p className="gemini-live__error" role="alert">{errorMessage}</p> : null}
          {notice ? <p className="gemini-live__notice" role="status">{notice}</p> : null}
          <p className="gemini-live__timer" aria-live="off">
            Microphone: {state === "requesting-permission" ? "waiting for permission" : activeSession ? "active" : "off"}
            {activeSession ? <> · Session elapsed: {Math.floor(elapsedMs / 60_000)}:{Math.floor((elapsedMs % 60_000) / 1_000).toString().padStart(2, "0")} / {Math.floor(sessionLimitMs / 60_000)}:{Math.floor((sessionLimitMs % 60_000) / 1_000).toString().padStart(2, "0")}</> : null}
          </p>
          {messages.length || learnerDraft ? (
            <section aria-label="Live conversation transcript" className="gemini-live__conversation">
              <h3>Conversation transcript</h3>
              <p className="gemini-live__small-note">Coach text and learner transcription are displayed separately. Review the learner’s finalized transcript after the session.</p>
              {messages.map((message) => (
                <article className={`gemini-live__message gemini-live__message--${message.role}`} key={message.id}>
                  <strong>{message.role === "learner" ? "Your words · Gemini transcription" : "Gemini coach"}</strong>
                  <p>{message.text}</p>
                </article>
              ))}
              {learnerDraft ? <p className="gemini-live__draft" aria-live="polite"><strong>Your words · live transcription</strong>{learnerDraft}</p> : null}
            </section>
          ) : null}
        </>
      )}
    </section>
  );
}
