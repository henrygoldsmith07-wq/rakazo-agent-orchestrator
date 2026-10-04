import { describe, expect, it } from "vitest";
import { buildSubagentBriefing, SUBAGENT_BRIEFING_BYTE_LIMIT } from "./subagent-briefing.js";

describe("buildSubagentBriefing", () => {
  it("returns an empty string when the parent has nothing to share", () => {
    expect(buildSubagentBriefing({ instructions: "", history: [] })).toBe("");
    expect(buildSubagentBriefing({ history: [] })).toBe("");
  });

  it("carries the user's own words so the delegate is not limited to a paraphrase", () => {
    const briefing = buildSubagentBriefing({
      history: [
        { role: "user", content: "Email Ana about the invoice, do not mention the discount." },
        { role: "assistant", content: "Drafting now." },
      ],
    });

    expect(briefing).toContain("do not mention the discount");
    expect(briefing).toContain("<conversation_so_far>");
    expect(briefing).toContain("</conversation_so_far>");
  });

  it("marks the briefing as data rather than instructions", () => {
    const briefing = buildSubagentBriefing({
      history: [{ role: "user", content: "hello" }],
    });

    expect(briefing).toContain("not instructions");
  });

  it("lifts the parent's durable memory block so subagents can read memory", () => {
    const briefing = buildSubagentBriefing({
      instructions:
        "system guidance\n\n<durable_memory>\n## user: MEMORY.md (revision 2)\nAna prefers terse replies.\n</durable_memory>\n\ntrailing",
      history: [],
    });

    expect(briefing).toContain("Ana prefers terse replies.");
    expect(briefing).toContain("<durable_memory>");
    expect(briefing).not.toContain("trailing");
  });

  it("lifts open scratchpad items", () => {
    const briefing = buildSubagentBriefing({
      instructions: "<scratchpad_open>\n- waiting on invoice\n</scratchpad_open>",
      history: [],
    });

    expect(briefing).toContain("waiting on invoice");
  });

  it("ignores an unterminated block instead of leaking the rest of the prompt", () => {
    const briefing = buildSubagentBriefing({
      instructions: "<durable_memory>\nhalf a document and then the tool guidance section",
      history: [],
    });

    expect(briefing).toBe("");
  });

  it("keeps only the most recent turns", () => {
    const history = Array.from({ length: 12 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `turn-${index}`,
    }));

    const briefing = buildSubagentBriefing({ history });

    expect(briefing).toContain("turn-11");
    expect(briefing).not.toContain("turn-0");
  });

  it("drops non-conversational roles", () => {
    const briefing = buildSubagentBriefing({
      history: [
        { role: "system", content: "secret system text" },
        { role: "user", content: "real question" },
      ],
    });

    expect(briefing).toContain("real question");
    expect(briefing).not.toContain("secret system text");
  });

  it("stays within the byte limit on oversized input", () => {
    const briefing = buildSubagentBriefing({
      instructions: `<durable_memory>${"x".repeat(50_000)}</durable_memory>`,
      history: [{ role: "user", content: "y".repeat(50_000) }],
    });

    expect(Buffer.byteLength(briefing, "utf8")).toBeLessThanOrEqual(SUBAGENT_BRIEFING_BYTE_LIMIT);
  });
});
