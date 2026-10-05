import { describe, expect, it } from "vitest";
import { HOST_COMMAND_ENV_ALLOWLIST, hostCommandEnv } from "./host-command-env.js";

const DEPLOYMENT_ENV: NodeJS.ProcessEnv = {
  PATH: "/usr/local/bin:/usr/bin",
  HOME: "/home/rakazo",
  LANG: "en_US.UTF-8",
  TMPDIR: "/tmp",
  // Everything below must never reach a bot command.
  ENCRYPTION_KEY: "encryption-key-should-not-leak",
  BETTER_AUTH_SECRET: "auth-secret-should-not-leak",
  SANDBOX_SUPERVISOR_TOKEN: "supervisor-should-not-leak",
  SCREEN_PROXY_SECRET: "screen-proxy-should-not-leak",
  RAKAZO_UPDATER_TOKEN: "updater-should-not-leak",
  COMPOSIO_API_KEY: "composio-should-not-leak",
  PIPEDREAM_CLIENT_SECRET: "pipedream-should-not-leak",
  OPENROUTER_API_KEY: "openrouter-should-not-leak",
  DATABASE_URL: "postgres://user:pass@localhost:5432/rakazo",
};

describe("hostCommandEnv", () => {
  it("keeps only allowlisted, non-secret variables", () => {
    const env = hostCommandEnv(DEPLOYMENT_ENV);
    expect(env.PATH).toBe("/usr/local/bin:/usr/bin");
    expect(env.HOME).toBe("/home/rakazo");
    expect(env.LANG).toBe("en_US.UTF-8");
  });

  it("never leaks deployment secrets", () => {
    const env = hostCommandEnv(DEPLOYMENT_ENV);
    for (const key of [
      "ENCRYPTION_KEY",
      "BETTER_AUTH_SECRET",
      "SANDBOX_SUPERVISOR_TOKEN",
      "SCREEN_PROXY_SECRET",
      "RAKAZO_UPDATER_TOKEN",
      "COMPOSIO_API_KEY",
      "PIPEDREAM_CLIENT_SECRET",
      "OPENROUTER_API_KEY",
      "DATABASE_URL",
    ]) {
      expect(env).not.toHaveProperty(key);
    }
  });

  it("drops a secret even if explicitly requested as an extra", () => {
    const env = hostCommandEnv(DEPLOYMENT_ENV, ["ENCRYPTION_KEY", "MY_API_TOKEN"]);
    expect(env).not.toHaveProperty("ENCRYPTION_KEY");
    expect(env).not.toHaveProperty("MY_API_TOKEN");
  });

  it("permits a non-secret extra name", () => {
    const env = hostCommandEnv({ ...DEPLOYMENT_ENV, MY_TOOL_HOME: "/opt/tool" }, ["MY_TOOL_HOME"]);
    expect(env.MY_TOOL_HOME).toBe("/opt/tool");
  });

  it("drops secret-looking names even inside the allowlist", () => {
    const env = hostCommandEnv({ PATH: "/usr/bin", XDG_SESSION_SECRET: "nope" }, [
      "XDG_SESSION_SECRET",
    ]);
    expect(env).not.toHaveProperty("XDG_SESSION_SECRET");
    expect(env.PATH).toBe("/usr/bin");
  });

  it("omits empty or unset allowlisted vars", () => {
    const env = hostCommandEnv({ PATH: "/usr/bin", LANG: "" });
    expect(env.PATH).toBe("/usr/bin");
    expect(env).not.toHaveProperty("LANG");
    expect(env).not.toHaveProperty("HOME");
  });

  it("keeps every allowlisted name free of secret fragments", () => {
    for (const name of HOST_COMMAND_ENV_ALLOWLIST) {
      const upper = name.toUpperCase();
      expect(["SECRET", "TOKEN", "PASSWORD", "API_KEY", "ENCRYPTION"]).not.toContain(upper);
    }
  });
});
