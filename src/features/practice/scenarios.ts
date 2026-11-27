import type { IconName } from "@/components/icon";

export type ScenarioId =
  | "campus-interview"
  | "technical-project"
  | "everyday-conversation"
  | "classroom-discussion";

export type PracticeScenario = {
  id: ScenarioId;
  number: string;
  title: string;
  focus: string;
  objective: string;
  description: string;
  durationMinutes: number;
  initialPrompt: string;
  followUpPrompts: readonly [string, string];
  icon: IconName;
  tone: "lavender" | "teal" | "rose" | "amber";
};

export const practiceScenarios = [
  {
    id: "campus-interview",
    number: "01",
    title: "Campus Interview",
    focus: "Tell your story",
    objective: "Give a clear, specific answer that connects your experience to the role.",
    description: "Shape grounded answers about your skills, choices and ambitions.",
    durationMinutes: 5,
    initialPrompt: "Tell me about a project or experience that helped you grow. What was your part in it?",
    followUpPrompts: [
      "What specific action did you take, and what did you learn from the result?",
      "How might that experience help you contribute in this role?",
    ],
    icon: "briefcase",
    tone: "lavender",
  },
  {
    id: "technical-project",
    number: "02",
    title: "Technical Project",
    focus: "Make ideas clear",
    objective: "Explain one technical choice and why it made sense for the problem you were solving.",
    description: "Explain your decisions and trade-offs to people with different backgrounds.",
    durationMinutes: 6,
    initialPrompt: "Choose one design decision from a project you know well. What alternatives did you consider, and why did you choose this approach?",
    followUpPrompts: [
      "How did you evaluate whether your approach worked?",
      "What would you change if the project had to serve many more users?",
    ],
    icon: "layers",
    tone: "teal",
  },
  {
    id: "everyday-conversation",
    number: "03",
    title: "Everyday Conversation",
    focus: "Find your flow",
    objective: "Open a conversation with a clear introduction and a natural follow-up question.",
    description: "Practice introductions, networking and the small moments at work.",
    durationMinutes: 4,
    initialPrompt: "You have just joined a project group. Introduce yourself and share one thing you are curious to learn from the team.",
    followUpPrompts: [
      "A teammate says, ‘I’m working on the API contract for our group project.’ Ask one open question to learn about the work.",
      "Your teammate adds, ‘I’m finding it hard to coordinate updates around everyone’s class schedules.’ Respond with one supportive thought or related experience.",
    ],
    icon: "chat",
    tone: "rose",
  },
  {
    id: "classroom-discussion",
    number: "04",
    title: "Classroom Discussion",
    focus: "Share your thinking",
    objective: "State your point, give a reason and invite the discussion to continue.",
    description: "Bring questions, reasoning and ideas into a classroom conversation.",
    durationMinutes: 5,
    initialPrompt: "A classmate has shared an idea you partly agree with. Respond with one point you support and one question you would like to explore.",
    followUpPrompts: [
      "Can you add an example that helps make your point concrete?",
      "How might someone with a different view respond to your idea?",
    ],
    icon: "book-open",
    tone: "amber",
  },
] as const satisfies readonly PracticeScenario[];

export type Difficulty = "guided" | "assisted" | "independent";
export type LanguagePreference = "english" | "english-kannada";
export type TechnicalAudience = "technical-interviewer" | "recruiter" | "nontechnical-audience";

export type PracticeConfiguration = {
  scenarioId: ScenarioId;
  difficulty: Difficulty;
  language: LanguagePreference;
  technicalAudience?: TechnicalAudience;
};

export const difficultyOptions: readonly {
  id: Difficulty;
  label: string;
  support: string;
}[] = [
  {
    id: "guided",
    label: "Guided",
    support: "The most structure: step-by-step prompts, reminders and frequent coaching cues.",
  },
  {
    id: "assisted",
    label: "Assisted",
    support: "A light prompt to get started, with occasional coaching cues. You lead the response.",
  },
  {
    id: "independent",
    label: "Independent",
    support: "One starting prompt, then space to shape and deliver the response in your own way.",
  },
];

export const technicalAudienceOptions: readonly {
  id: TechnicalAudience;
  label: string;
  description: string;
}[] = [
  { id: "technical-interviewer", label: "Technical interviewer", description: "Focus on decisions, trade-offs and implementation." },
  { id: "recruiter", label: "Recruiter", description: "Connect your contribution to skills and outcomes." },
  { id: "nontechnical-audience", label: "Nontechnical audience", description: "Explain the idea without assuming specialist knowledge." },
];

export function getScenario(scenarioId: string | undefined): PracticeScenario | undefined {
  return practiceScenarios.find((scenario) => scenario.id === scenarioId);
}

function oneValue(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function validatePracticeConfiguration(
  values: Record<string, string | string[] | undefined>,
): PracticeConfiguration | undefined {
  const scenarioId = oneValue(values.scenario);
  const difficulty = oneValue(values.difficulty);
  const language = oneValue(values.language);
  const technicalAudience = oneValue(values.audience);
  const scenario = getScenario(scenarioId);

  if (!scenario) return undefined;
  if (difficulty !== "guided" && difficulty !== "assisted" && difficulty !== "independent") return undefined;
  if (language !== "english" && language !== "english-kannada") return undefined;

  if (scenario.id === "technical-project") {
    if (
      technicalAudience !== "technical-interviewer" &&
      technicalAudience !== "recruiter" &&
      technicalAudience !== "nontechnical-audience"
    ) return undefined;

    return { scenarioId: scenario.id, difficulty, language, technicalAudience };
  }

  if (technicalAudience !== undefined) return undefined;
  return { scenarioId: scenario.id, difficulty, language };
}

export function configurationToSearchParams(configuration: PracticeConfiguration): URLSearchParams {
  const params = new URLSearchParams({
    scenario: configuration.scenarioId,
    difficulty: configuration.difficulty,
    language: configuration.language,
  });
  if (configuration.technicalAudience) params.set("audience", configuration.technicalAudience);
  return params;
}
