import type { Bot } from "@rakazo/contracts";

export type AgentTreeNode = {
  bot: Bot;
  children: AgentTreeNode[];
};

/**
 * Build a durable bot hierarchy without trusting a parent row to be present.
 * Missing parents and malformed cycles are promoted to roots so one bad row
 * cannot make the rest of the roster disappear from the tree.
 */
export function buildAgentTree(bots: readonly Bot[]): AgentTreeNode[] {
  const byId = new Map(bots.map((bot) => [bot.id, bot]));
  const childrenByParent = new Map<string, Bot[]>();
  for (const bot of bots) {
    if (!bot.parentBotId || !byId.has(bot.parentBotId)) continue;
    const children = childrenByParent.get(bot.parentBotId) ?? [];
    children.push(bot);
    childrenByParent.set(bot.parentBotId, children);
  }

  const roots = bots.filter((bot) => !bot.parentBotId || !byId.has(bot.parentBotId));
  const visited = new Set<string>();
  const visit = (bot: Bot, ancestors: ReadonlySet<string>): AgentTreeNode => {
    if (ancestors.has(bot.id)) return { bot, children: [] };
    visited.add(bot.id);
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(bot.id);
    const children = (childrenByParent.get(bot.id) ?? [])
      .filter((child) => !nextAncestors.has(child.id))
      .map((child) => visit(child, nextAncestors));
    return { bot, children };
  };

  const trees = roots.map((bot) => visit(bot, new Set<string>()));
  // A cycle has no natural root. Keep those bots visible instead of silently
  // dropping them from the operator's view.
  for (const bot of bots) {
    if (!visited.has(bot.id)) trees.push(visit(bot, new Set<string>()));
  }
  return trees;
}

export function flattenAgentTree(tree: AgentTreeNode): Bot[] {
  return [tree.bot, ...tree.children.flatMap(flattenAgentTree)];
}

export function descendantBots(tree: AgentTreeNode): Bot[] {
  return tree.children.flatMap(flattenAgentTree);
}

/** Keep a saved plan in the coordinator's normal instructions field for durable retrieval. */
export function buildCoordinatorInstructions(goal: string, plan = ""): string {
  const trimmedGoal = goal.trim();
  const milestones = plan
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
  if (milestones.length === 0) return trimmedGoal;
  return [
    trimmedGoal,
    "",
    "Plan milestones:",
    ...milestones.map((milestone) => `- ${milestone}`),
  ].join("\n");
}

/** Read the optional plan we persisted alongside the coordinator instructions. */
export function extractGoalPlan(instructions: string): string {
  const match = /(?:^|\n)Plan milestones:\s*\n([\s\S]*)$/i.exec(instructions);
  if (!match) return "";
  return (match[1] ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .join("\n");
}

export type GoalPromptMode = "plan" | "execute";

/** Prompt used by a coordinator run to turn the visual tree into a plan or async delegation. */
export function buildGoalPrompt(
  goal: string,
  root: Bot,
  descendants: readonly Bot[],
  options: { mode?: GoalPromptMode; plan?: string } = {},
): string {
  const trimmedGoal = goal.trim();
  const mode = options.mode ?? "execute";
  const milestones = options.plan?.trim();
  const plan = descendants.length
    ? descendants
        .map((bot) => {
          const role = bot.title.trim() || "specialist";
          const brief =
            bot.description.trim() || "Complete the part of the goal that best fits your role.";
          return `- ${bot.name} (id: ${bot.id}) — ${role}: ${brief}`;
        })
        .join("\n")
    : "(No specialists have been added yet. Complete the goal directly.)";

  return [
    "Work toward the following user goal as a coordinated agent team.",
    `<goal>${trimmedGoal}</goal>`,
    `You are the lead coordinator, ${root.name}. ${
      mode === "plan"
        ? "Draft a dependency-aware execution plan before any delegated work starts."
        : "Break the goal into concrete stages, delegate each suitable stage with message_bot, and keep the user informed with useful status updates."
    }`,
    milestones
      ? ["<saved_plan>", milestones, "</saved_plan>"].join("\n")
      : "<saved_plan>(No saved milestones yet.)</saved_plan>",
    mode === "plan"
      ? "Return numbered milestones with an owner, dependencies, acceptance criteria, risk, and a clear definition of done. Do not call message_bot or take consequential actions during this planning pass."
      : "Use the existing agent tree below as your team plan. Ask a child for a concrete result, not a vague discussion; when results arrive, validate them and synthesize the final outcome yourself.",
    "<agent_tree>",
    plan,
    "</agent_tree>",
    mode === "plan"
      ? "The plan should be concise enough to review and specific enough to execute. Call out missing specialists or decisions the user must make."
      : "Do not claim the goal is complete until the delegated work is accounted for. If a child is unavailable or a model fails, explain the blocked stage and continue what you can.",
  ].join("\n\n");
}

export function buildPlanPrompt(
  goal: string,
  root: Bot,
  descendants: readonly Bot[],
  plan = "",
): string {
  return buildGoalPrompt(goal, root, descendants, { mode: "plan", plan });
}
