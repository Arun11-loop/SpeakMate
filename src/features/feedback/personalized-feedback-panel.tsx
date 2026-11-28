"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import type {
  PracticeConfiguration,
  PracticeScenario,
} from "@/features/practice/scenarios";
import type {
  SessionAttempt,
  SessionSpeechAnalytics,
} from "@/features/practice/session-analytics";
import type { TranscriptEntry } from "@/features/practice/transcript";
import { validateFeedbackRequest, type FeedbackPracticeMode, type PersonalizedFeedback } from "@/lib/ai/feedback-contract";
import {
  buildFeedbackFetchInit,
  feedbackIsolationKey,
  hasCompletedFeedbackEvidence,
  buildFeedbackRequestPayload,
  parseFeedbackApiResponse,
  parsePublicFeedbackConfig,
  sanitizedFeedbackApiError,
  type PublicFeedbackConfig,
} from "./feedback-client";
import { buildRuleBasedCoaching } from "./rule-based-coaching";
import { GrowthLoopPanel } from "../growth/growth-loop-panel";
import { createProgressEntry } from "../profile/profile-model";
import { SaveProgress } from "../profile/save-progress";

type FeedbackRequestStatus = "idle" | "loading" | "success" | "error";

const DIMENSION_LABELS: Record<string, string> = {
  clarity: "Clarity",
  structure: "Structure",
  grammar: "Grammar",
  vocabulary: "Vocabulary",
  relevance: "Relevance",
  "audience-adaptation": "Audience adaptation",
  specificity: "Specificity",
  conciseness: "Conciseness",
};

type FeedbackPanelProps = {
  sessionId: string;
  practiceMode: FeedbackPracticeMode;
  scenario: PracticeScenario;
  configuration: PracticeConfiguration;
  attempt: SessionAttempt;
  transcripts: readonly TranscriptEntry[];
  analytics: SessionSpeechAnalytics;
  coachQuestions?: Readonly<Record<string, string>>;
  initialPublicConfig?: PublicFeedbackConfig | null;
  growthReady?: boolean;
};

export function PersonalizedFeedbackPanel(props: FeedbackPanelProps) {
  return <SessionFeedbackPanel key={feedbackIsolationKey(props)} {...props} />;
}

function SessionFeedbackPanel({
  sessionId,
  practiceMode,
  scenario,
  configuration,
  attempt,
  transcripts,
  analytics,
  coachQuestions,
  initialPublicConfig = null,
  growthReady = true,
}: FeedbackPanelProps) {
  const [fetchedConfig, setFetchedConfig] = useState<PublicFeedbackConfig | null>(null);
  const publicConfig = initialPublicConfig ?? fetchedConfig;
  const [fetchedConfigState, setConfigState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );
  const configState = initialPublicConfig ? "ready" : fetchedConfigState;
  const [consentGiven, setConsentGiven] = useState(false);
  const [issuerSecret, setIssuerSecret] = useState("");
  const [status, setStatus] = useState<FeedbackRequestStatus>("idle");
  const [feedback, setFeedback] = useState<PersonalizedFeedback | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestEpochRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);

  const hasUsableEvidence = hasCompletedFeedbackEvidence(transcripts);
  const progress = createProgressEntry(sessionId, configuration, practiceMode, analytics);

  const ruleBasedCoaching = useMemo(
    () =>
      buildRuleBasedCoaching({
        sessionId,
        scenario,
        configuration,
        attempt,
        transcripts,
        analytics,
        practiceMode,
      }),
    [analytics, attempt, configuration, scenario, sessionId, transcripts, practiceMode],
  );

  useEffect(() => {
    if (initialPublicConfig !== null) return;
    let cancelled = false;
    const controller = new AbortController();
    void fetch("/api/config", { cache: "no-store", signal: controller.signal })
      .then(async (response) =>
        response.ok ? parsePublicFeedbackConfig(await response.json()) : undefined,
      )
      .then((parsed) => {
        if (cancelled) return;
        if (parsed) {
          setFetchedConfig(parsed);
          setConfigState("ready");
        } else {
          setConfigState("unavailable");
        }
      })
      .catch(() => {
        if (!cancelled) setConfigState("unavailable");
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialPublicConfig]);

  useEffect(() => () => {
    requestEpochRef.current += 1;
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
  }, []);

  async function requestPersonalizedFeedback(): Promise<void> {
    if (activeAbortRef.current || status === "loading" || !hasUsableEvidence) return;
    if (!publicConfig?.available || !consentGiven || !issuerSecret.trim()) return;

    const secret = issuerSecret.trim();
    setIssuerSecret("");

    const epoch = ++requestEpochRef.current;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setStatus("loading");
    setErrorMessage(null);

    try {
      const payload = buildFeedbackRequestPayload({
        sessionId,
        practiceMode,
        configuration,
        attempt,
        transcripts,
        analytics,
        coachQuestions,
      });

      const validation = validateFeedbackRequest(payload);
      if (!validation.ok) {
        setStatus("error");
        setErrorMessage(validation.message + " Rule-based coaching remains available below.");
        return;
      }
      const response = await fetch(
        "/api/feedback",
        buildFeedbackFetchInit(validation.value, secret, controller.signal),
      );

      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (epoch !== requestEpochRef.current) return;

      if (!response.ok) {
        setStatus("error");
        setErrorMessage(sanitizedFeedbackApiError(response.status, body));
        return;
      }

      const parsed = parseFeedbackApiResponse(body, validation.value);
      if (!parsed || parsed.sessionId !== sessionId) {
        setStatus("error");
        setErrorMessage(
          "Gemini returned an invalid or mismatched feedback response. Use the rule-based coaching below.",
        );
        return;
      }

      setFeedback(parsed);
      setStatus("success");
    } catch (error) {
      if (epoch !== requestEpochRef.current) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus("error");
      setErrorMessage(
        "Could not reach the feedback endpoint. Your session review and rule-based coaching remain available below.",
      );
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
    }
  }

  const canSubmit =
    hasUsableEvidence &&
    configState === "ready" &&
    publicConfig?.available === true &&
    consentGiven &&
    Boolean(issuerSecret.trim()) &&
    status !== "loading";

  return (
    <section aria-labelledby="personalized-feedback-title" className="feedback-panel">
      <header className="feedback-panel__header">
        <div>
          <p className="eyebrow">Personalized coaching · SpeakMate Growth Loop</p>
          <h3 id="personalized-feedback-title">Communication feedback</h3>
        </div>
        <span className="feedback-panel__badge">
          {feedback ? "AI-assessed · not objectively measured" : "Rule-based fallback ready"}
        </span>
      </header>

      {!hasUsableEvidence ? (
        <div className="feedback-panel__notice" role="status">
          <p>
            More practice evidence is required before personalized AI feedback can be generated.
            Complete at least one spoken or typed response in a new session.
          </p>
        </div>
      ) : feedback ? (
        <div className="feedback-panel__result">
          <p className="feedback-panel__summary">{feedback.overallSummary}</p>

          <div className="feedback-panel__columns">
            <section aria-label="Observed strengths" className="feedback-card feedback-card--teal">
              <p className="eyebrow">Strengths · AI-assessed</p>
              {feedback.strengths.map((item, index) => (
                <article className="feedback-observation" key={`${item.responseId}-strength-${index}`}>
                  <div className="feedback-observation__top">
                    <strong>{item.title}</strong>
                    <span className="feedback-dimension">
                      {DIMENSION_LABELS[item.dimension] ?? item.dimension}
                    </span>
                  </div>
                  <blockquote className="feedback-quote">“{item.evidenceQuote}”</blockquote>
                  <p>{item.explanation}</p>
                </article>
              ))}
            </section>

            <section aria-label="Improvement opportunities" className="feedback-card feedback-card--lavender">
              <p className="eyebrow">Next improvements · AI-assessed</p>
              {feedback.improvements.map((item, index) => (
                <article className="feedback-observation" key={`${item.responseId}-improvement-${index}`}>
                  <div className="feedback-observation__top">
                    <strong>{item.title}</strong>
                    <span className="feedback-dimension">
                      {DIMENSION_LABELS[item.dimension] ?? item.dimension}
                    </span>
                  </div>
                  <blockquote className="feedback-quote">“{item.evidenceQuote}”</blockquote>
                  <p>{item.explanation}</p>
                </article>
              ))}
            </section>
          </div>

          <div className="feedback-panel__columns">
            <article className="feedback-card">
              <p className="eyebrow">Audience advice</p>
              <p>{feedback.audienceAdvice}</p>
            </article>
            <article className="feedback-card">
              <p className="eyebrow">Practical technique</p>
              <strong>{feedback.technique.name}</strong>
              <p>{feedback.technique.description}</p>
              <small>{feedback.technique.whyItFits}</small>
            </article>
          </div>

          <div className="feedback-panel__growth-loop">
            <article className="feedback-growth-card">
              <p className="eyebrow">Improvement goal · {DIMENSION_LABELS[feedback.improvementGoal.dimension] ?? feedback.improvementGoal.dimension}</p>
              <strong>{feedback.improvementGoal.goal}</strong>
              <p>{feedback.improvementGoal.successCriteria}</p>
            </article>
            <article className="feedback-growth-card">
              <p className="eyebrow">Suggested next challenge</p>
              <strong>{feedback.retryChallenge.focus}</strong>
              <p>{feedback.retryChallenge.prompt}</p>
            </article>
          </div>

          <p className="feedback-panel__limitations">Feedback is based on submitted text, which may include edits or recognition errors. It is not an acoustic or accent assessment.</p>
        </div>
      ) : (
        <>
          {configState === "loading" ? (
            <p className="feedback-panel__status" role="status">
              Checking whether optional Gemini feedback is configured…
            </p>
          ) : null}

          {configState === "ready" && publicConfig?.available ? (
            <div className="feedback-panel__request">
              <div className="feedback-panel__disclosure" role="note">
                <p>
                  Optional AI feedback sends your completed responses (including original recognition and any corrections), associated coach prompts, and session measurements to Google ({publicConfig.model}). Free-tier content may be used by Google to improve its products; avoid confidential or identifying details.
                </p>
              </div>
              <label className="feedback-panel__secret-label" htmlFor={`feedback-secret-${sessionId}`}>
                Local authorization secret
              </label>
              <input
                autoComplete="off"
                className="feedback-panel__secret-input"
                id={`feedback-secret-${sessionId}`}
                onChange={(event) => setIssuerSecret(event.currentTarget.value)}
                placeholder="Enter the local bearer secret"
                type="password"
                value={issuerSecret}
              />
              <p className="feedback-panel__small-note">
                Used once in memory for this local feedback request and cleared immediately when submitted.
              </p>
              <label className="feedback-panel__consent">
                <input
                  checked={consentGiven}
                  onChange={(event) => setConsentGiven(event.currentTarget.checked)}
                  type="checkbox"
                />
                <span>
                  I consent to sending this session’s responses to Google for personalized AI feedback, and I understand free-tier content may be used by Google to improve its products.
                </span>
              </label>
              <div className="feedback-panel__actions">
                <button
                  className="button button--primary"
                  disabled={!canSubmit}
                  onClick={() => void requestPersonalizedFeedback()}
                  type="button"
                >
                  <Icon className="icon" name="spark" />
                  {status === "loading" ? "Generating AI feedback…" : "Get Personalized AI Feedback"}
                </button>
              </div>
            </div>
          ) : configState !== "loading" ? (
            <div className="feedback-panel__unavailable" role="status">
              <p>
                Personalized Gemini AI feedback is unavailable or disabled in this local configuration. Rule-based coaching below works without credentials.
              </p>
            </div>
          ) : null}

          {errorMessage ? (
            <p className="feedback-panel__error" role="alert">
              {errorMessage}
            </p>
          ) : null}
        </>
      )}

      {!feedback ? (
        <section aria-label="Rule-based coaching fallback" className="feedback-fallback">
          <p className="eyebrow">Rule-based coaching · not generative AI</p>
          <h4>{ruleBasedCoaching.headline}</h4>
          <p>{ruleBasedCoaching.evidence}</p>
          <p>{ruleBasedCoaching.action}</p>
          <div className="feedback-panel__growth-loop">
            <article className="feedback-growth-card">
              <p className="eyebrow">Suggested technique</p>
              <strong>{ruleBasedCoaching.technique.name}</strong>
              <p>{ruleBasedCoaching.technique.description}</p>
            </article>
            <article className="feedback-growth-card">
              <p className="eyebrow">Suggested next challenge</p>
              <strong>{ruleBasedCoaching.retryChallenge.focus}</strong>
              <p>{ruleBasedCoaching.retryChallenge.prompt}</p>
            </article>
          </div>
          <p className="feedback-panel__limitations">{ruleBasedCoaching.limitationsNote}</p>
        </section>
      ) : null}
      {growthReady && hasUsableEvidence && analytics.completedResponseCount > 0 && <SaveProgress entry={progress} />}
      {hasUsableEvidence && <GrowthLoopPanel
        progress={progress}
        scenario={scenario}
        practiceMode={practiceMode}
        transcripts={transcripts}
        goal={feedback?.improvementGoal ?? ruleBasedCoaching.improvementGoal}
        technique={feedback?.technique ?? ruleBasedCoaching.technique}
        guidanceSource={feedback ? "AI-assessed" : "rule-based"}
        ready={growthReady && status !== "loading"}
      />}
    </section>
  );
}
