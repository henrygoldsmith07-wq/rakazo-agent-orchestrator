import type { Bot } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import {
  buildAgentTree,
  buildCoordinatorInstructions,
  buildGoalPrompt,
  buildPlanPrompt,
  descendantBots,
  extractGoalPlan,
  flattenAgentTree,
} from "./agent-tree";

function bot(id: string, parentBotId: string | null = null): Bot {
  return {
    id,
    spaceId: "space-1",
    name: id,
    title: `${id} role`,
    description: `${id} brief`,
    instructions: `${id} brief`,
    color: "#000000",
    notifyOnFinish: true,
    pinned: false,
    sectionId: null,
    archivedAt: null,
    unread: false,
    parentBotId,
    memoryScope: null,
    threadId: `thread-${id}`,
    preview: "",
    status: "idle",
    computerMode: "team",
    updatedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    voiceId: null,
    autoSpeak: false,
    modelProvider: null,
    modelId: null,
    thinkingLevel: null,
    webhookConfigured: false,
  };
}

describe("agent tree helpers", () => {
  it("builds nested trees and keeps missing parents visible", () => {
    const root = bot("lead");
    const child = bot("research", root.id);
    const grandchild = bot("sources", child.id);
    const orphan = bot("orphan", "missing-parent");

    const trees = buildAgentTree([root, child, grandchild, orphan]);
    expect(trees.map((tree) => tree.bot.id)).toEqual(["lead", "orphan"]);
    expect(flattenAgentTree(trees[0]!)).toEqual([root, child, grandchild]);
    expect(descendantBots(trees[0]!).map((item) => item.id)).toEqual(["research", "sources"]);
  });

  it("does not recurse forever when persisted parent links form a cycle", () => {
    const first = bot("first", "second");
    const second = bot("second", "first");
    const trees = buildAgentTree([first, second]);
    expect(trees).toHaveLength(1);
    expect(flattenAgentTree(trees[0]!).map((item) => item.id)).toEqual(["first", "second"]);
  });

  it("turns the tree into explicit coordinator instructions", () => {
    const root = bot("lead");
    const child = bot("research", root.id);
    const prompt = buildGoalPrompt("Ship the launch plan", root, [child]);
    expect(prompt).toContain("<goal>Ship the launch plan</goal>");
    expect(prompt).toContain("research (id: research)");
    expect(prompt).toContain("message_bot");
  });

  it("round-trips saved plan milestones through coordinator instructions", () => {
    const instructions = buildCoordinatorInstructions("Ship the release", "- Audit\n2. Deploy");
    expect(instructions).toContain("Plan milestones:");
    expect(extractGoalPlan(instructions)).toBe("Audit\nDeploy");
    expect(extractGoalPlan("Ship the release")).toBe("");
  });

  it("supports a planning-only coordinator pass", () => {
    const prompt = buildPlanPrompt("Ship the release", bot("root"), [], "Audit\nDeploy");
    expect(prompt).toContain("Draft a dependency-aware execution plan");
    expect(prompt).toContain("Do not call message_bot");
    expect(prompt).toContain("<saved_plan>");
    expect(prompt).toContain("Audit\nDeploy");
  });
});
