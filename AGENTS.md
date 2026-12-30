# AGENTS.md

This file provides guidance to agents like Claude Code, OpenCode, and Amp when working with code in this repository.

## What goes in this file

This file is for the whole factory: the commands, the conventions and the traps that any
agent needs on any task. A feature does not go into this file. Put a feature's behaviour in
its code (a comment beside it), its tests, or a file in `docs/`.

Add to this file or edit it only for one of these circumstances:

1. **A new command, script or tool** that agents run, such as a new `scripts/*.sh` helper or a
   new `yarn` script. A new browser-check technique, such as a new flag of `practice_drag.sh`,
   goes in `docs/browser-checks.md`.
2. **A change to validation, CI, deployment or the workflows**, such as a new CI job, a new
   trigger label, or a change to the turn limit.
3. **A trap that cost an agent a run, or that would fail silently**, such as a check that
   reports success and does nothing. Write the trap and how to avoid it, in a few sentences.
4. **A new convention for the whole repository**, such as a naming rule, a rule about
   secrets, or a rule about which files must never be committed.
5. **A new practice table fixture** changes no line here: add its line to
   `docs/practice-fixtures.md`, and describe the deal in a comment beside the fixture in the code.
6. **Text in this file that the change makes false.** Correct it or delete it. Do not add
   new detail around it.

Everything else stays out, even when the change is large: a new zone, panel, model, reducer
action, log text, test id or card title. An instruction in an issue or a plan to "document
the feature in AGENTS.md" does not override this rule. A plan, a PR or a review that changes
this file names the circumstance.

`src/tests/agentsMdSize.test.ts` fails when this file grows past its byte budget. Move feature
detail to a code comment, a test or `docs/`; do not raise the budget.

## Project Overview

Webula is a Star Trek CCG (Customizable Card Game) 2nd Edition deck builder and card search application. It allows users to:
- Search and filter cards from a card database
- Build decks with missions, dilemmas, and draw pile cards
- Save/load decks to Google Drive or browser local storage
- Export decks in LackeyCCG format

## Commands

```bash
yarn dev        # Start development server (http://localhost:3000)
yarn build      # Production build
yarn lint       # Run ESLint
yarn test       # Run all tests
yarn typecheck  # Type-check every file, the tests too
yarn test:watch # Run tests in watch mode
yarn format     # Prettier: TS, JS, JSON and CSS, not Markdown
yarn format:check # The format check of CI
```

**Note:** This project uses yarn as the package manager. Always use `yarn` instead of `npm`.

## Architecture

### Tech Stack
- Next.js 14 with App Router
- React 19 with TypeScript
- Tailwind CSS 4 for styling, through `@tailwindcss/postcss` (`postcss.config.js`). The theme is in the `@theme` block of `src/styles/globals.css` (#3136)
- NextAuth.js for Google OAuth authentication
- Jest with React Testing Library for tests

### Key Data Flow
1. Card data loaded from `/public/cards_with_processed_columns.txt` (TSV format)
2. `useCardData` and `useDataFetching` fetch and parse it
3. `useFilterData` hook applies search queries using `search-query-parser`
4. Deck state managed with `useLocalStorage` hook for persistence

Every user setting is an entry of `src/lib/settings.ts`, read through `useSetting(id)`; no other module
names a setting's storage key.

### Main Pages
- `/` (`src/app/page.tsx`) - Simple card search interface
- `/decks` (`src/app/decks/page.tsx`) - Full deck builder with search, deck management, and analytics

`docs/search-results.md` holds the rules of the view mode and the hover image. Read it before you
change either.

`docs/ui-guide.md` names the component to reuse for each job of the player. Read it before you add or
change UI.

### Search Query Syntax
The search supports advanced query syntax defined in `src/lib/constants.ts`:
- Text fields: name, type, affiliation, skills, keywords, gametext, etc.
- Numeric fields: cost, span, points, integrity, cunning, strength, etc. The code calls this class "numeric", never "range", because `range` is one of its fields (#855).
- Abbreviations supported (e.g., `n:` for name, `a:` for affiliation, `sk:` for skills)

### Ubiquitous Language

`docs/ubiquitous-language.md` maps the terms of the *Star Trek* CCG Second Edition
Rulebook to the identifiers in this codebase. Read it before you name a new type, a
new zone, a new field, or a UI label, and add a row to it when you model a game
concept the code does not model yet.

The file also lists the places where the code uses a word differently from the
rulebook, such as `pile`, `draw`, `deck` and `reportsto`.

### The rulebook

`docs/rulebook/` holds the text of the Second Edition Rulebook, version 4, April 2015
(#1939), verbatim, one Markdown file per top-level section and the Glossary with one
`##` heading per entry. `docs/rulebook/README.md` lists the files, the icon names
(`[Fed]`, `[Cmd]` as in the card data) and how to find the page of a line. When a
model, a test or the answer to a rules question depends on a rule, such as how an
ability is timed, answer from these files, not from memory, and cite the section and
the page with a quote, in the code comment, the issue or the pull request:

```bash
grep -rn "facing a dilemma" docs/rulebook/
grep -n "^## " docs/rulebook/13-glossary.md   # the Glossary's entries
```

Later rulings of The Continuing Committee can override version 4.

### Deck Structure
Decks are organized into three piles (see `docs/ubiquitous-language.md`):
- `mission` - Mission cards
- `dilemma` - Dilemma cards
- `draw` - All other cards (personnel, ships, events, etc.)

Card pile assignment determined by `cardPileFor()` in `src/app/decks/deckBuilderUtils.ts`

### Card automation

A card's behaviour lives only in its `defineCard` block in `src/lib/cards/`, or a dilemma's in its pile
model. No other module names a card or keeps a list of cards; `noCardLogicOutsideDefinitions.test.ts`
enforces it. Read `docs/practice-table.md` › "The card definitions" first.

### Google Drive Integration
- API routes in `src/app/api/drive/` handle CRUD operations
- Files stored in `appDataFolder` (hidden app-specific folder)
- Token management via NextAuth.js with automatic refresh

`docs/auth.md` holds the rules of the NextAuth session and of a failed token refresh. Read it before
you change `authOptions.ts` or a route that reads the caller's email.

### Share links

The share links live in Upstash Redis. The Vercel Marketplace integration named the env vars with
the prefix `SHARES`, so the route reads `SHARES_KV_REST_API_URL` and `SHARES_KV_REST_API_TOKEN`, and
falls back to `UPSTASH_REDIS_REST_*` and `KV_REST_API_*`. For a local `yarn dev` that shares, run
`vercel env pull .env.development.local`. The tests mock the store, so they need no access.
`docs/share-links.md` holds the API and its answers; read it before you change `/api/share`.

### Playtest cards

No playtest card is ever committed: no name, text, TSV row or image in the repository, a test, a
fixture, an issue or a PR. Tests use invented cards.

The owners are listed in `PLAYTEST_ADMIN_EMAILS`, comma-separated, a server-only env var (never
`NEXT_PUBLIC_`). The playtest store uses the Upstash database of the share links, so a local check
needs `vercel env pull .env.development.local` too. In development, `/playtest/admin?fixture=1`
renders the admin page with an in-memory store of two invented sets; production ignores it.

`docs/playtest.md` holds the store, the routes, the admin upload and the client side. Read it before
you change any of them.

## Card Data Scripts

### `scripts/copy_card_data.sh`

Rebuilds `public/cards_with_processed_columns.txt` from `sets/Physical.txt` and
`sets/Virtual.txt` of the LackeyCCG plugin repo
[`eberlems/startrek2e`](https://github.com/eberlems/startrek2e), branch `playable`,
fetched over HTTPS. No local LackeyCCG install is needed. Set `STARTREK2E_REF` to
build from another branch, tag or commit. Run `extract_card_options.sh` after it.

It reads the `Title` and `Subtitle` columns from `data/card_titles.tsv` and rewrites that file
to cover the card data, adding a row by rule for a new card. Check the review list it prints,
and correct each added row in the file, before you commit the file with the card data.
It also carries the bold runs of `data/dilemma_requirements.tsv` into the card data and prints the
stale runs, the dropped rows and the dilemmas with no row: correct that file before the commit too.

```bash
bash scripts/copy_card_data.sh
```

### `scripts/copy_images.sh`

Downloads into `public/cardimages` the card images that the card data names. Run it after
`copy_card_data.sh`; its header comment lists its options.

```bash
bash scripts/copy_images.sh
```

### `scripts/extract_card_options.sh`

Writes the `SHIP_CLASSES` and `SPECIES` constants of `src/lib/missionRequirements.ts` from the
card data. Run it after every update of `public/cards_with_processed_columns.txt`.

```bash
bash scripts/extract_card_options.sh
```

### `scripts/deckpadd_to_lackey.js`

Converts trekcc.org DeckPADD deck files to the LackeyCCG deck format; its header comment
describes both formats and the command.

`championship-decks/`, at the top of the repository, holds the converted Championship decks. No
deck of it has a public URL: a test fails when `public/` holds a Championship deck file. When you
add a deck file, add its row to `index.json` in that folder, with `authorizedUse: false` until the
deck's owner gives Webula permission to show the deck to every user. The API routes read the folder
from the function bundle, so check a change to it with `yarn build && yarn start`.
`public/beginner-decks/` holds the Beginner Decks of trekcc.org. `docs/championship-decks.md` holds
the routes, the early-access rule and the Beginner Decks; read it before you change them.

The DeckPADD download (`/decklists/?mode=download&deckID=<id>`) needs a trekcc.org login, and
Cloudflare blocks `curl`. Get the files from a browser where the owner is logged in, with `fetch`
inside the page.

## Stats

`scripts/collect_stats.mjs` reads GitHub and writes JSON Lines files under `stats/`. It needs
`GH_TOKEN` (or `GITHUB_TOKEN`, or a logged-in `gh`) and `unzip`.

```bash
GH_TOKEN=… node scripts/collect_stats.mjs --since 2026-10-28 [--until 2026-10-31] [--repo iftheshoefritz/webula]
```

`.github/workflows/stats-recorder.yml` runs the script every day and pushes the result to the branch
`stats/update`, and opens a pull request from it with the secret `STATS_PR_TOKEN` when none is
open. The owner merges it when `/stats` needs new stats. `.github/workflows/README.md` describes it.

In development only, `/stats?fixture=1` renders the page with fixture aggregates; production ignores
it. `docs/stats.md` holds the record format, the resume rules and the page `/stats`. Read it before
you change the collector, the records or the page.

## Validation

Before you open or update a PR, run all five commands. All five must pass.

```bash
yarn test       # Jest test suite
yarn typecheck  # tsc --noEmit -p . on TypeScript 7 : the types of every file, the tests too
yarn lint       # eslint . : ESLint 9 with the flat config, eslint.config.mjs
yarn build      # next build --webpack : the types of every file, and static page pre-render
yarn format:check # prettier --check . : ESLint checks no layout
```

Run `yarn format` before you commit.

`yarn test` alone is not enough: `next/jest` compiles with SWC, which strips the types, so a test
with a type error still runs and passes. `yarn build` alone is not enough either: Next.js 16
stopped linting in `next build` (#372), so `yarn lint` is the only lint check. `yarn build` does
catch type errors in every file `tsconfig.json` includes, the tests too (#1062), and errors thrown
while it pre-renders the static pages.

The two type checks run two versions of TypeScript (#1240). `yarn typecheck` runs TypeScript 7
from the alias devDependency `typescript-7`. Every tool that loads `typescript` as a library
(`typescript-eslint`, `next build`, `ts-node` for `jest.config.ts`) keeps TypeScript 6, since
TypeScript 7 has no compiler API; #1270 tracks dropping the alias. A change must pass both. Both
packages ship a `tsc` bin and yarn links only one of them into `node_modules/.bin`, so do not rely
on a bare `tsc`: run `node node_modules/typescript/bin/tsc` for 6 or
`node node_modules/typescript-7/bin/tsc` for 7.

`yarn build` builds with webpack, not Turbopack, because `@serwist/next` builds the service worker
in a `webpack` function of `next.config.mjs`, which a Turbopack build refuses. `yarn dev` runs on
Turbopack and builds no worker. So the two bundlers differ: a CSS `@import url(...)`, for one, must
come before every rule under Turbopack, and webpack let it follow the Tailwind imports.
`next dev` writes to `.next/dev`, so a `yarn build` while the dev server runs does not break it.

`yarn lint` fails on a crash such as `Error while loading rule` (#370). It ignores `.next/`,
`public/` (the built `sw.js`), `node_modules/` and `coverage/`. The React Compiler rules of
`eslint-plugin-react-hooks` 7, such as `react-hooks/refs`, `react-hooks/set-state-in-effect` and
`react-hooks/preserve-manual-memoization`, are errors (#1302). An `eslint-disable` comment for a
rule that reports nothing is a warning.

CI runs the five commands as five parallel jobs, `test`, `typecheck`, `lint`, `build` and
`format`, so a red check tells you which one failed. Vercel runs `yarn typecheck && yarn build`
(`vercel.json`) and no Jest (#1250): a test failure does not stop a deployment, and the CI `test`
job is the only test gate.

### A second checkout

Make one with `bash scripts/worktree.sh <branch> <dir>`. Never `cp -al node_modules` by hand: the
copied `node_modules/node_modules` link loads a second React, and tests fail on `useCallback`.

### To read why a workflow run failed

Do not use `gh run view --log`. It truncates a long log and gives no warning
that it did. A run of a Claude workflow writes a large log, and the record that
says why it stopped is the last thing in it, so truncation removes exactly the
part you need. A truncated log looks like a run that died with no message.

Download the log zip from the API instead, the same way
`scripts/classify_agent_failure.sh` does:

```bash
gh api "repos/$REPO/actions/runs/$RUN_ID/logs" > logs.zip
unzip -q -o logs.zip -d logs
find logs -maxdepth 1 -type f -name '*.txt' -print0 | xargs -0 cat > all.log
grep -A4 '"type": "result"' all.log
```

The `subtype` of that result record says why the run stopped, for example
`error_max_turns`. The top-level files in the zip hold the complete log of one
job each. The per-step files in the subdirectories repeat the same lines.

A run that shows no result record never started. `.github/workflows/README.md`
lists every reason, and a common one is a pull request branch that holds an old
copy of the workflow file.

## A label can start a workflow run

A label on an issue or a pull request can start a Claude workflow run. Add a label only
when that run is the thing you want. To describe an issue, write in the body instead.

Before you add a label, find out what it starts:

```bash
grep -rn "github.event.label.name" .github/workflows/
```

Read the workflow that matches your label. The list below holds the trigger labels of
today.

| Label | Target | Workflow | The run removes the label |
|---|---|---|---|
| `ready-for-dev` | issue | `.github/workflows/claude-implement.yml` | no |
| `needs-plan` | issue | `.github/workflows/claude-plan.yml` | yes |
| `needs-elaboration` | issue | `.github/workflows/claude-triage.yml` | yes |
| `architecture-discussion` | issue | `.github/workflows/claude-architecture.yml` | no |
| `agent-review` | pull request | `.github/workflows/agent-review.yml` | yes |
| `visual-check` | pull request | `.github/workflows/claude-visual-check.yml` | yes |

A label that the run does not remove starts the run again when somebody removes it and
adds it back.

`ready-for-dev` is the one exception: only the owner applies it, in every kind of session (an
Actions workflow, a cloud session, a local one), and decides when the implementation run starts.
Leave it off the issues you create or update, such as sub-issues; say in the body when an issue is
ready to implement. A request to capture or write issues is not a request to start that run. Apply
the label only when the owner tells you to in the session, for named issues; a `/drive-issues`
invocation (`.claude/skills/drive-issues/SKILL.md`) is such an instruction for the issues it names.
A bot account cannot apply it in any case: the run stops at once with "Workflow initiated by
non-human actor", and the repository gets an `agent-error:startup-failure` label.

## PR Requirements

All PRs from automated agents MUST include:
- A smoke check with `yarn dev` + `agent-browser` before you hand the PR on: open the page, take one snapshot, confirm the new element is there, and read the browser console and the dev server log
- A `## Visual Verification` section in the PR body describing which pages were visited and what was confirmed
- If the dev server or browser fails, a `## Dev Server Issues` section with the full error output (do NOT skip or omit this step)

A PR with a change a player sees adds `changelog/<issue>.md` in the form of `docs/changelog.md`; one
with none (a workflow, a script, a test, docs) adds no file.

To write a section into the body of a pull request, use `scripts/replace_pr_section.sh`.
Never use `gh pr edit --body`. `--body` replaces the whole body, and an agent that writes
the body again drops parts of it, such as the `Closes #<issue>` line.

```bash
bash scripts/replace_pr_section.sh <pr-number> "## Visual Verification" report.md
```

The smoke check and the full check are two runs. The agent that writes the code does the
smoke check, opens the draft PR with "Pending." in the `## Visual Verification` section,
and adds the `visual-check` label. The `visual-check` label starts
`.github/workflows/claude-visual-check.yml`, which runs the acceptance checks of the issue,
writes the `## Visual Verification` section, and marks the PR ready for review.

A full browser check uses many turns. It ran last inside the implementation workflow, so a
run that hit the turn limit left the section on "Pending." with the code already complete.

When verifying changes to the deck builder (`/decks`), always visit `/decks?fixture=1` — this loads a pre-populated fixture deck (see `src/lib/practiceDeck.ts` and the fixture handling in `src/components/DeckBuilderClient.tsx`) so you can verify UI that depends on cards being present (analysis tabs, card lists, mission selectors, charts, etc.). Visiting `/decks` alone shows only the empty state. The fixture URL bypasses authentication and localStorage, so no login or saved deck is required.

### Browser checks

Start the dev server with `NEXT_PUBLIC_AGENT_BROWSER=1 yarn dev`, which hides the consent banner and
the Next.js dev tools button. `agent-browser` is a devDependency pinned to `0.39.1`, which needs
Node 24, so `npx agent-browser` runs the copy in `node_modules`. Do not run `yarn install`. Parallel
agents each set their own `AGENT_BROWSER_SESSION`, or one replaces the other's page.
`docs/practice-fixtures.md` lists the fixtures of the practice table.

Stop the dev server with `bash scripts/stop_dev_server.sh [port]`. Never `pkill -f "next dev"` or
`pgrep -f ... | xargs kill`: the pattern matches the agent's own shell, which dies with exit code
144, and the rest of the command never runs (#3142).

Read `docs/browser-checks.md` before any browser check beyond the smoke check: it holds the
`agent-browser` commands and traps. Its sections: The saved game and the fixtures (`reset=1`,
`menu=0`), The minimum screen, `practice_drag.sh` (drag a card to a target), Undo, A mission
attempt, Desktop mode: a fine pointer, Touch, modifier keys, and screen size, The service worker
and offline checks, A click that does not click, To check a state that exists only during a drag,
To check a state that exists only after a drop, and The clips of the Controls panel.

Read `docs/practice-table.md` before you change the layout or the scale of the practice table, its
turn controls, the turn and its counters, or a card-text model.

## Fixing bugs
When asked to fix a bug do your best to write a test that fails without the bug fix. Weigh up the cost and brittleness of writing the test and comment in the PR with the circumstances that made you feel like you couldn't write a useful test. 

## Fixing Existing PRs

When asked to fix or update an existing pull request, check out the PR's existing branch (not a
new branch from main), make targeted changes on top of its commits, run the five validation
commands, commit with a message like `fix: <short description> (follow-up for #<pr-number>)`, and
push to the same branch. Do not open a new PR unless asked.

### Fallback: no push permission to the original branch

Create a new branch from the original PR's branch (not from main), commit there, and open a PR
that targets the original PR's branch, described as a follow-up for the original PR number.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
