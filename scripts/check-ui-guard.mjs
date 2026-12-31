#!/usr/bin/env node
// One scripted check for the recurring UI miss classes in this repo.
// Run with: pnpm check:ui-guard
// 1. Every <Trans> literal and t`...` template in apps/web exists in the English catalog.
//    Known gaps live in scripts/ui-guard-baseline.json; a new gap fails this check.
// 2. No dead legacy CSS properties (-ms-overflow-style) in packages/ui-web.

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const problems = [];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === ".turbo") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function unescapePo(value) {
  return value.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}

const normalize = (text) => text.replace(/\s+/g, " ").trim();
const baselinePath = join(root, "scripts/ui-guard-baseline.json");

const enCatalog = join(root, "apps/web/src/locales/en/messages.po");
const enIds = new Set();
for (const match of readFileSync(enCatalog, "utf8").matchAll(/^msgid "((?:[^"\\]|\\.)*)"$/gm)) {
  enIds.add(unescapePo(match[1]));
}

const msgids = new Set();
for (const file of walk(join(root, "apps/web/src")).filter((path) => path.endsWith(".tsx"))) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/<Trans(?:\s[^>]*)?>([^<>{}]+)<\/Trans>/g)) {
    const id = normalize(match[1]);
    if (id) msgids.add(id);
  }
  for (const match of text.matchAll(/\bt`([^`${}]+)`/g)) {
    const id = normalize(match[1]);
    if (id) msgids.add(id);
  }
}

const missing = [...msgids].filter((id) => !enIds.has(id)).sort();
if (process.argv.includes("--write-baseline")) {
  writeFileSync(baselinePath, JSON.stringify(missing, null, 2) + "\n", "utf8");
  console.log(
    "UI guard: wrote " + missing.length + " known gaps to scripts/ui-guard-baseline.json",
  );
  process.exit(0);
}

const baseline = new Set(JSON.parse(readFileSync(baselinePath, "utf8")));
for (const id of missing) {
  if (!baseline.has(id)) {
    problems.push(
      'i18n: msgid "' +
        id +
        '" is used in apps/web but missing from apps/web/src/locales/en/messages.po (run pnpm --filter @rakazo/web intl:extract)',
    );
  }
}

const legacyProperties = ["-ms-overflow-style"];
for (const file of walk(join(root, "packages/ui-web/src")).filter((path) =>
  path.endsWith(".css"),
)) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    for (const property of legacyProperties) {
      if (line.includes(property)) {
        problems.push(
          "legacy-css: " + relative(root, file) + ":" + (index + 1) + " uses " + property,
        );
      }
    }
  });
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error("\n" + problems.length + " UI guard problem(s) found");
  process.exit(1);
}

console.log("UI guard: ok (" + msgids.size + " msgids checked against the English catalog)");
