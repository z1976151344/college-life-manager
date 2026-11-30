# College Living Expense Manager Experience Optimization Implementation Plan

> For agentic workers: execute tasks inline with the executing-plans skill. Each task has a review checkpoint; no subagents are used.

**Goal:** Remove achievements and make the mobile spending, statistics, insight, budget adjustment, and category experience clearer without losing user data.

**Architecture:** Keep the existing single-file Vanilla HTML/CSS/JS PWA and localStorage model. Update index.html incrementally, keep old achievement keys inert for backup compatibility, and use the existing Playwright/Edge end-to-end harness for regression checks.

**Tech Stack:** HTML, CSS, vanilla JavaScript, Service Worker, Node.js, Playwright, Microsoft Edge.

**Spec:** docs/superpowers/specs/college-life-manager-experience-optimization.md

## Global Constraints

- Keep the existing six first-level categories; add only children under them.
- Preserve user expense, budget, savings, preference, and backup data.
- Preserve launch timing, Z + LIFE artwork, dark fintech background, theme tokens, and established animation structure; make only local visual refinements.
- Do not add runtime dependencies, backend services, or new storage schema.
- Treat dates without ledger entries as unknown, not zero spend.
- Update the Service Worker cache version when shipped files change.
- Publish to the existing GitHub Pages default branch only after verification and review.

---

### Task 1: Build a focused, portable regression harness

**Files:**
- Modify: tools/e2e.mjs
- Test: tools/e2e.mjs

**Interfaces:**
- The harness derives the project root from import.meta.url.
- The harness opens a local app.local origin and provides deterministic localStorage fixtures.
- The test run fails with named checks and exits nonzero when an expected behavior is absent.

- [x] Replace the obsolete fixed project root with fileURLToPath(import.meta.url) and a parent-directory resolve.
- [x] Replace achievement-success scenarios with assertions for four primary nav buttons, inert legacy achievement data, contextual page access, category additions, record-day statistics, evidence-based budget states, and legacy expense preservation.
- [x] Keep protected regression checks for splash/logo timing, dark theme, accounting, weekly/monthly review, backup export, and deleting an expense.
- [x] Run node tools/e2e.mjs against the unchanged app and record expected failures for the new UI behaviors.

### Task 2: Remove achievement runtime and simplify navigation

**Files:**
- Modify: index.html
- Test: tools/e2e.mjs

**Interfaces:**
- Primary navigation targets homePage, recordPage, budgetPage, and statsPage.
- openPage(pageId) highlights a child page’s parent tab when pageId is insightPage or budgetAssistantPage.
- Existing achievement localStorage keys remain untouched and are never read or written by the running UI.

- [x] Remove achievement-only home/page markup, nav button, CSS, element references, rendering, event listeners, XP/challenge/filter handlers, and record-event calls.
- [x] Keep shared budget history, savings history, review history, and data backup code.
- [x] Move the manual stage-summary editor into insights; Task 10 later replaces it with generated summaries and removes the legacy key.
- [x] Add a visible stats-to-insight entry and an insight-to-stats return action.
- [x] Add a visible budget-to-assistant entry and an assistant-to-budget return action.
- [x] Run the focused regression harness; verify old achievement keys remain byte-for-byte unchanged after startup and backup export.

### Task 3: Expand existing category children

**Files:**
- Modify: index.html
- Test: tools/e2e.mjs

**Interfaces:**
- CATEGORY_TREE remains the single source for record category buttons and report labels.
- getExpenseGroup(item) continues mapping legacy first-level names.

- [x] Add only the child labels listed in the spec to CATEGORY_TREE.
- [x] Keep the milk tea alias mapped to nonmeal and keep all current legacy aliases.
- [x] Seed legacy categories and verify they remain visible in expense history and aggregate under the same six parents.
- [x] Verify each new category button is selectable and saved as its parent plus child without affecting other category forms.

### Task 4: Rework statistics for reliable coverage and clear hierarchy

**Files:**
- Modify: index.html
- Test: tools/e2e.mjs

**Interfaces:**
- calculateStatistics() returns logged spending totals, distinct expense dates, recorded-day average, category summaries, and recorded-day totals.
- renderStats() renders only facts supported by the ledger and no calendar-day forecast.

- [x] Add test fixtures with two recorded dates separated by unrecorded dates; assert the average divides by two recorded dates.
- [x] Render “尚未记录” instead of a numeric zero for a date with no expense entries.
- [x] Reorganize markup into summary, expandable category detail, recorded-day trend, and transaction review sections.
- [x] Remove duplicate summary figures and the misleading month-end projection.
- [x] Show recorded-entry count, distinct recorded-day count, category amount/count/share, max recorded day, largest entry, regret totals, and weekly/monthly review actions.
- [x] Make both review summaries use recorded-day counts for daily averages, and label values as recorded spending.
- [x] Run E2E checks for empty month and sparse dates; confirm absent dates never appear as zero-value observations.

### Task 5: Make insight and budget advice evidence-based

**Files:**
- Modify: index.html
- Test: tools/e2e.mjs

**Interfaces:**
- Insight cards include the period and amounts/counts used to derive each statement.
- Budget suggestion generation returns either evidence-backed suggestions or a clear insufficient-data state.
- Applying a suggestion changes one setting and appends one history record.

- [x] Replace repeated insight summary cards with concise record-backed category and day observations.
- [x] Keep the migrated manual stage-summary editor available on the insight page.
- [x] Stop generating suggestions when the comparison months lack category entries.
- [x] Use actual historical ledger amounts; do not divide by current budgets to report historical usage.
- [x] Render zero current budget with positive spending as “尚未设置预算” and show the logged amount.
- [x] Keep one-action-per-suggestion behavior and preserve before/after adjustment history.
- [x] Verify insufficient data, zero budget, valid comparison data, single adoption, and duplicate-application behavior in E2E.

### Task 6: Apply restrained visual polish and invalidate old PWA cache

**Files:**
- Modify: index.html
- Modify: service-worker.js
- Modify: tools/screenshot.mjs
- Test: tools/e2e.mjs

**Interfaces:**
- Existing theme tokens and splash/logo/animation rules remain the source of truth.
- Service Worker uses a new monotonically increasing cache identifier.

- [x] Normalize card hierarchy, spacing, headings, empty states, focus states, and minimum tap targets for narrow screens.
- [x] Improve dark-mode native control rendering, placeholder contrast, keyboard focus visibility, budget progress labels, and health status markers without replacing the theme.
- [x] Ensure the new subpage route remains readable and the correct parent tab stays active.
- [x] Keep existing theme and motion behavior; add no decorative animation.
- [x] Bump CACHE_NAME from college-life-manager-v29 to college-life-manager-v30.
- [x] Make the screenshot helper derive the repository root from its own location and capture the remaining user-facing pages instead of the removed achievement page.
- [x] Capture local mobile screenshots for home, stats, insights, budget, and budget assistant in light and dark themes; inspect for clipping and hierarchy defects.

### Task 7: Verify, review, and publish

**Files:**
- Review: index.html, service-worker.js, tools/e2e.mjs, spec and plan documents

**Interfaces:**
- E2E output lists named pass/fail checks.
- GitHub Pages is updated from the default branch after the final commit reaches origin/main.

- [x] Run node tools/e2e.mjs and resolve all regressions.
- [x] Run git diff --check and review the complete diff for unrelated changes, removed protected features, and unsafe DOM insertion.
- [x] Confirm git status, current branch, and origin/main ancestry before publishing.
- [x] Commit the verified change and push to the authorized GitHub repository default branch.
- [x] Recheck the Pages URL and confirm the live page and Service Worker return the deployed version.

### Task 8: Refine date entry and existing splash motion

**Files:**
- Modify: index.html
- Modify: service-worker.js
- Modify: tools/e2e.mjs
- Modify: tools/screenshot.mjs
- Test: tools/e2e.mjs

- [x] Make the expense date a collapsed-by-default disclosure that shows the selected date, opens for edits, and closes after selection.
- [x] Refine the current splash frames with a subtle cyan color shift without changing the logo or timing configuration.
- [x] Replace the emergency category emoji that rendered as a missing glyph in Edge.
- [x] Add regression checks for date disclosure behavior, saved dates, emergency icon rendering, and the in-flight splash accent.
- [x] Capture and inspect the existing splash animation at rest and during frame contraction.
- [x] Bump the Service Worker cache identifier to v31.
- [x] Run the full regression suite, review the diff, and publish the follow-up.

### Task 9: Increase violet emphasis and refine splash focus

**Files:**
- Modify: index.html
- Modify: service-worker.js
- Modify: tools/e2e.mjs

- [x] Shift primary interface accents toward violet while retaining cyan as a secondary brand color and green for positive states.
- [x] Add a violet-led splash glow and stronger inward frame contraction without changing the logo or configured timing.
- [x] Retarget the existing splash color assertion to the violet motion accent.
- [x] Bump the Service Worker cache identifier to v32.
- [x] Review the visual result and diff.
- [x] Confirm the live Pages deployment.

### Task 10: Deepen evidence-based insights and automate stage summary

**Files:**
- Modify: index.html
- Modify: tools/e2e.mjs
- Modify: tools/screenshot.mjs
- Modify: spec and plan documents

- [x] Replace the manual editor with concise, automatically generated observations from recorded category and date data; retain milk tea detail in the nonmeal ranking.
- [x] Add same-period previous-month comparison only when both periods have recorded expenses.
- [x] Keep the nonmeal ranking available as a collapsed detail section and sort it by recorded amount.
- [x] Remove the old hand-written summary from the UI and local storage; skip it during backup restore.
- [x] Update existing regression expectations and dark-mode placeholder target for the removed editor.
- [x] Review the visual result and diff.
- [x] Publish the correction and confirm the live Pages deployment.

### Task 11: Improve category touch controls and purple desktop icons

**Files:**
- Modify: index.html, manifest.json, service-worker.js, tools/e2e.mjs
- Add: violet variants for the browser, PWA, maskable, and Apple touch icons
- Modify: spec and plan documents

- [x] Add a mobile touch regression for a 48px category disclosure control and open/close label sync; confirm it fails before implementation.
- [x] Keep native details/summary behavior and provide a clear 48px control with immediate press/open feedback.
- [x] Generate violet icon variants while preserving the Z + LIFE geometry; leave the splash asset and theme colors unchanged.
- [x] Point favicon, Apple touch icon, manifest, and offline app shell at the new variants; bump the cache identifier to v34.
- [x] Run the Playwright/Edge regression suite and confirm all 62 checks pass.
- [x] Review the light/dark mobile screenshots and icon assets.
- [x] Publish to main and confirm the live icon, cache version, and category UI.

### Task 12: Fix mobile disclosure, date details, splash palette, and glass surfaces

**Files:**
- Modify: index.html, service-worker.js, tools/e2e.mjs, tools/screenshot.mjs
- Add: icons/icon-splash-violet-512.png
- Modify: spec and plan documents

**Interfaces:**
- Statistics category rows use explicit buttons with synchronized `aria-expanded`, `aria-controls`, visible label, and hidden detail state.
- Recorded-day rows reveal only ledger entries for that date, including category, amount, and optional note.
- Liquid-glass surfaces retain a sufficiently opaque base and system preference fallbacks.

- [x] Replace the unreliable native category disclosure with an explicit button and verify actual open/close behavior through mobile touch taps.
- [x] Add expandable daily ledger details with 52px row targets and safe text rendering for notes.
- [x] Recolor the splash artwork toward violet/teal while preserving the original Z + LIFE silhouette and existing animation timing.
- [x] Apply restrained glass highlights to cards, date details, and bottom navigation; respect reduced motion and reduced transparency.
- [x] Remove the duplicate dark-mode amount-input focus outline and add a computed-style regression check.
- [x] Add tests for valid button content, mobile opening/collapsing, real ledger details, glass readability, and splash palette pixels.
- [x] Audit screenshot output in light/dark themes and on narrow mobile layouts; fix any visible focus or hierarchy issues found.
- [x] Run the complete Playwright/Edge suite: 125 checks passed, 0 failed; run syntax and diff checks.
- [x] Bump Service Worker cache identifier to v35 and prepare the verified deployment.

## Self-review

- Spec coverage: achievement removal and data retention are covered in Task 2; navigation in Task 2; categories in Task 3; statistics in Task 4; insight and assistant in Task 5; visual and cache requirements in Task 6; regression checks and deployment in Tasks 1 and 7.
- Historical data: no task rewrites prior expense records or deletes achievement storage keys.
- Protected visuals: every task inherits the constraint to preserve splash, Z + LIFE, dark mode, and established animation.
- Desktop/PWA icon recoloring affects only new icon variants; the original source asset and splash icon remain unchanged.
- Category disclosure uses a button with a visible 50px target and mobile-touch regression coverage; recorded-day rows expose true ledger details.
- Stage summaries derive from ledger entries; the old manual-summary key is removed on startup and excluded from backup restore/export.
- The latest focus-style regression checks computed outline and shadow, so nested input focus indicators cannot silently return.
- Glass surfaces preserve opaque/reduced-transparency fallbacks and do not change the established splash timing.
- No schema or dependency additions are planned.
