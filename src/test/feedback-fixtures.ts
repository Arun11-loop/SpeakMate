import { buildFeedbackRequestPayload } from "@/features/feedback/feedback-client";
import { analyzePracticeSession } from "@/features/practice/session-analytics";
import { createTranscriptEntry } from "@/features/practice/transcript";
import type { PracticeConfiguration } from "@/features/practice/scenarios";

export const feedbackConfiguration: PracticeConfiguration = {
  scenarioId: "campus-interview", difficulty: "assisted", language: "english",
};
export const feedbackAttempt = { kind: "baseline" as const, number: 1, baselineSessionId: "session-1" };
export const learnerText = "I built a tool to help students practice explaining their projects.";
export const feedbackTranscript = createTranscriptEntry({
  id: "response-1", promptIndex: 0, prompt: "Tell me about your project.",
  text: learnerText, mode: "voice", createdAt: 1000, listeningDurationMs: 6000,
});
export function feedbackInput() {
  const transcripts = [feedbackTranscript];
  return {
    sessionId: "session-1", practiceMode: "browser" as const,
    configuration: feedbackConfiguration, attempt: feedbackAttempt, transcripts,
    analytics: analyzePracticeSession({ transcripts, actualSessionDurationMs: 10000, aggregateListeningDurationMs: 6000 }),
  };
}
export function feedbackRequest() { return buildFeedbackRequestPayload(feedbackInput()); }
export function rawFeedback() {
  return {
    overallSummary: "You stated your project's purpose. Add a concrete example.",
    strengths: [{ title: "Clear purpose", dimension: "clarity", evidenceQuote: "help students", responseId: "response-1", explanation: "You named the intended learners." }],
    improvements: [{ title: "Add a use case", dimension: "specificity", evidenceQuote: "practice explaining their projects", responseId: "response-1", explanation: "Give an example of a practice task." }],
    audienceAdvice: "Explain the use case to an interviewer.",
    technique: { name: "Problem, Action, Result", description: "Explain the problem and your action, then the result.", whyItFits: "It gives your listener context." },
    improvementGoal: { dimension: "specificity", goal: "Include one example", successCriteria: "Name a concrete practice task." },
    retryChallenge: { prompt: "Tell me about your project.", focus: "Include one concrete example.", targetDimension: "specificity" },
    limitationsNote: "Text-based assessment only.",
  };
}
