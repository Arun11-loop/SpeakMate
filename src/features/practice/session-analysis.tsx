"use client";

import { Icon } from "../../components/icon";
import { PersonalizedFeedbackPanel } from "../feedback/personalized-feedback-panel";
import type { PracticeConfiguration, PracticeScenario } from "./scenarios";
import { selectRuleBasedSuggestion, type PracticeSessionResult } from "./session-analytics";
import type { TranscriptEntry } from "./transcript";
import type { VoiceSessionState } from "./session-machine";

function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null || !Number.isFinite(milliseconds) || milliseconds < 0) return "Unavailable";
  const seconds = milliseconds / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} sec`;
  return `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60).toString().padStart(2, "0")} sec`;
}

function metricValue(value: number | null, suffix = ""): string {
  return value === null || !Number.isFinite(value) ? "Unavailable" : `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value)}${suffix}`;
}

function completionLabel(completion: TranscriptEntry["completion"]): string {
  return completion === "completed" ? "Completed response" : "Incomplete response";
}

function responseAvailabilityNote(response: PracticeSessionResult["analytics"]["responses"][number]): string | null {
  if (response.source === "typed") return "Typed text is kept for review and excluded from speech measurements.";
  if (response.recognizedWordCount === null) return "No original finalized browser-recognized text is available for speech counts.";
  if (response.listeningDurationMs === null) return "The browser listening duration for this response is unavailable or invalid.";
  if (response.completion === "incomplete") return "Pace is unavailable because this response was not completed.";
  if (response.recognizedWordCount < 3) return "Pace is unavailable with fewer than 3 recognized words.";
  if (response.listeningDurationMs < 1_000) return "Pace is unavailable with less than 1 second of measured listening.";
  return null;
}

export function SessionAnalysis({
  scenario,
  configuration,
  result,
  transcripts,
  priorAttemptCount,
  onEditTranscript,
  onStartAnotherSession,
}: {
  scenario: PracticeScenario;
  configuration?: PracticeConfiguration;
  result: PracticeSessionResult;
  transcripts: readonly TranscriptEntry[];
  priorAttemptCount: number;
  onEditTranscript: (id: string, text: string) => void;
  onStartAnotherSession: () => void;
}) {
  const { analytics } = result;
  const resolvedConfiguration: PracticeConfiguration = configuration ?? {
    scenarioId: scenario.id,
    difficulty: "assisted",
    language: "english",
  };
  const suggestion = selectRuleBasedSuggestion(analytics);
  const priorLabel = result.attempt.kind === "baseline"
    ? "Baseline attempt"
    : `Retry ${result.attempt.number}`;

  return (
    <section aria-labelledby="session-analysis-title" className="session-analysis" id="session-analysis">
      <header className="session-analysis__header">
        <div>
          <p className="eyebrow">Post-session review · {priorLabel}</p>
          <h2 id="session-analysis-title">Practice Complete</h2>
          <p className="session-analysis__summary">
            Your practice review ·{" "}
            {analytics.completedResponseCount} completed {analytics.completedResponseCount === 1 ? "response" : "responses"}
            {analytics.incompleteResponseCount > 0 ? ` · ${analytics.incompleteResponseCount} incomplete` : ""}
            {analytics.typedResponseCount > 0 ? ` · ${analytics.typedResponseCount} typed` : ""}
          </p>
        </div>
        <div className="session-analysis__duration">
          <span>Actual session</span>
          <strong>{formatDuration(analytics.actualSessionDurationMs)}</strong>
          <small>Suggested practice: {scenario.durationMinutes} min</small>
        </div>
        <a className="button button--outline session-analysis__view-button" href="#session-analysis-content">
          View My Analysis <Icon className="icon" name="arrow-up-right" />
        </a>
      </header>

      <div className="session-analysis__metrics" aria-label="Session measurements" id="session-analysis-content">
        <article className="analysis-metric">
          <span>Recognized words</span>
          <strong>{metricValue(analytics.recognizedWordCount)}</strong>
          <small>Original recognition only; finalized text from incomplete turns is included</small>
        </article>
        <article className="analysis-metric analysis-metric--violet">
          <span>Estimated speaking pace</span>
          <strong>{metricValue(analytics.estimatedSpeakingPaceWpm, " WPM")}</strong>
          <small>Estimated from completed speech; requires at least 3 words and 1 second</small>
        </article>
        <article className="analysis-metric analysis-metric--teal">
          <span>Recognized fillers</span>
          <strong>{metricValue(analytics.recognizedFillerCount)}</strong>
          <small>Original recognition only; potential phrases are separate</small>
        </article>
        <article className="analysis-metric">
          <span>Aggregate listening</span>
          <strong>{formatDuration(analytics.aggregateListeningDurationMs)}</strong>
          <small>Unavailable if session and response timings do not reconcile</small>
        </article>
      </div>

      {analytics.recognizedWordCount === null || analytics.recognizedWordCount === 0 ? (
        <section aria-labelledby="analysis-unavailable-title" className="analysis-unavailable-panel" role="status">
          <h3 id="analysis-unavailable-title">Speech analysis unavailable</h3>
          <p>No finalized browser-recognized speech is available for word, filler, or pace analysis. Typed responses and transcript corrections remain reviewable, but they are not counted as recognized speech.</p>
        </section>
      ) : null}

      <div className="session-analysis__split">
        <section aria-labelledby="filler-breakdown-title" className="analysis-panel">
          <p className="eyebrow">Recognition detail</p>
          <h3 id="filler-breakdown-title">Filler frequency</h3>
          <div className="analysis-panel__rows">
            <div><span>Definite filler words</span><strong>{metricValue(analytics.recognizedFillerCount)}</strong></div>
            <div><span>Per 100 recognized words</span><strong>{metricValue(analytics.fillerOccurrencesPer100Words)}</strong></div>
            <div><span>Potential “you know” phrases</span><strong>{metricValue(analytics.potentialFillerPhraseCount)}</strong></div>
          </div>
          <p className="analysis-panel__note">“You know” is shown as a potential filler because it can also carry meaning in a sentence.</p>
        </section>

        <section aria-labelledby="listening-breakdown-title" className="analysis-panel">
          <p className="eyebrow">Measured time</p>
          <h3 id="listening-breakdown-title">Listening breakdown</h3>
          <div className="analysis-panel__rows">
            <div><span>Completed spoken responses</span><strong>{formatDuration(analytics.completedResponseListeningDurationMs)}</strong></div>
            <div><span>Unfinished or unassigned</span><strong>{formatDuration(analytics.unfinishedOrDiscardedListeningDurationMs)}</strong></div>
            <div><span>Completed responses</span><strong>{analytics.completedResponseCount}</strong></div>
          </div>
          <p className="analysis-panel__note">Typed responses are included in the response count and excluded from speech measurements.</p>
        </section>
      </div>

      <section aria-labelledby="response-analysis-title" className="analysis-panel analysis-responses">
        <div className="analysis-panel__heading">
          <div>
            <p className="eyebrow">Turn-by-turn</p>
            <h3 id="response-analysis-title">Response analysis</h3>
          </div>
          <span>{analytics.spokenResponseCount} spoken · {analytics.typedResponseCount} typed</span>
        </div>
        {analytics.responses.length === 0 ? (
          <p className="analysis-unavailable">No response transcript was available to analyze. Try voice or typed practice in another session.</p>
        ) : (
          <div className="analysis-response-list">
            {analytics.responses.map((response, index) => {
              const transcript = transcripts.find((entry) => entry.id === response.responseId)
                ?? result.transcripts.find((entry) => entry.id === response.responseId);
              if (!transcript) return null;
              return (
                <article className="analysis-response" key={response.responseId}>
                  <div className="analysis-response__heading">
                    <div>
                      <span className="analysis-response__index">Response {index + 1} · prompt {response.promptIndex + 1}</span>
                      <p>{transcript.prompt}</p>
                    </div>
                    <span className={`analysis-response__status${response.completion === "incomplete" ? " analysis-response__status--incomplete" : ""}`}>
                      {completionLabel(response.completion)}
                    </span>
                  </div>

                  {response.source === "speech" ? (
                    <>
                      <div className="analysis-response__metrics">
                        <span>{metricValue(response.recognizedWordCount)} recognized words</span>
                        <span>{metricValue(response.estimatedSpeakingPaceWpm, " WPM")} estimated pace</span>
                        <span>{formatDuration(response.listeningDurationMs)} listening</span>
                        <span>{metricValue(response.recognizedFillerCount)} definite fillers</span>
                        <span>{metricValue(response.fillerOccurrencesPer100Words)} definite fillers / 100 words</span>
                        <span>{metricValue(response.potentialFillerPhraseCount)} potential phrases</span>
                      </div>
                      {responseAvailabilityNote(response) ? <p className="analysis-unavailable">{responseAvailabilityNote(response)}</p> : null}
                      {transcript.originalText !== undefined ? (
                        <p className="analysis-response__original"><strong>Original recognition</strong>{transcript.originalText || "No finalized words were recognized."}</p>
                      ) : (
                        <p className="analysis-unavailable">Original recognized text is unavailable; speech measures are not calculated from a correction.</p>
                      )}
                      <label className="analysis-response__edit-label" htmlFor={`analysis-transcript-${transcript.id}`}>
                        {transcript.corrected ? "Corrected transcript · review only" : "Review or correct the transcript"}
                      </label>
                      <textarea
                        aria-label={`Review transcript for response ${index + 1}`}
                        id={`analysis-transcript-${transcript.id}`}
                        onChange={(event) => onEditTranscript(transcript.id, event.currentTarget.value)}
                        rows={Math.max(2, Math.min(6, Math.ceil(transcript.text.length / 74)))}
                        value={transcript.text}
                      />
                      {transcript.corrected ? <small className="analysis-response__correction-note">Corrections are not used for the measurements above.</small> : null}
                    </>
                  ) : (
                    <div className="analysis-response__typed">
                      <span>Typed response · excluded from speech measurements</span>
                      <p>{transcript.text}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="suggestion-title" className="analysis-suggestion">
        <span className="analysis-suggestion__icon"><Icon name="spark" /></span>
        <div>
          <p className="eyebrow">Rule-based suggestion · not generative AI</p>
          <h3 id="suggestion-title">{suggestion.title}</h3>
          <p className="analysis-suggestion__evidence">{suggestion.evidence}</p>
          <p>{suggestion.action}</p>
        </div>
      </section>

      <PersonalizedFeedbackPanel
        analytics={analytics}
        attempt={result.attempt}
        configuration={resolvedConfiguration}
        practiceMode="browser"
        scenario={scenario}
        sessionId={result.id}
        transcripts={transcripts}
      />

      <details className="analysis-methodology">
        <summary>How these measurements work</summary>
        <div>
          <p>Word and filler counts use the browser’s original finalized transcript. Your corrections are kept for review and do not change those measurements. Typed responses are excluded; overall counts can include finalized text from an incomplete response.</p>
          <p>Speaking pace is an estimate: recognized words are divided by measured listening time, which can include silence. Individual pace is unavailable below 3 recognized words, below 1 second of listening, or for an incomplete response. Overall pace uses completed spoken responses with enough data.</p>
          <p>The rule-based coach uses completed spoken responses only, needs 15 recognized words before offering pace or filler-frequency feedback, uses 5 definite fillers per 100 words for a pause suggestion, and uses over 180 WPM as a prompt to review pace. These are prototype triggers, not targets or a universal ideal speaking rate.</p>
          <p>Definite fillers are exact recognized words such as “um”, “uh” and “erm”. “You know” is listed separately as a potential phrase. Browser recognition can omit fillers or misrecognize words; these counts are not a complete record of what was spoken.</p>
          <p>Listening time measures active browser recognition. Coach prompt playback, pauses, and typed responses are excluded. Unfinished or unassigned listening is reported separately. No accent, pronunciation, emotion, confidence, intelligence, or communication score is inferred.</p>
        </div>
      </details>

      <div className="session-analysis__footer">
        <p>{priorAttemptCount > 0
          ? `${priorAttemptCount} earlier ${priorAttemptCount === 1 ? "attempt is" : "attempts are"} held in memory on this page. Attempt comparison is not implemented yet.`
          : "This baseline result is held in memory on this page. Future retry comparison is not implemented yet."}</p>
        <button className="button button--primary" onClick={onStartAnotherSession} type="button">
          Start another practice session <Icon className="icon" name="arrow-up-right" />
        </button>
      </div>
    </section>
  );
}

export function CompletedSessionAnalysis({
  sessionState,
  scenario,
  configuration,
  result,
  transcripts,
  priorAttemptCount,
  onEditTranscript,
  onStartAnotherSession,
}: {
  sessionState: VoiceSessionState;
  scenario: PracticeScenario;
  configuration?: PracticeConfiguration;
  result: PracticeSessionResult | null;
  transcripts: readonly TranscriptEntry[];
  priorAttemptCount: number;
  onEditTranscript: (id: string, text: string) => void;
  onStartAnotherSession: () => void;
}) {
  if (sessionState !== "closing" && sessionState !== "completed") return null;
  if (!result) {
    return (
      <section aria-labelledby="session-result-pending-title" className="session-analysis" id="session-analysis" role="status">
        <header className="session-analysis__header">
          <div>
            <p className="eyebrow">Session finished</p>
            <h2 id="session-result-pending-title">Practice Complete</h2>
            <p className="session-analysis__summary">Analysis is being prepared from this session’s recorded responses.</p>
          </div>
        </header>
        <p className="analysis-unavailable">No measurements are shown until a session result is available.</p>
      </section>
    );
  }

  return (
    <SessionAnalysis
      configuration={configuration}
      onEditTranscript={onEditTranscript}
      onStartAnotherSession={onStartAnotherSession}
      priorAttemptCount={priorAttemptCount}
      result={result}
      scenario={scenario}
      transcripts={transcripts}
    />
  );
}
