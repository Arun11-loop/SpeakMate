import {
  technicalAudienceOptions,
  type PracticeConfiguration,
  type PracticeScenario,
} from "@/features/practice/scenarios";
import {
  selectRuleBasedSuggestion,
  type SessionAttempt,
  type SessionSpeechAnalytics,
} from "@/features/practice/session-analytics";
import type { TranscriptEntry } from "@/features/practice/transcript";
import type {
  CommunicationDimension,
  FeedbackImprovementGoal,
  FeedbackRetryChallenge,
  FeedbackTechnique,
} from "@/lib/ai/feedback-contract";

export type RuleBasedCoaching = {
  schemaVersion: 1;
  source: "rule-based";
  assessmentKind: "rule-based";
  sessionId: string;
  scenarioId: PracticeScenario["id"];
  attempt: SessionAttempt;
  headline: string;
  evidence: string;
  action: string;
  audienceAdvice: string;
  technique: FeedbackTechnique;
  improvementGoal: FeedbackImprovementGoal;
  retryChallenge: FeedbackRetryChallenge;
  limitationsNote: string;
};

function scenarioTechnique(
  scenario: PracticeScenario,
  audienceLabel?: string,
): FeedbackTechnique {
  switch (scenario.id) {
    case "campus-interview":
      return {
        name: "Situation -> Task -> Action -> Result (STAR)",
        description: "Open with one sentence of context, state your specific responsibility, explain the action you took, and close with the outcome or lesson.",
        whyItFits: "Interviewers look for your personal contribution and concrete outcomes rather than general team summaries.",
      };
    case "technical-project":
      return {
        name: audienceLabel === "Nontechnical audience"
          ? "Explain technical concepts through simple analogies"
          : "Problem -> Action -> Result",
        description: audienceLabel === "Nontechnical audience"
          ? "Compare the technical problem to an everyday situation first, then explain why your choice helped."
          : "State the engineering constraint, the trade-off you chose over alternatives, and how you verified the result.",
        whyItFits: "Structuring a technical choice around constraints and outcomes keeps the explanation clear for your listener.",
      };
    case "everyday-conversation":
      return {
        name: "Respond -> Bridge -> Open Question",
        description: "Acknowledge what the other person said, share one brief relevant detail, and ask an open question to keep the conversation natural.",
        whyItFits: "Workplace conversations flow best when you connect your point to the other person's context.",
      };
    case "classroom-discussion":
      return {
        name: "Point -> Reason -> Example -> Point",
        description: "State your main idea clearly, give one reason, support it with a concrete example, and restate your takeaway.",
        whyItFits: "Listeners in a discussion can follow and respond to your reasoning much more easily when it is anchored by an example.",
      };
  }
}

function targetDimensionForRule(
  ruleId: ReturnType<typeof selectRuleBasedSuggestion>["ruleId"],
  scenario: PracticeScenario,
): CommunicationDimension {
  if (ruleId === "insufficient-speech") return "specificity";
  if (ruleId === "filler-frequency" || ruleId === "fast-pace") return "clarity";
  return scenario.id === "technical-project" ? "audience-adaptation" : "structure";
}

export function buildRuleBasedCoaching(input: {
  sessionId: string;
  scenario: PracticeScenario;
  configuration: PracticeConfiguration;
  attempt: SessionAttempt;
  transcripts: readonly TranscriptEntry[];
  analytics: SessionSpeechAnalytics;
  practiceMode?: "browser" | "gemini-live";
}): RuleBasedCoaching {
  const suggestion = selectRuleBasedSuggestion(input.analytics, input.practiceMode === "gemini-live" ? "gemini" : "browser");
  const audience = input.configuration.technicalAudience
    ? technicalAudienceOptions.find((item) => item.id === input.configuration.technicalAudience)
    : undefined;

  const completed = input.transcripts.filter((entry) => entry.completion === "completed");
  const hasTypedOnly = completed.length > 0 && completed.every((entry) => entry.source === "typed");

  const hasUsableText = completed.some(
    (entry) => entry.text.trim().length > 0 || (entry.originalText?.trim().length ?? 0) > 0,
  );

  const audienceAdvice = audience
    ? `Audience (${audience.label}): ${audience.description}`
    : `Scenario focus: ${input.scenario.objective}`;

  const technique = scenarioTechnique(input.scenario, audience?.label);
  const dimension = targetDimensionForRule(suggestion.ruleId, input.scenario);

  const evidence = !hasUsableText
    ? "No usable completed learner response is available yet."
    : hasTypedOnly
      ? `You completed ${completed.length} typed ${completed.length === 1 ? "response" : "responses"}. Typed text is excluded from speech timing and filler counts.`
      : suggestion.evidence;

  const action = !hasUsableText
    ? "Record or type at least one response in your own words before reviewing feedback."
    : hasTypedOnly
      ? "Review your typed response against the technique below, then try speaking it aloud in another session."
      : suggestion.action;

  return {
    schemaVersion: 1,
    source: "rule-based",
    assessmentKind: "rule-based",
    sessionId: input.sessionId,
    scenarioId: input.scenario.id,
    attempt: input.attempt,
    headline: !hasUsableText ? "More practice evidence needed" : suggestion.title,
    evidence,
    action,
    audienceAdvice,
    technique,
    improvementGoal: {
      id: `${input.sessionId}:rule-goal`,
      dimension,
      goal: !hasUsableText
        ? "Complete one full response to establish a baseline."
        : suggestion.title,
      successCriteria: action,
    },
    retryChallenge: {
      id: `${input.sessionId}:rule-retry`,
      prompt: input.scenario.initialPrompt,
      focus: `Apply "${technique.name}" in one focused response.`,
      targetDimension: dimension,
    },
    limitationsNote:
      "Rule-based coaching uses deterministic transcript counts and scenario rules without generative AI. It does not evaluate accent, pronunciation, or meaning.",
  };
}
