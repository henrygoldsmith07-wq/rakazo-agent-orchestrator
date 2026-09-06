import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(repoRoot, ".env");
const envExamplePath = path.join(repoRoot, ".env.example");
const argumentsList = new Set(process.argv.slice(2));
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

if (argumentsList.has("--help") || argumentsList.has("-h")) {
  console.log(`Rakazo setup\n
Usage: pnpm setup [options]\n
Options:\n  --no-start              Prepare dependencies and the database without starting dev servers.\n  --skip-sandbox          Skip building the local Docker computer image.\n  --allow-public-openai   Set RAKAZO_OPENAI_COMPAT_ALLOW_PUBLIC=1 in .env.\n  --help                  Show this help.\n`);
  process.exit(0);
}

function run(command, commandArguments, label) {
  console.log(`\n> ${label}`);
  execFileSync(command, commandArguments, { cwd: repoRoot, stdio: "inherit" });
}

function requireCommand(command, commandArguments, message) {
  const result = spawnSync(command, commandArguments, {
    cwd: repoRoot,
    stdio: "ignore",
    windowsHide: true,
  });
  if (result.error || result.status !== 0) throw new Error(message);
}

function randomHex(bytes = 32) {
  return randomBytes(bytes).toString("hex");
}

function readEnvLines() {
  if (!existsSync(envPath)) {
    if (!existsSync(envExamplePath)) throw new Error("Could not find .env.example");
    copyFileSync(envExamplePath, envPath);
    console.log("Created .env from .env.example.");
  }
  return readFileSync(envPath, "utf8").split(/\r?\n/);
}

function envValue(lines, key) {
  const prefix = `${key}=`;
  const line = lines.find((candidate) => candidate.trimStart().startsWith(prefix));
  return line?.slice(line.indexOf("=") + 1).trim() ?? "";
}

function setEnvValue(lines, key, value) {
  const pattern = new RegExp(`^\\s*${key.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}\\s*=`);
  const index = lines.findIndex((line) => pattern.test(line));
  if (index === -1) lines.push(`${key}=${value}`);
  else lines[index] = `${key}=${value}`;
}

function needsSecret(key, value) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("replace-with") || trimmed.includes("change-me")) return true;
  return key === "ENCRYPTION_KEY" && !/^[0-9a-f]{64}$/i.test(trimmed);
}

function prepareEnv() {
  const lines = readEnvLines();
  for (const key of [
    "BETTER_AUTH_SECRET",
    "ENCRYPTION_KEY",
    "SCREEN_PROXY_SECRET",
    "SANDBOX_SUPERVISOR_TOKEN",
  ]) {
    const current = envValue(lines, key);
    if (needsSecret(key, current)) setEnvValue(lines, key, randomHex());
  }
  if (!envValue(lines, "SANDBOX_PROVIDER")) setEnvValue(lines, "SANDBOX_PROVIDER", "docker");
  if (argumentsList.has("--allow-public-openai")) {
    setEnvValue(lines, "RAKAZO_OPENAI_COMPAT_ALLOW_PUBLIC", "1");
  }
  writeFileSync(envPath, `${lines.join("\n").replace(/\n+$/, "")}\n`, { mode: 0o600 });
  console.log("Local environment is ready; secrets were generated locally and not printed.");
  return envValue(lines, "SANDBOX_PROVIDER").toLowerCase();
}

try {
  const provider = prepareEnv();
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (!Number.isInteger(nodeMajor) || nodeMajor < 22) {
    throw new Error("Node.js 22 or newer is required.");
  }
  requireCommand(
    pnpm,
    ["--version"],
    "pnpm is required. Run `corepack enable` or install pnpm 9, then run setup again.",
  );
  requireCommand("docker", ["--version"], "Docker Desktop/Engine is required for the local stack.");
  requireCommand(
    "docker",
    ["info"],
    "Docker is installed but not running. Start Docker Desktop, then run setup again.",
  );

  run(pnpm, ["install"], "Install dependencies");
  run(
    "docker",
    [
      "compose",
      "--env-file",
      ".env",
      "-f",
      "infra/compose/docker-compose.yml",
      "up",
      "postgres",
      "-d",
    ],
    "Start PostgreSQL",
  );
  run(pnpm, ["db:generate"], "Generate the Prisma client");
  run(pnpm, ["db:migrate"], "Apply database migrations");

  if (provider === "docker" && !argumentsList.has("--skip-sandbox")) {
    run(pnpm, ["sandbox:build"], "Build the local computer image");
  } else {
    console.log("Skipping the local computer image because SANDBOX_PROVIDER is not docker.");
  }

  if (argumentsList.has("--no-start")) {
    console.log("\nSetup complete. Start Rakazo later with `pnpm dev`.");
  } else {
    run(pnpm, ["dev"], "Start Rakazo");
  }
} catch (error) {
  console.error(`\nSetup failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
