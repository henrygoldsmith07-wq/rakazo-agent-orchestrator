# Design rules — unslop the UI

Ten rules for every interface in this repo: the web app, the marketing site, the desktop shell, and the mobile app. They come from @gkurttech's "How to unslop your UI, part 1" and are enforced in review.

1. **No colored left borders.** No colored accent bar on the left of a card, list row, callout, or alert. Use spacing, weight, a neutral `border-border`, or a plain background instead.
2. **Delete extra text.** Cut every word that does not help the user act or understand: helper sentences that repeat the label, eyebrows above headings, subtitles under headings, "please note", filler. If a label says it, the paragraph under it is usually redundant.
3. **Never nest modals.** A dialog opened from inside a dialog (a picker inside a form inside a modal) is a slop tell. Use one layer: inline expansion, a popover, a separate page, or a sheet. Overlays in `apps/web` render at the top level of `Shell.tsx`; multi-step flows swap content inside one dialog.
4. **Write plain copy.** Short, concrete, human words. No jargon, no marketing voice, no "seamlessly", "effortlessly", "unlock", "supercharge", no exclamation marks. Say what the thing does and what happens next. Render translated labels, never raw enum values.
5. **Critique it, then delete more.** After the first pass, review the screen like a picky designer: name what is unnecessary and remove it. Repeat until nothing is left that does not earn its place.
6. **Badges are for exceptions.** Status pills, chips, and badges only for the unusual state (e.g. "Needs you", "Coming soon", "Failed"), not for every row. Normal states are plain text; a badge on everything means nothing.
7. **No layout shift.** Reserve space for images, fonts, async data, and banners (fixed aspect boxes, skeletons with the final size, `font-display` handling) so nothing jumps when content loads.
8. **Make the full row clickable.** A list row is one target — the whole row is the link or button (with hover and focus state), not a small "View" button repeated on the right.
9. **Study real apps.** Copy the patterns of real, well-made products in the niche (Linear, Stripe, Notion, Vercel, Apple) — spacing, type scale, table density, empty states — instead of inventing a look.
10. **Use one skeleton.** One loading skeleton style across the app: the shared `Skeleton` in `packages/ui-web` (`animate-pulse rounded-md bg-muted`), shaped like the content it replaces. Do not add a second placeholder style per screen.

## Applying them

- Audit each screen you touch against all ten rules; list violations with file and line.
- Fix violations in the same change, and record before/after in the PR description.
- Reuse `@rakazo/ui-web` primitives and semantic tokens; do not add a one-off badge, skeleton, or accent bar.
- The marketing site (`apps/www`) follows the same rules: no eyebrows, no badges for normal states, plain copy.
