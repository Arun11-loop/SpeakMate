import { describe, expect, it } from "vitest";
import {
  configurationToSearchParams,
  getScenario,
  practiceScenarios,
  technicalAudienceOptions,
  validatePracticeConfiguration,
} from "./scenarios";

describe("practice scenarios", () => {
  it("defines all four scenarios with usable practice content", () => {
    expect(practiceScenarios.map(({ id }) => id)).toEqual([
      "campus-interview",
      "technical-project",
      "everyday-conversation",
      "classroom-discussion",
    ]);

    for (const scenario of practiceScenarios) {
      expect(scenario.objective.trim()).not.toBe("");
      expect(scenario.description.trim()).not.toBe("");
      expect(scenario.durationMinutes).toBeGreaterThan(0);
      expect(scenario.initialPrompt.trim()).not.toBe("");
      expect(scenario.followUpPrompts).toHaveLength(2);
    }
  });

  it("resolves valid scenario ids and rejects unknown ids", () => {
    expect(getScenario("campus-interview")?.title).toBe("Campus Interview");
    expect(getScenario("made-up-scenario")).toBeUndefined();
    expect(getScenario(undefined)).toBeUndefined();
  });

  it("sets up the Everyday Conversation context before asking for a response", () => {
    const scenario = getScenario("everyday-conversation");
    expect(scenario?.followUpPrompts[0]).toContain("A teammate says");
    expect(scenario?.followUpPrompts[1]).toContain("Your teammate adds");
    expect(scenario?.followUpPrompts[1]).toContain("Respond with");
  });
});

describe("practice configuration validation", () => {
  it("accepts each technical audience and transfers it through the Studio URL", () => {
    for (const audience of technicalAudienceOptions) {
      const configuration = validatePracticeConfiguration({
        scenario: "technical-project",
        difficulty: "assisted",
        language: "english-kannada",
        audience: audience.id,
      });

      expect(configuration).toEqual({
        scenarioId: "technical-project",
        difficulty: "assisted",
        language: "english-kannada",
        technicalAudience: audience.id,
      });
      expect(configuration).toBeDefined();
      const query = configurationToSearchParams(configuration!);
      expect(validatePracticeConfiguration(Object.fromEntries(query))).toEqual(configuration);
    }
  });

  it("accepts a nontechnical scenario without an audience", () => {
    expect(validatePracticeConfiguration({
      scenario: "everyday-conversation",
      difficulty: "guided",
      language: "english",
    })).toEqual({
      scenarioId: "everyday-conversation",
      difficulty: "guided",
      language: "english",
    });
  });

  it.each([
    ["missing scenario", { difficulty: "guided", language: "english" }],
    ["unknown scenario", { scenario: "unknown", difficulty: "guided", language: "english" }],
    ["missing difficulty", { scenario: "campus-interview", language: "english" }],
    ["invalid difficulty", { scenario: "campus-interview", difficulty: "expert", language: "english" }],
    ["invalid language", { scenario: "campus-interview", difficulty: "guided", language: "kannada" }],
    ["duplicate scenario parameter", { scenario: ["campus-interview", "technical-project"], difficulty: "guided", language: "english" }],
    ["technical audience omitted", { scenario: "technical-project", difficulty: "guided", language: "english" }],
    ["invalid technical audience", { scenario: "technical-project", difficulty: "guided", language: "english", audience: "student" }],
    ["audience on unrelated scenario", { scenario: "campus-interview", difficulty: "guided", language: "english", audience: "recruiter" }],
  ])("rejects %s", (_caseName, configuration) => {
    expect(validatePracticeConfiguration(configuration as Record<string, string | string[] | undefined>)).toBeUndefined();
  });
});
