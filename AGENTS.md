# IronRank Project Guide

## Project purpose

IronRank is a gamified strength-ranking web app. The MVP lets users enter bodyweight and four core lifts, calculate a relative strength score, receive an Iron-to-Titan tier, inspect next-rank targets, and view a leaderboard.

This directory is currently a standalone vanilla HTML/CSS/JavaScript prototype:

- `index.html` — document structure, navigation, calculator, result, and leaderboard markup.
- `styles.css` — complete design system and responsive layout.
- `app.js` — prototype-only ranking, unit conversion, navigation, local profile, share, and demo leaderboard behavior.
- `smoke-check.ps1` — basic structural JavaScript syntax smoke check.

Do not treat `app.js` ranking constants or `SEED` leaderboard entries as a production formula or dataset.

## Brand and visual direction

- Brand: **IronRank**, also described as **The Iron Leaderboard**.
- Product tone: competitive, disciplined, athletic, cinematic, and data-led. Avoid bodybuilding clichés, generic purple gradients, excessive glow, or playful/friendly UI.
- Base background: `#0F1115` (obsidian).
- Elevated surfaces: `#171A20` and `#1D2129`.
- Borders: `#2A2E36` and `#3A404B`.
- Primary text: `#F7F8FA`.
- Muted text: `#9CA3AF`.
- Titan accent/action color: `#F05A37`.
- Success color: `#34D399`.
- Use `#0F1115` as the page theme/color-scheme baseline.

### Typography

- Display: `Barlow Condensed`, with `Impact` and sans-serif fallbacks.
- Display roles: section titles, rank names, scores, badge text, and brand name.
- Body: `IBM Plex Sans`, with system and sans-serif fallbacks.
- Preserve tabular numerals for scores, totals, rank columns, and lift comparisons.
- Use narrow, uppercase display treatments intentionally; avoid oversized body copy or excessive all-caps.

### Tier colors

- Iron: `#A6A8AA`
- Bronze: `#C47A4B`
- Silver: `#CED5DC`
- Gold: `#F2C14E`
- Diamond: `#65DDEB`
- Titan: `#F05A37`

Six-score tier thresholds in the prototype: Iron `0–19`, Bronze `20–39`, Silver `40–59`, Gold `60–79`, Diamond `80–94`, Titan `95–100`. Preserve these UI labels unless the ranking model is deliberately and explicitly replaced.

### Shape and motion

- Prefer `4px` or small precise radii, thin borders, chamfered or angular accents, and restrained metal textures.
- Use dark elevation rather than white cards or overly soft shadows.
- Primary actions use Titan orange.
- Rank reveals and tier changes may animate, but motion must be interruptible and respect `prefers-reduced-motion`.
- Favor `transform` and `opacity` transitions. Do not introduce continuous pulsing or autoplay content that hides control or remains distracting.

## Existing HTML compatibility contract

When upgrading functionality, preserve current IDs and hooks unless a coordinated migration updates `app.js`, styles, tests, and this document together.

### Page and navigation IDs

- `mainContent` — main content landmark and skip-link target.
- `menuToggle` — mobile menu button.
- `mainNav` — main navigation container.
- `demoProfileBtn` — demo local-profile action.
- `page-home` — home view/page.
- `page-calculator` — calculator view/page.
- `page-leaderboard` — leaderboard view/page.
- `heroCta` — primary home calculator call to action.

### Calculator and unit IDs

- `bodyweight`, `sex`, `bench`, `squat`, `deadlift`, `ohp` — required calculator inputs.
- `calcBtn` — calculate/recalculate button.
- `formError` — inline calculation validation/status message.
- `previewScore`, `previewBar`, `previewTier` — live estimate area.
- `ringProgress` — SVG ring progress element.
- `resultRing` — rank result ring wrapper.

### Rank result IDs

- `resultSection` — result section revealed after calculation.
- `resultTier`, `resultScore`, `resultPercentile` — rank summary.
- `resultTotal`, `resultRatio`, `resultBw` — aggregate and bodyweight data.
- `liftBreakdown` — per-lift result container.
- `nextTierPill`, `nextIntro`, `nextTargets` — next-tier messaging and targets.
- `shareBtn`, `saveBtn`, `shareMsg` — sharing and demo-save actions.

### Leaderboard and board IDs

- `tiersGrid` — dynamic tier cards.
- `homeBoard` — home leaderboard preview.
- `leaderboardTable` — full leaderboard container.
- `filterLift`, `filterTier`, `searchName` — leaderboard filters.
- `heroRankCard` — hero rank preview card.

### Existing `data-` attributes

- `data-nav="home|calculator|leaderboard"` — navigation targets.
- `data-page="home|calculator|leaderboard"` — page view markers.
- `data-unit="kg|lb"` — unit toggle values.
- `data-unit-tag` — elements displaying the active weight unit.
- `data-count` — counter values on the home hero.
- `data-width` — dynamically assigned percentage width for lift bars.

### Existing class compatibility

Preserve these broadly shared classes because `styles.css` and `app.js` depend on them:

- Layout/brand: `skip-link`, `site-header`, `brand`, `brand-mark`, `brand-name`, `main-nav`, `main-nav.open`, `menu-toggle`, `page`, `page-active`, `section`, `section-head`, `section-title`, `section-lead`.
- Navigation/actions: `nav-link`, `nav-link.active`, `nav-link-ghost`, `btn`, `btn-primary`, `btn-secondary`, `btn-full`, `btn-small`.
- Home: `hero`, `hero-copy`, `hero-title`, `hero-title-line`, `hero-visual`, `hero-actions`, `hero-stats`, `rank-card-hero`, `ticker`, `ticker-track`, `steps-grid`, `step-card`, `tiers-grid`, `tier-card`, `preview-board`, `final-cta`.
- Calculator: `calc-layout`, `calc-form`, `card`, `card-head`, `unit-toggle`, `unit-btn`, `unit-btn.active`, `form-grid`, `field`, `field-label`, `input-wrap`, `form-error`, `form-actions`, `side-card`, `check-list`.
- Result: `result-layout`, `result-badge-card`, `result-ring`, `ring-svg`, `ring-inner`, `result-meta`, `lift-breakdown`, `lift-row`, `lift-bar`, `lift-bar-fill`, `next-targets`, `next-row`.
- Leaderboard: `board-controls`, `filter-group`, `filter-select`, `board`, `board-table`, `tier-pill`, `score-cell`, `you-badge`, `empty-board`.
- State/reveal: `hidden`, `reveal`, `reveal.visible`, `loading`, `active`.

### Compatibility rules

- Do not remove or rename existing IDs/classes/`data-*` hooks without a migration in `app.js` and `styles.css`.
- Prefer extending markup and CSS over replacing the prototype structure.
- Keep the three-page shell (`home`, `calculator`, `leaderboard`) until a framework migration explicitly replaces it.
- Keep dynamic containers (`tiersGrid`, `homeBoard`, `leaderboardTable`, `liftBreakdown`, `nextTargets`) stable for JavaScript rendering.
- Escape user and profile names before inserting HTML. Never insert untrusted values directly into `innerHTML`.

## Clean code standards

- Write small, single-purpose functions and descriptive names.
- Keep constants and ranking weights in clearly labeled configuration rather than scattering magic numbers.
- Use strict value checks for backend/API payloads and normalize values to kilograms on the server or shared domain layer.
- Separate input parsing, validation, ranking logic, rendering, and persistence.
- Remove only the smallest amount of code needed to solve a task; avoid framework/dependency churn for static functionality.
- Do not add abstractions until at least two real callers need them.
- Add no secret values, auth tokens, credentials, or environment-specific URLs to source files.
- Keep ranking calculations server-owned in production; never accept a client-supplied tier or score as authoritative.
- Preserve an audit trail for rank snapshots and clearly label demo/self-reported/verified values.
- Add comments only for non-obvious formulas or intentional compatibility shortcuts.
- Use `node --check app.js` or the project smoke check for JavaScript syntax verification.
- Run lightweight browser checks after UI changes: load, calculator error, unit conversion, rank reveal, leaderboard filtering, and share/save behavior.

## Layout and responsive rules

- Develop mobile-first, then expand with 760px, 980px, and 1120px breakpoints already present in `styles.css`.
- The default layout must remain usable at 320px width.
- Use no horizontal page overflow. The leaderboard table may scroll within its own `.board` container.
- At mobile widths:
  - Keep the fixed header within reach and accessible.
  - Use the existing menu toggle rather than hidden or hover-only navigation.
  - Stack primary actions and use full-width buttons where the existing CSS does so.
  - Convert calculator fields to a clear one-column flow.
  - Prioritize the rank result before supporting details.
- At desktop widths:
  - Preserve the hero split, dense leaderboard, and two-column calculator/result layouts.
  - Avoid wide text blocks; cap key content while maintaining readable tables.
- Respect safe areas, text scaling, and 200% zoom. Sticky/fixed controls must not cover focused elements.
- Use CSS Grid/Flexbox and intrinsic sizing rather than JavaScript layout measurement.

## Accessible controls and forms

- Start all form controls with a visible or associated `<label>` and a meaningful `name`.
- Use `type="number"`, `inputmode="decimal"`, required constraints, and real unit labels.
- Preserve `aria-invalid="false"` initially and set `aria-invalid="true"` only after a validation state is visible.
- Link visible field errors with `aria-describedby` while the error is active; do not reference hidden error text prematurely.
- Keep `formError` as one polite live region for calculation feedback.
- On submit failure, move focus to the first invalid field or provide a clearly linked error summary.
- Use `<button>` for actions and `<a href>` for navigation; never make a `<div>` or `<span>` clickable without semantic replacement.
- Icon-only controls need `aria-label`; decorative SVG/icons must use `aria-hidden="true"` or a meaningful role/label only when the graphic communicates information.
- Every interactive element needs a visible `:focus-visible` state; do not remove outlines without an equivalent replacement.
- Minimum touch targets should be 44px tall. Use the existing header/menu and button sizing rules consistently.
- Validation must be announced politely, not as a disruptive alert for every keystroke.
- Rank colors must never be the only rank indicator: include tier name and numeric score.
- The leaderboard must remain understandable when CSS or tier colors are unavailable.
- Header, menu, modal, and fixed-element keyboard behavior must preserve focus, and no drawer should be open for keyboard users by accident.
- Decorative ticker and reveal motion must stop or become static under `prefers-reduced-motion`.
- Keep async status updates in appropriate `role="status"` or `aria-live="polite"` regions.

## Security and data handling

- Treat all leaderboard and profile values as untrusted input.
- Normalize and validate number ranges at the trust boundary.
- Never expose credentials or database state to the browser.
- In production, keep account identity server-side and require authentication for profile writes.
- Do not store passwords or sensitive medical/fitness details unnecessarily.
- Maintain privacy controls before adding public profiles or exact health/weight data.
- The prototype `localStorage` profile is temporary and must not be considered an account or authoritative record.

## Existing product copy and behavior

- Primary CTA: **Calculate My Rank**.
- Core lifts: Bench, Squat, Deadlift, and Overhead Press.
- Total rank should be described as a demo/relative strength estimate until a real formula is approved.
- Safety copy: ranking is for motivation and is not medical advice.
- Share should copy or use the platform share sheet; save is browser-local only in the current prototype.
- Leaderboard copy must continue to distinguish demo rankings from verified production rankings.

## Future backend integration

The planned Cloudflare MVP should add D1-backed profiles and rank snapshots, server-side ranking, passwordless authentication, and leaderboard queries. Until those endpoints exist:

- Keep the local demo behavior isolated behind clear functions.
- Do not mix demo seed entries with authenticated user entries in a way that lets client code claim a server ranking.
- Upgrade `app.js` incrementally; do not remove compatibility hooks until a backend-ready replacement is complete and verified.
