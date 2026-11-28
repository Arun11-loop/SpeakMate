import { describe, expect, it } from "vitest";
import { initialCues, recommendDifficulty, rescueCue, type PracticeReflection } from "./adaptive-coaching";
const successful: PracticeReflection = { spokenRetry: true, spokenTransfer: true, retryHints: 0, transferHints: 0, retryReflection: "Applied the technique", transferReflection: "Applied the technique" };
describe("learner-controlled adaptive support", () => {
  it("reduces automatic cues by selected level", () => {
    expect(initialCues("technical-project", "guided")).toHaveLength(3);
    expect(initialCues("technical-project", "assisted")).toHaveLength(1);
    expect(initialCues("technical-project", "independent")).toEqual([]);
    expect(rescueCue("technical-project")).toContain("one real decision");
  });
  it("suggests one step less support for two spoken and positively reflected drills", () => {
    expect(recommendDifficulty("guided", successful).difficulty).toBe("assisted");
    expect(recommendDifficulty("assisted", successful).difficulty).toBe("independent");
    expect(recommendDifficulty("independent", successful).difficulty).toBe("independent");
  });
  it("suggests more support when a hint was requested", () => {
    expect(recommendDifficulty("independent", { ...successful, retryHints: 1 }).difficulty).toBe("assisted");
    expect(recommendDifficulty("assisted", { ...successful, transferHints: 1 }).difficulty).toBe("guided");
  });
  it("does not reduce support on missing, uncertain, or typed evidence", () => {
    expect(recommendDifficulty("guided", null).difficulty).toBe("guided");
    expect(recommendDifficulty("assisted", { ...successful, spokenRetry: false }).difficulty).toBe("assisted");
    expect(recommendDifficulty("assisted", { ...successful, transferReflection: null }).difficulty).toBe("assisted");
    expect(recommendDifficulty("assisted", { ...successful, transferReflection: "Unsure" }).difficulty).toBe("assisted");
  });
  it("responds to self-reported difficulty without scoring", () => {
    expect(recommendDifficulty("independent", { ...successful, transferReflection: "Not yet" }).difficulty).toBe("assisted");
  });
});
