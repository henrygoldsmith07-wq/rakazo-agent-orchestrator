import { cp, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(repoRoot, "apps", "web", "dist");
const output = path.join(repoRoot, "dist");

await rm(output, { recursive: true, force: true });
await cp(source, output, { recursive: true, force: true });
console.log(`Staged Vercel output from ${source} to ${output}`);
