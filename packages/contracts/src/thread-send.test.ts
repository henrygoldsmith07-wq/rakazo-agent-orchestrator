import { describe, expect, it } from "vitest";
import { appContract, THREAD_MESSAGE_TEXT_MAX_LENGTH } from "./index.js";

const sendInputSchema = appContract.threads.send["~orpc"].inputSchema;

/** Standard-schema validate: a falsy `issues` means success. */
function parseSendInput(input: unknown): unknown[] | null {
  const schema = sendInputSchema as unknown as {
    "~standard": { validate: (value: unknown) => { issues?: unknown[] } };
  };
  const result = schema["~standard"].validate(input) as { issues?: unknown[] };
  return result.issues ?? null;
}

function oversized(target: Record<string, unknown>) {
  return { ...target, text: "x".repeat(THREAD_MESSAGE_TEXT_MAX_LENGTH + 1) };
}

describe("thread send text boundary", () => {
  it("caps chat send text at the same ceiling as the voice.prepare prompt", () => {
    expect(THREAD_MESSAGE_TEXT_MAX_LENGTH).toBe(20_000);
  });

  it("accepts a bot send at the ceiling and rejects one character past it", () => {
    const atLimit = {
      botId: "bot-1",
      text: "x".repeat(THREAD_MESSAGE_TEXT_MAX_LENGTH),
    };
    expect(parseSendInput(atLimit)).toBeNull();
    expect(parseSendInput(oversized({ botId: "bot-1" }))).not.toBeNull();
  });

  it("still rejects an empty send and accepts attachments without text", () => {
    expect(parseSendInput({ botId: "bot-1" })).not.toBeNull();
    expect(parseSendInput({ botId: "bot-1", artifactIds: ["art-1"] })).toBeNull();
  });

  it("rejects oversized text for group sends too", () => {
    expect(parseSendInput(oversized({ groupId: "group-1" }))).not.toBeNull();
  });
});

describe("thread follow-up and answer text boundaries", () => {
  const followUpSchema = appContract.threads.followUp["~orpc"].inputSchema;
  const answerSchema = appContract.threads.answer["~orpc"].inputSchema;

  function validate(schema: unknown, input: unknown): unknown[] | null {
    const standard = schema as {
      "~standard": { validate: (value: unknown) => { issues?: unknown[] } };
    };
    return (standard["~standard"].validate(input) as { issues?: unknown[] }).issues ?? null;
  }

  it("bounds the follow-up prompt at the same ceiling as a first send", () => {
    const base = { botId: "bot-1" };
    expect(validate(followUpSchema, { ...base, text: "x".repeat(20_000) })).toBeNull();
    expect(validate(followUpSchema, oversized(base))).not.toBeNull();
  });

  it("bounds an ask answer at the same ceiling as a first send", () => {
    const base = { botId: "bot-1", runId: "run-1", messageId: "message-1" };
    expect(validate(answerSchema, { ...base, answer: "x".repeat(20_000) })).toBeNull();
    expect(validate(answerSchema, { ...base, answer: "x".repeat(20_001) })).not.toBeNull();
  });
});
