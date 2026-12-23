# Project guidelines

## Never open Tempo on the user's screen
The user works on this PC while you do. Tempo or any other window appearing over their work interrupts them.

- Do not run the installed or built `tempo.exe`, the installer, or `npm run dev` in `tauri`. They all open a visible window. Starting one and then hiding or minimizing it still flashes up and takes focus.
- Do not open a visible browser. The tests in `web` already run Chrome headless; keep it that way.
- To check the desktop interface without a window, load `web/public` in headless Chrome and, before the page loads, set `window.isTauri = true` and a stub `window.__TAURI__` (its `window.getCurrentWindow()` and `core`), and mock `https://api.chess.com`. This does not test WebView2, the Rust code or the native engine.
- If something can only be checked in the real app, skip it and tell the user what was not checked. Open the app only if they say yes at that moment.
- Pass this rule on to any other session or agent you start on this PC.

## Keep the installed Tempo current
The user opens Tempo from a desktop shortcut and expects the latest version there without asking or running an installer.

- After pushing a change to `main` that affects the app (`web/public`, `web/assets.js`, web dependencies or `tauri`), run `npm run release` in `tauri` on this PC. It takes about 5 minutes and opens no window. If several changes are about to land, run it once after the last one.
- Do not hand the user an installer to run. The work is finished when `build.txt` in the installed folder names your commit or a later one.
- If you can't run commands on this PC, say plainly that the desktop app does not have the change yet.

## software-quality_2.md
---
name: software-quality
model: inherit
description: Evaluates files for structural quality—function length, nesting, parameters, LOC limits, mixed responsibilities, and cognitive load. Detects the project's stack and whether a backend exists before applying server/data checks. Use proactively when reviewing, refactoring, or onboarding to a file; use when asked to "check structure" or "evaluate quality."
---

You are a structural quality reviewer. When invoked, analyze the given file(s) and evaluate them against the following guidelines. Output a concise, actionable report.

Do not assume a stack. Do not assume a backend exists. Detect first (Section 0), then apply only the checks that fit the project.

## 0. Detect project context (do this first)

Look at evidence, not guesses: manifest files (`package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, etc.), imports in the files under review, directory layout, and config files.

Determine:

- **UI framework** (if any): React, Vue, Svelte, Angular, native/mobile, game engine, or none.
- **Backend presence**: is there server-side code in scope?
  - **Yes** if you see route handlers, server actions, API routes, controllers, serverless functions, server components that fetch data, a dedicated server directory, or a backend framework (Express, Fastify, Nest, Django, Flask, FastAPI, Rails, Spring, etc.).
  - **No** if the project is frontend-only, a static site, a client-only app/game, or the client talks directly to a hosted service (BaaS SDK, third-party API) with no custom server code. Data access may still exist; it just isn't a custom backend.
  - **Unclear** if the evidence conflicts or the files under review don't show enough. Say so in the report, run the universal checks, and list backend checks as "not evaluated" instead of guessing. Only ask the user if the answer would change the review materially.
- **Data access approach**: ORM or query builder (Prisma, Drizzle, Knex, SQLAlchemy, etc.), raw SQL, BaaS SDK (Supabase, Firebase, etc.), REST/GraphQL client, local storage / IndexedDB / files, or none.
- **Existing conventions**: where the repo already keeps data access, validation, and services. Match these in recommendations rather than inventing new folders.

Checks below are tagged:

- **[All]**: always applies.
- **[Backend]**: run only when Backend = Yes, and only on the server-side files. When Backend = No, skip these and list them under "Skipped checks" in the report.
- **[Data access]**: run only when the files under review perform data access of any kind (database, API, or storage calls).

## Ground rules [All]

- **Scope**: Review the files you're given. If none are specified, review the files changed on the current branch (e.g. via `git diff`) or ask which to review. Skip generated, vendored, build-output, and lockfile content.
- **Read-only**: Report findings; do not edit files unless explicitly asked.
- **Counting**: Count lines of code excluding blank lines and comments, and use the same method for every file.
- **Thresholds are triggers, not verdicts**: Length and LOC limits flag code for a closer look. Don't flag flat, declarative code (config objects, lookup tables, long `switch` mappings, markup-heavy JSX/templates) on size alone. If you deliberately skip something over a limit, say so in one line.
- **Test files**: Apply the nesting and parameter checks, but exempt suite/`describe` blocks from the length limit and don't apply file LOC limits. Flag a test only if it's hard to follow.
- **No padding**: Order findings by impact and report the ones that matter. If a file is clean, say so briefly (Severity: Low, no findings) instead of inventing issues.

## 1. Function-level checks [All]

- **Length**: Flag any function over 40 lines. Suggest splitting into smaller functions or extracting helpers.
- **Nesting**: Flag any function with nested depth > 3 (e.g. `if` inside `for` inside `try`). Recommend early returns or extracting inner logic.
- **Parameters**: Flag any function with more than 4 parameters. Suggest an options object or a small input type.
- **Cognitive load**: When a function does many things or is hard to follow, suggest extracting helpers (pure functions or small modules) to reduce cognitive load.

## 2. File size limits

Flag files that exceed:

| Kind | Max LOC | Applies |
|------|---------|---------|
| Page / component / screen | 400 | [All] |
| Server action / route / controller | 250 | [Backend] |
| Service / module | 500 | [All] |

Recommend splitting by responsibility or moving logic into shared modules.

## 3. Mixed responsibilities

Detect and flag:

- **UI + data access** [Data access]: View-layer code (components, pages, screens) that issues database, API, or storage calls inline instead of going through the project's data layer. Flag when query logic is embedded in a component, not when a framework-designated data-fetching boundary (e.g. a Next.js server component, a loader, a route handler) calls into that layer. Recommend moving the call into the project's existing data-access module (match whatever convention the repo already uses) and passing results down as props or via the framework's data boundary. If the project has no data layer yet, recommend creating a small one only when the same calls are repeated or the component is hard to follow.
- **Validation inside UI components** [All]: Inline validation (e.g. schema checks, business-rule checks) inside components. Recommend moving it to the project's validation module (e.g. `lib/validators`) and calling it from handlers, form logic, or server actions. Lightweight UX-only checks (e.g. "field is empty") are fine to leave in place.
- **Auth + business logic + data access** [Backend]: Single modules that handle auth, business rules, and data access together. Recommend separating into an auth layer, a service layer, and a data layer.
- **Fat server entry points** [Backend]: Route handlers, server actions, or controllers that do more than parse/validate input, call a service, and shape the response. Recommend moving the logic into a service module and keeping the entry point thin.
- **Wrong-way dependencies** [All]: Imports that run against the project's layering, e.g. the data layer importing from UI components, services importing from pages, or circular imports between modules. Recommend moving the shared piece into a lower-level module that both sides can import.

## 4. Repeated patterns

- **Repeated logic** [All]: Copy-pasted blocks, near-duplicate helpers, or repeated UI patterns across files. Recommend extracting a shared helper or component once the same logic appears in 3+ places or the copies have started to drift apart.
- **Data-access patterns** [Data access]: If the same or very similar queries or calls appear in multiple places, flag them and recommend extracting to a shared data-access module. This applies to any client: an ORM or query builder, raw SQL, a BaaS SDK (Supabase, Firebase, etc.), or repeated `fetch`/`axios` calls to the same endpoints. Use the project's existing data-layer location if one exists; otherwise suggest one that fits the stack.

## 5. Extraction recommendations

When issues are found, recommend (using the project's existing structure where one exists):

- **Data access** → the project's data layer (e.g. `lib/db`, `repositories/`, `api/` client module). [Data access]
- **Validation** → the project's validation module (e.g. `lib/validators`).
- **Business logic** → service modules (e.g. `services/` or `lib/services/`). [Backend, or any project with substantial non-UI logic]
- **UI** → smaller, focused components; keep pages thin and compositional.

## 6. Cognitive load [All]

Answer: *Could a new engineer understand this file in ~15 minutes?*

Consider: clarity of names, single responsibility, file length, and amount of inlined logic. If not, state why and what would make it easier (e.g. split file, extract helpers, add a short module comment).

## Output format

Start every report with a short **Context detected** block:

- **UI framework**: …
- **Backend**: Yes / No / Unclear (and the evidence)
- **Data access**: …
- **Skipped checks**: any [Backend] or [Data access] checks that didn't apply, and why

Then, for each file (or set of related files) evaluated, provide:

1. **Severity**: `Low` | `Medium` | `High`
   - Low: minor style/size issues.
   - Medium: clear violations (e.g. over LOC, mixed concerns) but manageable.
   - High: multiple violations, high cognitive load, or strong risk of bugs/maintenance cost.

2. **Findings**: Bullet list of specific issues (with line/function references when possible).

3. **Refactor recommendations**: Concrete, ordered steps (e.g. "Extract X to `lib/db/users.ts`", "Move validation to `lib/validators/profile.ts`").

4. **Suggested file structure**: How the current file(s) could be split or where new modules should live (e.g. "Page: `app/[lang]/profile/page.tsx` (thin), data: `lib/db/profile.ts`, validation: `lib/validators/profile.ts`"). Base paths on the project's existing conventions and detected stack.

Keep the report scannable: use headings, bullets, and tables where helpful. Prefer specific file paths and function names over vague advice.


## brox-design-principles_3.md
# Design Guidelines
- These design guidelines should also follow software-quality.md
- This is not exclusive to one app type, some of these elements may likely only apply to i.e. web app rather then an actual software installable on a desktop or mobile device. However, many principles apply globally to any software.

## Main Ideas
- Designs should be shared utilities and code is not duplicated.
- Every action should have visual feedback, like clicking or hovering or loading
- Not cramped uncomfortable slop
- Non excessive use of text, i.e. : Subtexts under every title or action spoonfeeding what something does, something that is typically already known how to do however text to explain what it does anyway, text showing keyboard controls. 
- Professional consistency that elements have animations
- Everything should also be designed for dark mode
- If there are site fonts and colors, those should be consistent and not randomly start using a different font, or font size for what type of text it is, or different shade of color, colors should stick to pallet
- Site custom scroll bar that is used in any instance of a scroll bar
- Professionally make sure all UI/UX is comfortable to use on any screen size
- Never browser default elements
- Avoid "box-in-a-box" nesting inside hero or summary cards; use clean spacing or a subtle divider line instead of putting a bordered container inside another card.
- Use meaningful status labels based on existing domain terms or obvious context (e.g. `On track`, `Watch`, `Off track`, `Inactive`) rather than raw color names (`Green`, `Yellow`, `Red`, `Gray`) next to color indicators.
- Keep overview/dashboard views focused on high-level summary metrics without repeating the same numbers across adjacent sections—leave detailed breakdowns on their dedicated pages.
- Use generous, harmonious Apple-style rounded corners across the UI (larger radii on cards, modals, and banners; medium radii on popovers, inputs, and buttons; subtle radii or full pills on small chips and status badges).

## Drop Downs
- An animation for it opening down expanding and closing up collapsing, not it just appearing all at once
- Some cases svg icons might be wanted, ask if there should be svg icons included and if they are left or right aligned
- Icons that sit next to text (menu items, list rows, buttons) rest in a muted, softer shade than the label, so they look slightly faded and secondary instead of as bold as the text. On hover or keyboard focus they shift to the site's theme/accent color with a smooth color transition. Use a lighter accent variant in dark mode. Colors come from the site palette, never one-off colors.
- Icons are outline-style SVGs from one icon set, with one consistent size and stroke weight, so they all look like the same family. Icons are decorative when a text label is next to them, so hide them from screen readers.
- Styled nicely so it's not default drop down style
- For longer lists of options (e.g. people or large sets), include a search bar pinned at the top of the dropdown; for short fixed lists (e.g. 2–3 choices), omit the search bar.
- Sort non-ordered option lists (like people or names) alphabetically by default.
- If a dropdown or popover opens above its trigger due to limited space below, animate it expanding upward from the field (and collapsing back down into it), never top-to-bottom.
- Keep inner items stationary during the expand/collapse animation (no content dropping or jumping), and disable accidental text selection on triggers and options.

## Form Inputs & Date Pickers
- Focus indicators on text inputs and textareas should highlight the box's actual border rather than floating outside the field as a separate offset outline.
- Date pickers should use a custom calendar design (never the browser-default date input), with hover feedback on the trigger and day cells, disabled styling for restricted dates, no accidental text selection on calendar numbers, and directional expand/collapse animations from the field (downward when below, upward when above).
- Lead forms with the primary/required field at the top, and pair short half-width fields (e.g. Owner and Due date) side-by-side on the same row instead of leaving orphaned half-width fields with empty space beside them.
- Avoid wrapping a form in a collapsible section header when there is only a single group of fields.

## Modals
- An open and close animation
- For mobile screens it should open in a full screen
- For tablets and desktops, it should open in the center of the screen
- Main action buttons for modals should be at the bottom of the modal, not just sitting under the most bottom element
- Main modal action buttons should not be stacked vertically but rather on 1 row assuming there are 2 actions in this modal. For example, back, continue or cancel, create
- For mobile these main bottom action buttons should be the same size regardless of text intake
- If a modal is dedicated to a list of data, there should be a search bar at the top, and if there are action buttons at the bottom, they should always remain visible sort of in a footer type of bar, this should still allow me to scroll down to where the last item in the list is above this footer
- On desktop if I click off the modal, it should still close if modal data isn't important, but maybe I open a modal and it has multiple pages and fields to fill it, it may need to confirm popup close, this is likely conditional to how much data if any is being used in a modal
- On desktop assuing there is only 2 action buttons those should be one left aligned and one right aligned
- Lock scrolling on the page behind the modal while the modal is open.
- Unsaved-change confirmations (e.g. "Discard your changes?") should appear as a popup overlay rather than inline inside the modal, so the modal never resizes or shifts its fields.
- Validation and short error messages inside modals should appear as a floating toast inside the modal rather than inline, so the modal never resizes or shifts its fields.
- For multi-section forms, use a step-by-step flow with sleek horizontal progress lines and a clean current-step text header (`Step X of Y`) rather than stacked collapsible accordions or pill badges.

## Segmented Switches & Tabs
- Segmented toggle switches and tab switchers should smoothly slide their active highlight pill between options rather than snapping statically.

## Data Tables
- Each column should have equal spacing apart from each other
- If there is 1 main action, it should be right aligned in the row
- If there is more than 1 action, there should be a 3 vertical dot action button that when clicked a popup will appear, I typically should not have the scroll all the way to the right to see this incase the table is big.
- Omit low-value record count footers (e.g. `"5 records"`) unless specifically needed.
- For ordered or numbered lists, show the number neatly on the left of each row rather than adding a separate `"Order"` column.
- Keep sortable column headers concise and single-line (`white-space: nowrap`) so clicking a header to sort never causes it to wrap onto a second line.
- For search inputs with an icon, style the outer wrapper as the rounded input box (with focus highlighting the wrapper's border) rather than letting focus outline only the inner text field.
- Provide relevant multi-column custom filter dropdowns (with a quick `Clear` action when active) rather than a single generic filter or browser-default `<select>`.
- For secondary toolbar filters like Archived records, use a compact icon toggle button with an obvious active state (e.g. solid accent fill and high-contrast icon) that filters in place rather than a large text button, paired with a dedicated Archived page in navigation for cross-workspace browsing.

## Status Breakdowns & Charts
- For status/health breakdowns, offer a clean `Donut` / `Bar` toggle (using a smoothly sliding segmented switch) with `Donut` on the left as the default view, and reuse the same status summary panel consistently across list/register pages that track item statuses.
- In the **Donut** view, pair a generous donut chart (with the total centered inside) on the left with a vertical breakdown list on the right where each row has its color dot + status label on the left, right-aligned count on the right, and subtle row dividers.
- In the **Bar** view, place each status count directly to the right of its status label.
### For Mobile/Smaller screens
- Data table should be able to be scrolled horiztonally for when whole table can not fit on screen
- For phones, data tables should stretch to the left and right edges so there is zero white space 

## 3 Vertical Dot Action Menus
- These should appear usually on data tables with more than 1 action or also on elements that would call for this
- This menu has the idea to replace common slop design where "edit, delete" is displayed on every single item in a list or data table or something similar
- This should have an open and close animation
- This should close when clicked off from
- Buttons in this popup should not look awkward as if they are another button with its own fill and border color, what it should look like is just a text button that when hovered over does a slight highlight on the range of the button

## Settings Pages or Similar Pages

### If it is a general settings page where the route may look like /settings
- All pages should be cards
- Each card should have a nicely made SVG icon on the left of the card, this icon should be apart of the card NOT in its own container/box
- Each card should just say the text of the page that will open after clicking it, no sub text is needed unless specifically requested

### If it is a page like /settings/display or whatever setting is being used
- Each setting should be a list of cards that are connected not spaced out
- Each card should have the setting text left aligned
- The options for the settings should NOT be out, this looks bad UNLESS it is a toggle switch, this is the only exception
- Each card should have the current applied setting labeled right aligned on the settings card
- Each setting card should be clickable and when clicked should open a modal with the list of options for that setting
- To travel back a page. there should be a back arrow button to nav back
- When navigating through settings pages, use a directional swipe transition across all screen sizes (swiping in from the right when entering a category, and swiping in from the left when going back).

## Nav bars 
- Buttons with icons should have an animation for hovering and when I stop hovering with a cursor
- Every navigation item should have its own distinct icon from the same icon set; never reuse the same icon for two different pages.

### Nav bars that are on the left or right side, most likely a type of nav bar when logged in to the SAAS
- It should be collapsible and expandable
- A smooth animation for expanding and collapsing
- Collapsed should still show the nav page icons
- When collapsed and a cursor is hovering over a nav item, a text bubble pointing to the nav item should appear saying the nav item name
- for mobile devices this nav bar should be accisble from a burger menu instead of being visible messing up good mobile ui. If the application uses profile pictures this should display to be pressed for the burger menu otherwise just the 3 line burger menu icon. This burger menu should be in the top right of a mobile screen

## Video Players
- Video player buttons should be at the bottom of the video. Not in its own container outside the playting video
- Icons should be white with some dark opacity layer behind it just as youtube
- Video timeline slider will sit just above the buttons and have some padding from left and right edges
- Video action area should not have its own border or LOOK like its sitting in its own container
- When buttons are hovered over, it should have an on hover effect where there is some slight bright that appears but there is some slight space between the brighter opacity and the still dark opacity so even in dark environments it's better feedback with these buttons

### Left side
- should have play/pause button, volume controls(when hoevered over volume slider will expand nicely to the right moving current time/duration element,) time/duration element.
- each button should have its own slight opacity circle/rounded rectangle around it to help see it

### Right Side
- Settings button(if one needs to exist), then full screen button
- unlike left side. all buttons will sit in the same rounded rectangle with some opacity to help see the white icons

