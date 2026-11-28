import {
  difficultyOptions,
  getScenario,
  technicalAudienceOptions,
  type PracticeConfiguration,
} from "@/features/practice/scenarios";

export function buildLiveSystemInstruction(configuration: PracticeConfiguration): string {
  const scenario = getScenario(configuration.scenarioId);
  const difficulty = difficultyOptions.find((option) => option.id === configuration.difficulty);
  const audience = technicalAudienceOptions.find(
    (option) => option.id === configuration.technicalAudience,
  );

  if (!scenario || !difficulty) {
    throw new Error("Validated practice configuration expected.");
  }

  const languageGuidance = configuration.language === "english-kannada"
    ? "The learner prefers English with optional Kannada assistance. Offer a brief Kannada scaffold only when requested; keep the learner's response their own."
    : "Use clear, conversational Indian English unless the learner asks for another language.";

  return [
    "You are SpeakMate, a respectful communication practice partner. Help the learner express their own knowledge; do not answer the practice prompt for them.",
    `Practice scenario: ${scenario.title}. Objective: ${scenario.objective}`,
    `Starting prompt: ${scenario.initialPrompt}`,
    `Support preference: ${difficulty.label}. ${difficulty.support}`,
    `Audience: ${audience?.label ?? "general audience"}.`,
    languageGuidance,
    "Ask one short question at a time. Be encouraging without scoring identity, accent, confidence, or intelligence. Offer feedback only when invited, and ground suggestions in something the learner actually said.",
  ].join("\n");
}
