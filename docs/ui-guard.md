# UI guard — the recurring miss classes

One scripted check covers the classes of mistake this repo has already shipped once:
`pnpm check:ui-guard` (`scripts/check-ui-guard.mjs`). CI runs it in the Lint job, so a
PR that reintroduces a class fails the check instead of a reviewer catching it by hand.

| Check | Miss class | Fix when it fails |
| --- | --- | --- |
| `i18n` | a `<Trans>` literal or `t` template in `apps/web` has no entry in `apps/web/src/locales/en/messages.po` — a new string shipped untranslated | `pnpm --filter @rakazo/web intl:extract`, then translate the new msgid into all eight catalogs under `apps/web/src/locales/` |
| `legacy-css` | a dead legacy CSS property (`-ms-overflow-style`, IE11 / legacy Edge only) in `packages/ui-web` | remove it; `scrollbar-width` and `::-webkit-scrollbar` cover current browsers |

## Baseline

`scripts/ui-guard-baseline.json` is the list of msgids that were already missing from the
English catalog when the check was added (69 at the time). Shrink it, never grow it: a new
msgid that is not in the catalog and not in the baseline fails the check.

## Adding a class

When a miss ships a second time, add a check for it here rather than a note in the brief.
The script has no dependencies so it runs anywhere `node` does.
