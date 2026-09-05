/**
 * Built-in Claude Agent Skills (SKILL.md recipes) available to every user.
 * Keep this list empty of account-specific or Elie-specific content — only generic how-tos.
 */
export const BUILTIN_AGENT_SKILLS: Array<{
  name: string;
  description: string;
  content: string;
}> = [
  {
    name: "Goal planning",
    description:
      "Turn a desired outcome into a dependency-aware plan with milestones, owners, risks, and acceptance criteria.",
    content: `---
name: Goal planning
description: Turn a desired outcome into a dependency-aware plan with milestones, owners, risks, and acceptance criteria.
---
# Goal planning

Use this skill when the user wants a meaningful outcome rather than a one-off answer.

## Process

1. Restate the outcome and the definition of done in one sentence. Ask one focused question only when a missing decision would change the plan materially.
2. Inspect the current agent tree, available tools, saved memory, and scratchpad before inventing work that already exists.
3. Split the outcome into the smallest useful milestones. Give each milestone an owner, deliverable, dependencies, acceptance criteria, and a risk or fallback.
4. Prefer existing specialist bots for ownership. If a needed capability is missing, propose a narrow specialist and explain why it is needed.
5. Present the plan as a numbered checklist in dependency order. Mark parallelizable milestones explicitly.

## Validation

- Every milestone has a verifiable result and a clear owner.
- Dependencies form an acyclic order.
- The final milestone checks the definition of done against evidence, not confidence.
- Call out decisions, credentials, approvals, or user inputs that block execution.

## Return

Return a concise plan, followed by open questions and the next action. Do not claim execution has started during a planning pass.
`,
  },
  {
    name: "Plan execution",
    description:
      "Execute a saved plan through an agent tree, delegate stages, validate results, and report blockers honestly.",
    content: `---
name: Plan execution
description: Execute a saved plan through an agent tree, delegate stages, validate results, and report blockers honestly.
---
# Plan execution

Use this skill when a reviewed goal or plan should become finished work.

## Process

1. Load the goal, saved milestones, relevant memory, and current scratchpad. Confirm the definition of done before acting.
2. Map each milestone to one responsible bot. Use message_bot with a concrete deliverable, context, constraints, and acceptance criteria; never send an ack-only request.
3. Run independent milestones in parallel when the tree and tools allow it. Keep dependent work queued until its inputs are available.
4. Record durable open work with scratchpad_add when it must survive this turn. Respect approval boundaries before external, destructive, financial, or production actions.
5. Validate every returned result against its acceptance criteria. Ask for a correction when evidence is incomplete instead of silently filling gaps.
6. Synthesize the final outcome, list completed and blocked milestones, link or name produced artifacts, and state the next action for anything unfinished.

## Coordination rules

- Continue useful independent work while waiting for a child; do not poll or send empty updates.
- A child failure blocks only the milestones that depend on it. Explain the impact and continue safe work.
- Never claim the overall goal is complete until the definition of done is backed by evidence.
`,
  },
];
