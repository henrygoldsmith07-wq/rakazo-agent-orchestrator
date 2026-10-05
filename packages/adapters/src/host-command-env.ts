/**
 * Environment handed to commands a bot runs on the trusted host computer
 * (`SANDBOX_PROVIDER=desktop` / `computerHost: this-mac`).
 *
 * The host sandbox is the one place where a bot's command runs in the API
 * server's own OS process tree. Passing `process.env` through wholesale handed
 * every command the deployment's master secrets — `ENCRYPTION_KEY`,
 * `BETTER_AUTH_SECRET`, `SANDBOX_SUPERVISOR_TOKEN`, `SCREEN_PROXY_SECRET`, and
 * every integration/API key — so a single prompt-injected `shell` could read
 * them with `env` and exfiltrate them through any connected tool.
 *
 * Secrets a bot is genuinely meant to use reach it through the encrypted
 * run-secret store and the approved connector calls, not through the ambient
 * process environment. This module therefore builds a minimal, explicit
 * allowlist so the host boundary never carries more than a command needs to
 * run.
 */

/** Vars a host command needs to resolve binaries, locale, and a writable temp dir. */
const HOST_COMMAND_ENV_ALLOWLIST = [
  "PATH",
  "HOME",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TMPDIR",
  "TEMP",
  "TMP",
  "USER",
  "LOGNAME",
  "SHELL",
  "TERM",
  "DISPLAY",
  "XAUTHORITY",
  "XDG_RUNTIME_DIR",
  "XDG_SESSION_TYPE",
  "XDG_DATA_HOME",
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
  // Common POSIX toolchain vars that are not credentials but change behavior.
  "TZ",
  "SSL_CERT_DIR",
  "SSL_CERT_FILE",
  "NODE_EXTRA_CA_CERTS",
  "http_proxy",
  "https_proxy",
  "no_proxy",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  // Apple/Linux windowing hints used by GUI helpers the bot may launch.
  "ELECTRON_RUN_AS_NODE",
] as const;

/**
 * Names that must never reach a bot's host command even if someone adds a broad
 * prefix rule later. Matched case-insensitively as substrings so derived names
 * (`*_API_KEY`, `*_TOKEN`, `*_SECRET`, `*_PASSWORD`) are also excluded.
 */
const SECRET_NAME_SUBSTRINGS = [
  "SECRET",
  "TOKEN",
  "PASSWORD",
  "PASSWD",
  "APIKEY",
  "API_KEY",
  "CREDENTIAL",
  "ENCRYPTION",
  "PRIVATE_KEY",
  "SESSION",
  "COOKIE",
  "AUTH",
  "SIGNING",
];

function isSecretName(name: string): boolean {
  const upper = name.toUpperCase();
  return SECRET_NAME_SUBSTRINGS.some((fragment) => upper.includes(fragment));
}

/**
 * Build the environment for a single host command.
 *
 * Starts from the allowlist and additionally permits explicitly requested,
 * caller-vetted names (e.g. a specific non-secret config the bot needs). Any
 * requested name that looks like a secret is dropped so this function can never
 * be talked into leaking one.
 */
export function hostCommandEnv(
  source: NodeJS.ProcessEnv = process.env,
  extraAllow: readonly string[] = [],
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  const allowed = new Set<string>([...HOST_COMMAND_ENV_ALLOWLIST, ...extraAllow]);
  for (const name of allowed) {
    const value = source[name];
    if (typeof value === "string" && value.length > 0) env[name] = value;
  }
  // Belt-and-braces: even if an allowlisted or extra name ever matched a secret
  // fragment (a future edit, a custom var), never emit it.
  for (const name of Object.keys(env)) {
    if (isSecretName(name)) delete env[name];
  }
  return env;
}

export { HOST_COMMAND_ENV_ALLOWLIST };
