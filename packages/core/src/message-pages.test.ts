import { describe, expect, it } from "vitest";
import {
  mergeMessagePages,
  mergeMessagesById,
  mergeThreadHistory,
  prependThreadHistoryPage,
  upsertMessageById,
} from "./message-pages.js";

type Msg = { id: string; seq?: number; text?: string };

function msg(id: string, seq?: number, text?: string): Msg {
  return { id, seq, text };
}

describe("mergeMessagesById", () => {
  it("keeps first-wins order and drops later duplicates", () => {
    expect(
      mergeMessagesById([msg("a"), msg("b")], [msg("a", 2), msg("c")]).map((m) => m.id),
    ).toEqual(["a", "b", "c"]);
  });

  it("returns an empty array for empty input", () => {
    expect(mergeMessagesById([], [])).toEqual([]);
    expect(mergeMessagesById([msg("a")], [])).toEqual([msg("a")]);
  });

  it("handles unicode and duplicate ids inside one page", () => {
    expect(mergeMessagesById([msg("🤖")], [msg("🤖", 1), msg("café")]).map((m) => m.id)).toEqual([
      "🤖",
      "café",
    ]);
  });
});

describe("upsertMessageById", () => {
  it("appends unknown messages and replaces existing ones in place", () => {
    const first = upsertMessageById([msg("a", 1)], msg("b", 2));
    expect(first.map((m) => m.id)).toEqual(["a", "b"]);
    const second = upsertMessageById(first, msg("a", 1, "edited"));
    expect(second.map((m) => m.id)).toEqual(["a", "b"]);
    expect(second[0]).toEqual(msg("a", 1, "edited"));
    expect(first[0].text).toBeUndefined();
  });

  it("upserts into an empty list", () => {
    expect(upsertMessageById([], msg("a"))).toEqual([msg("a")]);
  });
});

describe("mergeMessagePages", () => {
  it("retains only durable, older-seq history before the recent page", () => {
    const merged = mergeMessagePages(
      [msg("old", 1), msg("progress:1", 2), msg("subagent:x", 3), msg("keep", 4)],
      [msg("recent", 5), msg("dup", 6)],
    );
    expect(merged.map((m) => m.id)).toEqual(["old", "keep", "recent", "dup"]);
  });

  it("drops the whole retained page when the recent page has no durable seq", () => {
    // Progress-only live pages must not pin a partial history slice.
    expect(mergeMessagePages([msg("old", 1)], [msg("progress:1")])).toEqual([msg("progress:1")]);
    expect(mergeMessagePages([msg("old", 1)], [])).toEqual([]);
  });

  it("does not retain durable rows that lack a seq", () => {
    expect(mergeMessagePages([msg("noseq")], [msg("recent", 1)])).toEqual([msg("recent", 1)]);
  });

  it("retains messages strictly older than the first durable recent seq", () => {
    const merged = mergeMessagePages(
      [msg("a", 1), msg("b", 2), msg("c", 3)],
      [msg("b", 2, "updated"), msg("d", 4)],
    );
    expect(merged.map((m) => m.id)).toEqual(["a", "b", "d"]);
    expect(merged.find((m) => m.id === "b")?.text).toBe("updated");
  });
});

describe("mergeThreadHistory", () => {
  const snap = (messages: Msg[], olderCursor: number | null) => ({
    threadId: "t1",
    messages,
    olderCursor,
  });

  it("resets loaded history when preserveLoadedHistory is false", () => {
    const recent = snap([msg("b", 2)], 0);
    expect(mergeThreadHistory(snap([msg("a", 1)], 10) as never, recent as never)).toStrictEqual(
      recent,
    );
  });

  it("preserves loaded history and the older cursor when asked", () => {
    // Even when both snapshots claim the same thread id — real callers scope
    // per thread before calling — loaded history and its older cursor win
    // over the fresh page so paging up cannot drop earlier rows.
    const merged = mergeThreadHistory(
      snap([msg("a", 1)], 1) as never,
      snap([msg("b", 2)], null) as never,
      true,
    );
    expect(merged.messages.map((m) => m.id)).toEqual(["a", "b"]);
    expect(merged.olderCursor).toBe(1);
    expect(merged.threadId).toBe("t1");
  });

  it("treats a different thread id as new state even when preserving history", () => {
    const merged = mergeThreadHistory(
      {
        threadId: "t-old",
        messages: [msg("a", 1)],
        olderCursor: 10,
      } as never,
      snap([msg("b", 2)], null) as never,
      true,
    );
    expect(merged.messages.map((m) => m.id)).toEqual(["b"]);
    expect(merged.olderCursor).toBeNull();
  });

  it("merges a returning live message into retained history", () => {
    const merged = mergeThreadHistory(
      snap([msg("progress:1", 1)], 0) as never,
      snap([msg("done", 2)], null) as never,
      true,
    );
    expect(merged.messages.map((m) => m.id)).toEqual(["done"]);
  });
});

describe("prependThreadHistoryPage", () => {
  const page = (messages: Msg[], olderCursor: number | null, threadId = "t1") => ({
    threadId,
    messages,
    olderCursor,
  });

  it("ignores requests with no previous page, a thread switch, or no cursor", () => {
    const current = page([msg("a", 1)], null);
    expect(prependThreadHistoryPage(null, current)).toBeNull();
    expect(prependThreadHistoryPage(current, page([msg("b", 2)], 0, "t2"))).toBe(current);
    expect(prependThreadHistoryPage(current, page([msg("b", 2)], 0))).toBe(current);
  });

  it("prepends the fetched page and adopts its older cursor", () => {
    const merged = prependThreadHistoryPage(page([msg("a", 5)], 5), page([msg("b", 3)], 3));
    expect(merged?.messages.map((m) => m.id)).toEqual(["b", "a"]);
    expect(merged?.olderCursor).toBe(3);
  });

  it("drops duplicate ids so a refetch cannot double rows", () => {
    const merged = prependThreadHistoryPage(
      page([msg("a", 5)], 5),
      page([msg("a", 5), msg("b", 3)], 3),
    );
    expect(merged?.messages.map((m) => m.id)).toEqual(["a", "b"]);
  });
});
