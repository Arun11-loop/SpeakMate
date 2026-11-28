import type { Difficulty, ScenarioId } from "../practice/scenarios";

export const reflectionOptions = ["Applied the technique", "Partly applied it", "Not yet", "Unsure"] as const;
export type Reflection = (typeof reflectionOptions)[number];

const scaffolds: Record<ScenarioId, readonly [string, string, string]> = {
  "campus-interview": ["Choose one experience and describe your responsibility.", "What action did you personally take?", "What changed, or what did you learn?"],
  "technical-project": ["Name one real decision and the problem it addressed.", "What alternative or trade-off did you consider?", "How did you check the result, or how would you check it?"],
  "everyday-conversation": ["Start with one relevant thought or shared interest.", "Connect it to something the other person said.", "Invite them to respond with an open question."],
  "classroom-discussion": ["State one point in your own words.", "Give a reason or example from your experience.", "Invite a question or another perspective."],
};

export function initialCues(scenario: ScenarioId, difficulty: Difficulty): readonly string[] {
  return difficulty === "guided" ? scaffolds[scenario] : difficulty === "assisted" ? scaffolds[scenario].slice(0, 1) : [];
}

export function rescueCue(scenario: ScenarioId): string {
  return `Think of one real example. ${scaffolds[scenario][0]} Start with that one point; you do not need a perfect answer.`;
}

export type PracticeReflection = {
  spokenRetry: boolean;
  spokenTransfer: boolean;
  retryHints: number;
  transferHints: number;
  retryReflection: Reflection | null;
  transferReflection: Reflection | null;
};

/** Conservative, learner-controlled suggestion; not a competence assessment. */
export function recommendDifficulty(current: Difficulty, evidence: PracticeReflection | null): { difficulty: Difficulty; reason: string } {
  if (!evidence) return { difficulty: current, reason: "Complete a Growth Loop and reflect on both attempts before changing support." };
  if (evidence.retryHints > 0 || evidence.transferHints > 0 || evidence.retryReflection === "Not yet" || evidence.transferReflection === "Not yet") {
    return { difficulty: current === "independent" ? "assisted" : "guided", reason: "You requested a hint or reported difficulty applying the technique. Try structured support next time." };
  }
  if (evidence.spokenRetry && evidence.spokenTransfer && evidence.retryReflection === "Applied the technique" && evidence.transferReflection === "Applied the technique") {
    return { difficulty: current === "guided" ? "assisted" : "independent", reason: "Both spoken drills were completed without requesting a rescue hint, and you reported applying the technique in both. Try less support if you feel ready." };
  }
  return { difficulty: current, reason: "Keep your current support while collecting more spoken practice and reflection. Typed practice and uncertain reflections do not trigger less support." };
}
