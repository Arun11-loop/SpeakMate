"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "../../components/icon";
import { VoiceOrb } from "../../components/voice-orb";
import {
  configurationToSearchParams,
  difficultyOptions,
  technicalAudienceOptions,
  type LanguagePreference,
  type PracticeConfiguration,
  type PracticeScenario,
} from "./scenarios";
import { useVoicePractice } from "./use-voice-practice";
import { CompletedSessionAnalysis } from "./session-analysis";
import type { VoiceSessionState } from "./session-machine";
import { SupportCues } from "../coaching/support-cues";
import { GeminiLivePractice } from "./live/gemini-live-practice";

const stateCopy: Record<VoiceSessionState, string> = {
  idle: "Ready. Choose voice practice or the typed alternative.",
  "requesting-permission": "Waiting for your browser’s microphone permission.",
  listening: "Listening for your response with browser speech recognition.",
  processing: "Waiting for the browser to finalize this response.",
  speaking: "The browser is speaking the prompt. Recognition is stopped during prompt playback.",
  closing: "Your practice is complete. A short closing message is playing.",
  paused: "Paused. Your response and listening time are kept; resume or mark it complete.",
  completed: "Practice finished. Review or correct your responses below.",
  error: "Voice practice stopped. Review the message and retry or switch to typing.",
  typing: "Typed response mode. No microphone is active.",
};

function formatClock(milliseconds: number): string {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function formatListeningTime(milliseconds: number): string {
  const seconds = milliseconds / 1000;
  return seconds < 60 ? `${seconds.toFixed(1)} sec` : `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} sec`;
}

type PracticeMode = "browser" | "gemini-live";

function languagePreferenceLabel(language: LanguagePreference, mode: PracticeMode): string {
  if (language === "english") return mode === "browser"
    ? "English · speech set to en-IN"
    : "English · Gemini Live guided toward conversational Indian English unless you switch languages.";
  return mode === "browser"
    ? "English with Kannada assistance · browser support not implemented. Speech is set to en-IN."
    : "English with optional Kannada scaffolding on request · Gemini Live guidance only; language accuracy varies.";
}

function supportPreferenceNote(difficulty: PracticeConfiguration["difficulty"], mode: PracticeMode): string {
  const support = difficultyOptions.find((item) => item.id === difficulty);
  if (!support) return "";
  return mode === "browser"
    ? `${support.support} Browser Practice displays level-specific cues and an optional rescue hint.`
    : `${support.support} Passed as guidance to the Gemini Live coach; adaptive cue depth is not enforced programmatically.`;
}

export function VoiceStudio({
  scenario,
  configuration,
  initialMode = "browser",
}: {
  scenario: PracticeScenario;
  configuration: PracticeConfiguration;
  initialMode?: PracticeMode;
}) {
  const practice = useVoicePractice(scenario);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>(initialMode);
  const [liveEpoch, setLiveEpoch] = useState(0);
  const [showPermissionDetails, setShowPermissionDetails] = useState(false);
  const analysisRef = useRef<HTMLDivElement>(null);
  const params = configurationToSearchParams(configuration);
  const support = difficultyOptions.find((item) => item.id === configuration.difficulty);
  const audience = configuration.technicalAudience
    ? technicalAudienceOptions.find((item) => item.id === configuration.technicalAudience)
    : undefined;
  const canStartVoice = practice.capabilitiesChecked && practice.capabilities.recognition && practice.capabilities.microphonePermission;
  const canPause = ["listening", "speaking", "typing"].includes(practice.sessionState);
  const canRepeat = ["listening", "paused", "speaking", "typing"].includes(practice.sessionState);
  const canFinish = practice.mode !== null && !["idle", "completed", "closing"].includes(practice.sessionState);
  const canMarkVoiceResponseDone = practice.mode === "voice" && ["listening", "paused", "error"].includes(practice.sessionState);

  useEffect(() => {
    if (!practice.sessionResult || !analysisRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      analysisRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [practice.sessionResult]);

  function submitTypedResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    practice.submitTypedResponse();
  }

  function switchPracticeMode(nextMode: PracticeMode) {
    if (nextMode === practiceMode) return;
    if (practiceMode === "browser") practice.startAnotherSession();
    if (practiceMode === "gemini-live") setLiveEpoch((epoch) => epoch + 1);
    setShowPermissionDetails(false);
    setPracticeMode(nextMode);
  }

  return (
    <section aria-labelledby="studio-title" className="voice-studio">
      <div className="voice-studio__header">
        <div>
          <p className="eyebrow">
            {practiceMode === "gemini-live"
              ? "Gemini Live conversation · optional generative AI"
              : "Scripted browser practice · no generative AI"}
          </p>
          <h1 id="studio-title">{scenario.title}{" "}<span>Studio</span></h1>
          <p className="voice-studio__objective">{scenario.objective}</p>
        </div>
        <Link className="studio-edit-link" href={`/practice?${params.toString()}`}>
          <Icon name="chevron-right" /> Edit setup
        </Link>
      </div>

      <div className="voice-studio__configuration" aria-label="Selected practice configuration">
        <div className="voice-studio__config-card">
          <span className="voice-studio__config-label">Suggested practice duration</span>
          <strong className="voice-studio__config-value">{scenario.durationMinutes} min</strong>
          <p className="voice-studio__config-note">Suggested pacing for this scenario; you can finish anytime.</p>
        </div>
        <div className="voice-studio__config-card voice-studio__support-setting">
          <span className="voice-studio__config-label">Support preference</span>
          <strong className="voice-studio__config-value">{support?.label}</strong>
          <p className="voice-studio__config-note">{supportPreferenceNote(configuration.difficulty, practiceMode)}</p>
        </div>
        <div className="voice-studio__config-card">
          <span className="voice-studio__config-label">Language</span>
          <strong className="voice-studio__config-value">
            {configuration.language === "english" ? "English" : "English with Kannada assistance"}
          </strong>
          <p className="voice-studio__config-note">{languagePreferenceLabel(configuration.language, practiceMode)}</p>
        </div>
        {audience ? (
          <div className="voice-studio__config-card">
            <span className="voice-studio__config-label">Audience</span>
            <strong className="voice-studio__config-value">{audience.label}</strong>
            <p className="voice-studio__config-note">{audience.description}</p>
          </div>
        ) : null}
      </div>

      <div className="voice-studio__mode-selector" role="group" aria-label="Choose practice mode">
        <button
          aria-pressed={practiceMode === "browser"}
          className={`voice-studio__mode-option${practiceMode === "browser" ? " voice-studio__mode-option--selected" : ""}`}
          onClick={() => switchPracticeMode("browser")}
          type="button"
        >
          <strong>Browser Practice — credential-free fallback</strong>
          <span>Credential-free speech and typed fallback</span>
        </button>
        <button
          aria-pressed={practiceMode === "gemini-live"}
          className={`voice-studio__mode-option${practiceMode === "gemini-live" ? " voice-studio__mode-option--selected" : ""}`}
          onClick={() => switchPracticeMode("gemini-live")}
          type="button"
        >
          <strong>Gemini Live AI Coach</strong>
          <span>Optional real-time conversation with explicit consent</span>
        </button>
      </div>

      <div hidden={practiceMode !== "gemini-live"}>
        <GeminiLivePractice
          key={`${params.toString()}|${liveEpoch}`}
          active={practiceMode === "gemini-live"}
          configuration={configuration}
          onSwitchToBrowser={() => switchPracticeMode("browser")}
          scenario={scenario}
        />
      </div>

      <div hidden={practiceMode !== "browser"}>
      <div className="voice-studio__privacy" role="note">
        <Icon name="mic" />
        <p>
          Starting voice practice requests microphone permission. Browser speech recognition may send audio to an external speech service; whether processing is local depends on your browser. SpeakMate does not save audio. Transcripts stay in this page session and are cleared when you leave.
        </p>
        <button
          aria-expanded={showPermissionDetails}
          className="privacy-details-toggle"
          onClick={() => setShowPermissionDetails((shown) => !shown)}
          type="button"
        >
          {showPermissionDetails ? "Hide details" : "How voice works"}
        </button>
        {showPermissionDetails ? (
          <p className="voice-studio__privacy-details">
            SpeakMate briefly requests browser microphone access after you choose Start, then stops the permission-check stream. Browser speech recognition handles live listening. The app only keeps recognized text in memory; it does not record or upload an audio file.
          </p>
        ) : null}
      </div>

      {practice.sessionResult || ["closing", "completed"].includes(practice.sessionState) ? (
        <div className="session-analysis-anchor" ref={analysisRef}>
          <CompletedSessionAnalysis
            configuration={configuration}
            onEditTranscript={practice.editTranscript}
            onStartAnotherSession={practice.startAnotherSession}
            priorAttemptCount={practice.sessionResults.filter((result) => result.scenarioId === scenario.id && result.id !== practice.sessionResult?.id).length}
            result={practice.sessionResult}
            scenario={scenario}
            sessionState={practice.sessionState}
            transcripts={practice.transcripts}
          />
        </div>
      ) : <div className="voice-studio__grid">
        <section aria-labelledby="current-prompt-title" className="current-prompt-card">
          <div className="current-prompt-card__meta">
            <span className="eyebrow">Prompt {practice.promptIndex + 1} of {practice.promptCount}</span>
            <span className="duration-pill">{scenario.focus}</span>
          </div>
          <h2 id="current-prompt-title">Your prompt</h2>
          <p>{practice.activePrompt}</p>
          <span className="current-prompt-card__note">A scripted scenario prompt. The next prompt does not depend on your answer.</span>
          <SupportCues key={`${practice.promptIndex}:${practice.activePrompt}`} scenario={scenario.id} difficulty={configuration.difficulty} />
        </section>

        <section aria-label="Live practice controls" className="voice-console">
          <VoiceOrb sessionState={practice.sessionState} variant="studio" />
          <div className="voice-session-metrics">
            <div><span>Actual session duration</span><strong>{formatClock(practice.sessionElapsedMs)}</strong></div>
            <div><span>Total listening duration</span><strong>{formatListeningTime(practice.listeningDurationMs)}</strong></div>
          </div>
          <p aria-live="polite" className={`voice-state-message voice-state-message--${practice.sessionState}`}>
            <span aria-hidden="true" /> {stateCopy[practice.sessionState]}
          </p>

          {practice.sessionState === "idle" || practice.sessionState === "error" ? (
            <div className="voice-control-stack">
              <button
                className="button button--primary voice-control-button"
                disabled={!canStartVoice}
                onClick={practice.startVoicePractice}
                type="button"
              >
                <Icon className="icon" name="mic" />
                {!practice.capabilitiesChecked ? "Checking browser support…" : canStartVoice ? "Start voice practice" : "Voice recognition unavailable"}
              </button>
              <button className="button button--outline voice-control-button" onClick={practice.startTypedPractice} type="button">
                Use typed practice
              </button>
              {!canStartVoice && practice.capabilitiesChecked ? (
                <p className="voice-support-note">
                  This browser does not expose both Web Speech recognition and microphone permission controls. You can still complete this practice by typing.
                </p>
              ) : null}
            </div>
          ) : null}

          {canMarkVoiceResponseDone || canPause || practice.sessionState === "paused" || canRepeat || canFinish ? (
            <div className="voice-controls">
              {canMarkVoiceResponseDone ? (
                <button
                  className="button button--primary voice-done-button"
                  disabled={["paused", "error"].includes(practice.sessionState) && !practice.canCompleteVoiceResponse}
                  onClick={practice.doneSpeaking}
                  type="button"
                >
                  Done Speaking
                </button>
              ) : null}
              {canPause ? <button className="button button--outline" onClick={practice.pauseSession} type="button">Pause</button> : null}
              {practice.sessionState === "paused" ? <button className="button button--primary" onClick={practice.resumeSession} type="button">Resume</button> : null}
              {canRepeat ? <button className="button button--outline" onClick={practice.repeatCurrentPrompt} type="button">Repeat prompt</button> : null}
              {canFinish ? <button className="button button--text" onClick={practice.finishPractice} type="button">Finish early</button> : null}
            </div>
          ) : null}

          {practice.sessionState === "closing" ? (
            <p aria-live="polite" className="voice-complete-note"><Icon name="spark" /> That’s the end of this practice. Take a moment with your words. You can start another session whenever you’re ready.</p>
          ) : null}

          {practice.sessionState === "completed" ? (
            <div className="voice-completion-panel" role="status">
              <p className="voice-complete-note"><Icon name="check" /> That’s the end of this practice. Take a moment with your words. You can start another session whenever you’re ready.</p>
              <p className="voice-completion-panel__duration">Actual session: {formatClock(practice.sessionElapsedMs)} · Suggested practice: {scenario.durationMinutes} min</p>
              <button className="button button--primary voice-control-button" onClick={practice.startAnotherSession} type="button">
                Start another session <Icon className="icon" name="arrow-up-right" />
              </button>
            </div>
          ) : null}
        </section>

        <div className="voice-practice-column">
          {practice.errorMessage ? <p className="voice-error" role="alert">{practice.errorMessage}</p> : null}
          {practice.notice ? <p className="voice-notice" role="status">{practice.notice}</p> : null}

          {practice.sessionState === "typing" ? (
            <form className="typed-response-form" onSubmit={submitTypedResponse}>
              <label htmlFor="typed-response">Your typed response</label>
              <p id="typed-response-note">Typed text is kept separate from browser-recognized speech and is not counted as measured speech.</p>
              <textarea
                aria-describedby="typed-response-note"
                autoComplete="off"
                id="typed-response"
                onChange={(event) => practice.setDraft(event.currentTarget.value)}
                placeholder="Write your response in your own words…"
                rows={4}
                value={practice.draft}
              />
              <button className="button button--primary" disabled={!practice.draft.trim()} type="submit">
                Save response and continue <Icon className="icon" name="arrow-up-right" />
              </button>
            </form>
          ) : null}

          <section aria-labelledby="transcript-title" className="transcript-panel">
            <div className="transcript-panel__heading">
              <div>
                <p className="eyebrow">Your words</p>
                <h2 id="transcript-title">Transcript</h2>
              </div>
              <span className="transcript-count">{practice.transcripts.length} {practice.transcripts.length === 1 ? "response" : "responses"}</span>
            </div>
            {practice.finalTranscript || practice.interimTranscript ? (
              <div aria-live="polite" aria-atomic="false" className="live-transcript">
                <span className="transcript-source transcript-source--live">Current browser recognition · en-IN</span>
                {practice.finalTranscript ? <p>{practice.finalTranscript}</p> : null}
                {practice.interimTranscript ? <p className="live-transcript__interim">{practice.interimTranscript}</p> : null}
              </div>
            ) : null}
            {practice.transcripts.length === 0 && !practice.finalTranscript && !practice.interimTranscript ? (
              <p className="transcript-empty">Finalized responses will appear here. Recognition errors can be reviewed and corrected before you leave.</p>
            ) : null}
            <div className="transcript-list">
              {practice.transcripts.map((entry, index) => (
                <article className="transcript-entry" key={entry.id}>
                  <div className="transcript-entry__meta">
                    <span>Response {index + 1} · prompt {entry.promptIndex + 1}</span>
                    <span className={`transcript-source${entry.source === "typed" ? " transcript-source--typed" : ""}`}>
                      {entry.source === "speech" ? `Browser speech recognition · en-IN${entry.corrected ? " · corrected" : ""}` : "Typed response · not measured speech"}
                    </span>
                  </div>
                  <p className="transcript-entry__prompt">{entry.prompt}</p>
                  {entry.source === "speech" && entry.corrected && entry.originalText ? (
                    <p className="transcript-original-text">Original recognition: {entry.originalText}</p>
                  ) : null}
                  <label className="transcript-edit-label" htmlFor={`transcript-${entry.id}`}>
                    {entry.source === "speech" ? "Review or correct recognized text" : "Review or edit typed response"}
                  </label>
                  <textarea
                    aria-label={`Edit response to prompt ${entry.promptIndex + 1}`}
                    id={`transcript-${entry.id}`}
                    onChange={(event) => practice.editTranscript(entry.id, event.currentTarget.value)}
                    rows={Math.max(2, Math.min(6, Math.ceil(entry.text.length / 74)))}
                    value={entry.text}
                  />
                  {entry.source === "speech" ? (
                    <span className="transcript-listening-time">Actual listening time for this response: {formatListeningTime(entry.listeningDurationMs)}</span>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>}
      <div className="voice-studio__footer-note">
        <Icon name="spark" />
        <p>Browser Practice uses scripted prompts and browser speech APIs, not generative conversation. Optional post-session Gemini feedback requires consent and local authorization. The Growth Loop uses fixed browser prompts and transparent measurements. Transcripts and analysis stay in page memory and clear when you leave.</p>
      </div>
      </div>
    </section>
  );
}
