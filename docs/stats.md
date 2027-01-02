# Stats

The rules of the stats of the repository that the code does not show at a glance. Read this file
before you change `scripts/collect_stats.mjs`, `scripts/stats/*.mjs`, the record format of `stats/`,
or the page `/stats`. The command line, its tokens and the development fixture are in `AGENTS.md`.
`.github/workflows/README.md` describes the workflow that records the stats every day.

## The collector

`scripts/collect_stats.mjs` reads GitHub and writes JSON Lines files under `stats/`, at the top of
the repository, outside `public/`, one file per month. `--since` and `--until` are UTC dates, both
inclusive; `--until` defaults to today. Each run of a workflow costs about two REST requests, its
jobs and its log. A local run waits for the reset when it reaches the rate limit. It tries a request
again after a 5xx or a dropped connection, and after the last try it files the run of a log it could
not get with no `claude` field.

The script writes each day of runs and each month of closed items as soon as it has them, so a run
that stops keeps its finished days and a second run resumes. A run or an item already in its month
file is not fetched again. It asks for no log of a run older than 90 days, the log retention of
GitHub: such a run has no `claude` field. The first run of the repository is from 2026-03-07. The
script prints what it fetched and what it skipped.

The `GITHUB_TOKEN` allows 1,000 REST requests an hour, so slice a backfill in Actions. A user token
allows 5,000 an hour, and a local run waits for the reset, so one local run can backfill everything.

The parser, the counting and the merge are in `scripts/stats/*.mjs`, which use no network, and
`src/tests/scripts/collectStats.test.ts` tests them.

## The records

Every record carries `repository`. Each line is compact JSON, and the lines are sorted, so a second
run over the same window changes no byte.

- `stats/runs/<YYYY-MM>.jsonl`, by the month the run was created: one line per completed workflow
  run that was not `skipped`, keyed by (repository, `run_id`, `run_attempt`), the latest attempt
  when listed. It holds the workflow, event, branch, SHA, `number` (the issue or PR, from
  `pull_requests[]`, or for an `issues` or `issue_comment` run from the log as
  `classify_agent_failure.sh` finds `target`, or for a `pull_request*` run, whose `pull_requests[]`
  GitHub often leaves empty, from the PR of its branch that was open when the run was created;
  `null` otherwise), conclusion, times and `jobs`. A run filed with no `number` gets it from its
  branch at the next run of the collector over its day (#2122). A
  `claude` field, `{subtype, is_error, num_turns, duration_ms, duration_api_ms,
  total_cost_usd_estimate, models: {<model>: {input_tokens, cache_creation_input_tokens,
  cache_read_input_tokens, output_tokens}}, result_records}`, is there only when the log holds a result record, and
  that is what "Claude ran" means. The cost is the API-price estimate: the workflows run on a
  subscription token. A run whose log expired has no `claude`. `input_tokens` is the uncached input
  only; the cache reads are most of a run's tokens. A record filed before #2116 lacks the two cache
  keys: the collector reads the log of such a run again while GitHub keeps it (`needsCacheTokens`),
  so a record older than the 90 days keeps the old format. A short result record, which a workflow
  without `show_full_output` prints, gives null for all four counts.
  Before claude-code-action #768 (merged 2026-09-25T16:31:11Z, `SESSION_TOTALS_CUTOFF`) a log often
  holds the run's result record and then one-turn follow-ups with the same `session_id` (#2385). The
  collector combines the records of the session of the last one: `duration_api_ms`, the cost and
  the models are running totals, so they come from the last record; `num_turns` and `duration_ms`
  are per query, so they are summed; `is_error` is true when any record is, and `subtype` is the
  first error subtype. `result_records` counts the records combined. A record from before the
  cutoff without that key is read again while its log exists (`needsSessionTotals`); when its log
  has expired, its `num_turns`, `duration_ms` and `result_records` become null and the rest stays.
  `claude.tool_calls` (#3162), `{total, by_tool, per_message, bash_kinds, folders, first_edit}`,
  says what the run's tool calls did. It counts the `tool_use` items of the assistant messages of the
  main thread (`parent_tool_use_id` null, so no subagent) of the session the result records combine,
  in log order. `by_tool` counts the calls per tool; `per_message` counts the messages by the calls
  they hold (`{"1": n, "2": n}`), a message with none left out and the records of
  one `message.id` taken as one message; `bash_kinds` gives each `Bash` call
  one kind of `edit`, `check`, `git`, `gh`, `browser`, `read` and `other`, the first rule that
  matches in that order, so a compound command that reads and writes is an edit; `folders` counts a
  call once under each folder it names, two levels below `src/` (`src/lib/cards`, `src/app/decks`)
  and two elsewhere (`docs/rulebook`), a file in a shallower folder under that folder
  (`src/lib/effectSteps.ts` → `src/lib`) and a top-level file under its name (`AGENTS.md`); a path
  outside the checkout, or not under a tracked top-level folder (`TOP_FOLDERS`), is ignored, and the folders under 1% of the run's calls sum under `other`.
  `first_edit` is the 1-based index of the first call that edits (an `Edit`, `MultiEdit`, `Write`
  or `NotebookEdit`, or a `Bash` call of kind `edit`), null when none does. The rules are in
  `scripts/stats/toolCalls.mjs`. A run whose log holds no main-thread assistant message, such as a
  workflow without `show_full_output` or an expired log, has no `tool_calls`. A record filed
  without the key, with a model that has all four token counts, is read again while its log exists
  (`needsToolCalls`): a full record whose log holds no assistant message is so read again every day
  until its log expires; a short result record is never read again.
- `stats/issues/<YYYY-MM>.jsonl`: one snapshot per UTC date, `{repository, date, counts, open_prs:
  {draft, ready}}`. An open issue counts once, under the status label added last
  (`STATUS_LABELS` and `agent-error:*` in `scripts/stats/issueStatus.mjs`), or as `open-with-pr` or
  `open-no-status`. A closed issue counts under its `state_reason`.
- `stats/items/<YYYY-MM>.jsonl`, by the month the item closed: one line per closed issue and per
  merged or closed PR, keyed by (repository, number, kind), with `opened_at`, `closed_at`,
  `state_reason`, `first_label_at`, and `first_linked_pr_at` for an issue, or `merged_at`, `pushes`
  and `ci_runs` for a PR (the CI runs of its branch until it closed; every push starts one with the
  event `push`). The kind is the node's `__typename`. The issues come from the search `is:issue`, the
  PRs from the repository's list of closed PRs: from 2026-11-20 the search `is:pr` returned issues
  (#2122). A PR record without the key `merged_at` is such an issue, and every merge drops it.

## The page

`/stats` shows the stats to every visitor: per workflow the runs, the median and 90th
percentile of the duration, the share of runs that did not succeed, and the turns and cost estimate
where Claude ran; per CI job the median and 90th percentile; the median duration by ISO week; the
issue counts per status of the latest snapshot and over time; a histogram of the cycle time of the
completed issues; the median cycle time of the issues completed in each ISO week; the median
tokens per run and per turn of each Claude workflow by day; the tool calls of each Claude workflow;
and the 20
completed issues slowest from the first label to the close.

The cycle time of an issue runs from `first_label_at` to `closed_at`, for a `kind: 'issue'` with
`state_reason: 'completed'` and a `first_label_at` (`completedIssueCycleTimes` in `stats.ts`, which
the table and both charts use). The histogram (#2064) counts the issues per bucket of `CYCLE_TIME_BUCKETS`:
`<1h`, `1–6h`, `6–24h`, `1–3d`, `3–7d`, `7–14d`, `14–30d` and `more than 30d`. A bucket holds its
lower bound; exactly 30 days goes into `14–30d`. The cap, `CYCLE_TIME_CAP_SECONDS` (30 days), puts
every longer cycle time into the last bar, so an outlier does not stretch the axis. A filter picks
the period by `closed_at`: the last 7, 30 (the default) or 90 days, or all. A period ends at the
newest `closed_at` of the completed issues, not now, because the records reach a deployment only
when `stats/update` merges. The filter applies to this chart only.

The weekly completion chart (#2065) has every ISO week of the close from the first to the last, a
gap for a week with no issue, and the issue count in each point's tooltip. A cycle time over the
same cap (`overCycleTimeCap`) is an outlier: the medians leave it out until "Show outliers" is
ticked. The summary carries both series, as the page has no item records.

A run none of whose jobs started (a ghost run, which GitHub ends after 30 days) counts as a run and
as not-success, but gives no duration to the medians, the 90th percentiles or the weekly chart. The
weekly chart leaves out a workflow with fewer than `WEEKLY_MIN_RUNS` (10) runs; the workflow table
keeps it. Each chart's legend is a wrapping list of toggles under the canvas, one per series, that
hide and show the series (#1989).

The token chart (#2116) counts a run's input, cache creation, cache read and output tokens of all
its models together (`runTokens`). A run has tokens only when it has at least one model and every
model has all four counts as numbers; the caption counts the Claude runs left out. Each point is the
median per run of the UTC day of `created_at`, with the runs counted and the day's total in the
tooltip (`dailyTokens`). A week's median mixes the days before and after a change, such as the
smaller AGENTS.md of 2026-11-27, so the chart is by day. The x axis labels only the Monday of each
ISO week, with its date (`28 Dec`; the first tick drawn and the first of each new year add the year,
`4 Jan 2027`, #3286), and draws a grid line there only; the tooltip names the day and its week. The
weekly charts label each week by its Monday the same way, and their tooltips keep the week. It has every day from the first to the last with tokens, and the line joins the days with a
run across the days with none. A workflow needs `WEEKLY_MIN_RUNS` runs with tokens in all for a
series, taken from the data.

Each workflow has a trend line on the token chart (#2368): a dashed line in its colour, with no
points and no tooltip of its own. The trend of a day is the median per run of the runs of the days of
the window that end on it, the runs and not the daily medians, and it is empty when those days have
no run (`trendTokens`, one array per window). The windows are `TOKEN_TREND_PERIODS`, 7 and 28 days,
picked with the buttons above the chart like the cycle-time filter, 28 first
(`DEFAULT_TOKEN_TREND_DAYS`). A rolling median over four weeks shows the direction over the months,
where the daily medians go up and down too much to read it, but it spreads a step change, such as
the smaller AGENTS.md of 2026-11-27, over about two weeks; the 7-day window shows the step within a
few days, with more noise for the workflows of few runs. The summary carries both windows, as the
page has no run records. The workflow's toggle hides and shows its line with its trend; one more
toggle, "Trend lines", hides and shows every trend line. The other charts have no trend line.

The tokens per turn chart (#3102) has the same form: the same series, toggles, trend lines and
caption. Its value of a run is `runTokens` divided by `num_turns` (`runTokensPerTurn`), and each
point is the median of those ratios of the day (`dailyTokensPerTurn`), not the day's tokens over the
day's turns, so a long run weighs as one run, as on the per-run chart. A run with no tokens, or with
`num_turns` null (its log had expired) or 0, is left out and counted in the caption. The y axis is in
thousands. The window of the trend lines is one for both charts: a pick above either moves both.

The tool-call section (#3162, `toolCallStats`) has one block per Claude workflow with
`WEEKLY_MIN_RUNS` runs that carry `tool_calls`, its runs split in two groups: those whose `subtype` is
`error_max_turns` and the rest. Per group: a table of the runs, the median calls, the median first
edit of the runs that edit, the runs with no edit and the share of messages with one call; a
horizontal bar stacked to 100% of the calls by tool, and one of the `Bash` calls by kind, with a
colour per tool or kind across workflows; and the `TOOL_CALL_FOLDERS` (8) folders with the most
calls, the rest as `other`, as a share of the group's calls. A call can name several folders, so a
column need not sum to 100%.

It reads `/api/stats`. The page and the route are public, with no sign-in (#1990): the records are
on the public branch `stats/update`, every figure but the cost estimate comes from GitHub's public
API, and the route only reads the files bundled with the deployment. Only the Stats link in the deck
actions menu of the deck builder is gated: it shows to early-access users only.

`src/lib/statsServer.ts` reads the folder, `src/lib/stats.ts` aggregates it (no `fs`), and
`outputFileTracingIncludes` in `next.config.mjs` puts `stats/` into the route's bundle. The page
never reads the files at build time.
