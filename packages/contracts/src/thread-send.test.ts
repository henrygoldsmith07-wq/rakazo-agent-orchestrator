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
