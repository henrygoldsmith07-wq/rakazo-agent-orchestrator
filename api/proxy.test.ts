import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import proxy from "./proxy.js";

const ORIGIN = "https://api.example.com";

function stubFetch() {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response("ok", { status: 200 });
    }),
  );
  return calls;
}

function rewrittenRequest(rewrittenPath: string) {
  return new Request(
    `https://app.example.com/api/proxy?__rakazo_path=${encodeURIComponent(rewrittenPath)}`,
  );
}

describe("Vercel API proxy", () => {
  beforeEach(() => {
    vi.stubEnv("RAKAZO_API_ORIGIN", ORIGIN);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("forwards an allowlisted RPC path to the API origin", async () => {
    const calls = stubFetch();
    const response = await proxy.fetch(
      new Request("https://app.example.com/rpc/threads/get?botId=1"),
    );
    expect(response.status).toBe(200);
    expect(calls).toEqual([`${ORIGIN}/rpc/threads/get?botId=1`]);
  });

  it("forwards a rewritten nested API path and strips the proxy query key", async () => {
    const calls = stubFetch();
    const response = await proxy.fetch(
      new Request(
        "https://app.example.com/api/proxy?__rakazo_path=/api/auth/sign-in/email&redirect=1",
      ),
    );
    expect(response.status).toBe(200);
    expect(calls).toEqual([`${ORIGIN}/api/auth/sign-in/email?redirect=1`]);
  });

  it("keeps the API origin base path when forwarding", async () => {
    vi.stubEnv("RAKAZO_API_ORIGIN", `${ORIGIN}/rakazo`);
    const calls = stubFetch();
    const response = await proxy.fetch(new Request("https://app.example.com/rpc/threads/get"));
    expect(response.status).toBe(200);
    expect(calls).toEqual([`${ORIGIN}/rakazo/rpc/threads/get`]);
  });

  it("rejects paths outside the allowlist without calling the API", async () => {
    const calls = stubFetch();
    const response = await proxy.fetch(new Request("https://app.example.com/api/dev/emails"));
    expect(response.status).toBe(404);
    expect(calls).toEqual([]);
  });

  it.each([
    "/rpc/../admin",
    "/rpc/../../admin",
    "/rpc/%2e%2e/admin",
    "/rpc/%252e%252e/admin",
    "/rpc/%25252e%25252e/admin",
    "/rpc/..%2fadmin",
    "/rpc/..%5cadmin",
    "/rpc/./admin",
    "/health/../admin",
  ])("rejects path traversal in the rewritten path: %s", async (rewrittenPath) => {
    const calls = stubFetch();
    const response = await proxy.fetch(rewrittenRequest(rewrittenPath));
    expect(response.status).toBe(404);
    expect(calls).toEqual([]);
  });

  it("rejects a rewritten path that escapes the API origin base path", async () => {
    vi.stubEnv("RAKAZO_API_ORIGIN", `${ORIGIN}/rakazo`);
    const calls = stubFetch();
    const response = await proxy.fetch(rewrittenRequest("/rpc/../../admin"));
    expect(response.status).toBe(404);
    expect(calls).toEqual([]);
  });

  it.each([
    "/rpc/../api/dev/emails",
    "/rpc/%2e%2e/api/dev/emails",
    "/rpc/%252e%252e/api/dev/emails",
    "/rpc/..%2fapi%2fdev%2femails",
    "/rpc/..%5capi%5cdev%5cemails",
  ])("rejects path traversal in the request path: %s", async (path) => {
    const calls = stubFetch();
    const response = await proxy.fetch(new Request(`https://app.example.com${path}`));
    expect(response.status).toBe(404);
    expect(calls).toEqual([]);
  });
});
