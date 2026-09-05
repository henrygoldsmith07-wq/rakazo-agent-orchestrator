import { cp, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(repoRoot, "apps", "web", "dist");
const outputs = [path.join(repoRoot, "dist"), path.join(repoRoot, "apps", "api", "dist")];

for (const output of outputs) {
  await rm(output, { recursive: true, force: true });
  await cp(source, output, { recursive: true, force: true });
}
console.log(`Staged Vercel output from ${source} to ${outputs.join(" and ")}`);
