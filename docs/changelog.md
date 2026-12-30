# The changelog

`/about` shows the changelog of Webula, by week, newest first (#1853, #3163). Each entry is a small
Markdown file in the top-level folder `changelog/`. One file per pull request means two open pull
requests never conflict on the changelog, as they would on the top of one `CHANGELOG.md`.
`src/lib/changelog.ts` parses the folder while `yarn build` pre-renders the page.

## The rule for each pull request

A pull request with a change a player can see adds `changelog/<issue>.md`, named by the issue it
closes, in the same change. A pull request with no effect a player sees adds none: a workflow, a
script, a test, a refactor, docs, AGENTS.md, stats.

## The format

```markdown
# 2026-12-30

- Practice table: Shuffle and Select at random in the crew and away team carousels (#3118)
- Deck builder: a warning when a deck breaks the headquarters rule (#3170)
```

- Line 1 is `# ` and the date the file was written, `YYYY-MM-DD`. Line 2 is blank.
- Then one bullet or more: `- <Area>: <a line for players> (<refs>)`. The area starts with a
  capital letter. The refs are `#<n>`, an issue or pull request number, or a commit hash of 7 to
  40 hex digits, separated by `, `. The page links `#<n>` to `/issues/<n>`, which GitHub
  redirects to the pull request when `<n>` is one, and a hash to `/commit/<hash>`.
- The usual areas: Practice table, Deck builder, Search, Dilemma bot, Deck Reports, Styling, About.
- Write for a player, not a developer: what the player sees or can do now, in a short sentence. Name
  no file, function, test id or fixture.
- Name no playtest card (AGENTS.md › Playtest cards) and no Championship deck, or its player, with
  `authorizedUse: false` in `championship-decks/index.json`. `src/tests/lib/changelog.test.ts`
  fails on the second.

The parser is strict: a file it cannot read fails the test over the folder, and `yarn build`.

The page groups the entries by ISO week, headed by the Monday. In a week the newest date comes
first. Grouping by week absorbs the days between the day a file was written and the day its pull
request merged.

## The backfill

The history before #3163 is backfilled one week per file, `changelog/<YYYY>-W<ww>.md`, dated with
the week's Monday. `scripts/changelog_backfill.mjs` writes a worksheet for each week that no file
of `changelog/` covers (any file whose date falls in that week), and never touches a week that has
one:

```bash
node scripts/changelog_backfill.mjs [--since 2023-03-27] [--until YYYY-MM-DD] [--out changelog-worksheets]
```

It lists the merged pull requests with `gh api` (REST, `per_page=100&page=N`) and, before
2026-03-01, when the repository had no pull requests, the commits from `git log`. It drops the
titles whose area is not for players (`SKIPPED_AREAS` in `scripts/changelog/backfill.mjs`). A
worksheet is `changelog-worksheets/<YYYY>-W<ww>.json`, ignored by git, with each item's number or
commit, date, title and the issues it closes, sorted, so a second run writes the same bytes.

A run of Claude then reads each worksheet and writes the week's file: a few lines for players,
with the many card pull requests of a week folded into one line ("more cards play by their text,
such as …") that cites a few of them. Before 2026-03 a bullet cites the commit hash.

The checkout of an Actions run is shallow: run `git fetch --unshallow` before a run that reaches
before 2026-03, or the script stops.

In #3163 the weeks 2026-W51 to 2026-W53 were written; the rest of the history is a later issue.
