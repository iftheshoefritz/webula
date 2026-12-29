---
name: drive-issues
description: Take a set of issues through the label workflows to merged PRs, as the owner's proxy.
disable-model-invocation: true
argument-hint: "<issues: 1114+ | 1114-1120 | 1114 1116 1119> [max N in flight] [no-merge]"
---

# Drive issues through the label workflows

The owner (iftheshoefritz) wrote this skill, and invoking it hands you a set of issues
along with two things that are normally theirs alone: **applying `ready-for-dev`** and
**merging pull requests**. That delegation lasts only for the issue set of this
invocation. Move every issue in the set to a merged PR, in the order you judge best, by
applying the workflow labels and following up on whatever each run produces. You
dispatch and review. The workflows write the code.

The set is **done** when every issue in it is merged, closed, or waiting on the owner.

Arguments: `$ARGUMENTS`

## 0. First: the latest `origin/main`

Do this before any other step, and before you read `AGENTS.md`, `docs/`, the code or the
issues. A cloud session clones the repository when it starts, and its branch can be behind
`origin/main`, so the checkout can hold an old `AGENTS.md`, old docs and an old copy of
this skill. Run, in one call:

```bash
before=$(git rev-parse HEAD)
git fetch origin main
git merge --ff-only origin/main || echo "NOT FAST-FORWARDED"
git diff --stat "$before" origin/main -- .claude/skills/drive-issues/SKILL.md
```

- When the merge fast-forwards (the branch held no commits of its own), the working tree is
  `origin/main`. Read files from it as usual.
- When it prints `NOT FAST-FORWARDED` (the branch has commits of its own, or uncommitted
  changes), do not merge or reset. Read each file with `git show origin/main:<path>`, and
  tell the owner in one line that the checkout is not `main`.
- When the last command prints a change, the skill text you were invoked with is old. Read
  `git show origin/main:.claude/skills/drive-issues/SKILL.md` and follow that version from here.

`main` moves while this skill runs. Run `git fetch origin main` again before each dispatch
(§4) and each gate check (§7), and read `AGENTS.md` and the files you check from
`origin/main` (`git show origin/main:<path>`).

## 0a. Tools: `gh api` REST and the CCR routes

This skill runs in a cloud session that the owner starts. A local session has no
`send_later` and no `ccr/` routes.

GraphQL and the GitHub MCP (`mcp__github__*`) are not available in a Claude Code session.
Do every GitHub read and write with `gh api` and the REST paths of
[`.claude/github-rest.md`](../../github-rest.md), which lists the call for each task, and
never with the `gh` porcelain that uses GraphQL. The check-in and PR-watch tools are
`mcp__claude-code-remote__send_later` and `mcp__claude-code-remote__subscribe_pr_activity`.

Run `gh api user --jq .login` first. It should print `iftheshoefritz`: `gh` acts as the
owner's own account, and that is what lets a `ready-for-dev` label from this session count
as a person's. If it prints any other login, apply no `ready-for-dev` and merge nothing;
tell the owner.

## 1. Parse the arguments into an issue set

| Form | Meaning |
|---|---|
| `1114+`, `1114 onwards`, `from 1114` | every **open issue** (not PR) numbered ≥ 1114 |
| `1114-1120` | open issues 1114 through 1120 inclusive |
| `1114 1116 #1119` | exactly those issues |
| `max 3` / `3 in flight` | at most 3 issues with an implementation run or open PR at once (default **4**) |
| `no-merge` | do everything except merge; stop at the gate (§7) and report |

List the set with `GET repos/{owner}/{repo}/issues?state=open&per_page=100&page=N` (newest
first; skip the rows that have `pull_request`), paging until the numbers fall below the start
of the range, then keep the numbers in the range. For an open-ended
range (`1114+`), take the set as it stands now, and add issues created later only if they
are sub-issues or follow-ups you created for an issue in the set. Tell the owner the set
you resolved before you label anything.

Skip, and report as skipped, an issue labelled `needs-human-input`, `wontfix`,
`question` or `blocked`, or assigned to someone other than the owner, unless the owner
named it explicitly.

## 2. Read every issue before you order them

For each issue read the body, all comments, labels, sub-issues, and linked PRs
(`GET issues/{n}`, `issues/{n}/comments` and `issues/{n}/sub_issues`; for the PR, the
`search/issues` query or the timeline of [`.claude/github-rest.md`](../../github-rest.md)). Classify it:

| State | Signal | Next label |
|---|---|---|
| Unclear | open questions, no acceptance checks, contradictory comments | `needs-elaboration` |
| Architectural | the issue asks a design question or weighs alternatives | `architecture-discussion` |
| Clear, unplanned | no `<!-- claude-plan -->` comment | `needs-plan` |
| Planned | a `<!-- claude-plan -->` comment, and no comment after its last update that changes what the issue asks | `ready-for-dev` |
| In flight | an open PR that closes it | follow the PR (§5) |
| Done | a merged PR, or closed | nothing |

A small, obvious issue (a one-line fix with explicit acceptance checks) may skip
`needs-plan`. Anything that touches more than one component gets a plan first: the
implement run has a hard **turn limit** (80 turns, the `--max-turns` of
`claude-implement.yml`) and leans on the plan to stay inside it. An issue too big for the
turn limit gets split (§5), never a higher limit.

## 3. Choose the order

Decide the order from the content, and give it to the owner as a short list with one
reason per issue. In order of weight:

1. **Explicit dependencies**: "depends on #N", "after #N", "blocked by", sub-issues
   (children before parent), a plan that uses a type or function another issue adds.
2. **Collisions**: two issues whose plans change the same component, reducer or file
   make the second PR conflict. Run them one after the other, never in parallel.
3. **Unblocking value**: an issue that others build on goes first.
4. **Size**: all else equal, smaller first, so merged work lands early.

Issues with no dependency and no collision may run in parallel, up to the in-flight
limit. Elaboration and plan runs are cheap and don't count toward the limit: label
`needs-elaboration` / `needs-plan` on everything that needs it up front, so plans are
ready when an implementation slot frees up: a slot is one of the in-flight limit of §1.

## 4. Apply labels, and check that the run started

Run `git fetch origin main` before you dispatch (§0), and read the workflows and AGENTS.md
from `origin/main`.

Add a label with `POST issues/{n}/labels` and remove one with `DELETE issues/{n}/labels/<name>`.
A PR is labelled the same way, by its number. Before you use a label for the first
time in a session, read its workflow (`grep -rn "github.event.label.name" .github/workflows/`)
and its row in the AGENTS.md table under "A label can start a workflow run": the table says
which runs remove their own label.

**Writing labels.** The workflows change labels while they run, and putting back a label
that a run already removed starts that run again. So never write a whole label list (no
`PUT issues/{n}/labels`, no `PATCH issues/{n}` with `labels`): `POST` and `DELETE` touch
only the label they name and leave the others as the workflows set them. Change one label
per call, and read the labels again (`GET issues/{n}`) after the call to check it.

**`ready-for-dev`.** AGENTS.md leaves the label to the owner, and a bot cannot apply it.
The owner's invocation of this skill delegates the label to this session. `gh` acts as the
owner's account (§0a), so the label should count as a human's. Verify it on the first one:
a few minutes after you label, list the runs of `claude-implement.yml`
(`GET actions/workflows/claude-implement.yml/runs?event=issues`) and check that the newest run for that issue is running, not
failed in its first minute and not followed by an `agent-error:startup-failure` label. If
it was refused, stop applying `ready-for-dev`, remove the `agent-error:` label, and tell
the owner which issues are ready for them to label by hand.

A label that its run does not remove (`ready-for-dev`, `architecture-discussion`) starts
the run again if you remove and re-add it. Do that only on purpose, to re-run.

## 5. Follow the work

Runs on issues do not wake this session, so check in. PR events do wake it.

- **After you label an issue**, schedule a check-in with `send_later`: about 5 minutes
  for elaboration or a plan, 15 for an implementation. If the run is still going at the
  check-in, check again 5 minutes later. Keep one pending check-in, at the earliest time
  that anything in flight needs, not one per issue. (Runs to 2026-10-15: a plan takes
  3 minutes, 6 at most; an implementation takes 8, 15 for 9 runs in 10, 28 at most.)
- **When a PR appears** for an issue (`Closes #N`), call `subscribe_pr_activity` on it.
- On each check-in or event, refresh every issue in the set, act on what changed, and keep
  going until the set is done.

| You see | Do |
|---|---|
| Elaboration answered the questions | if open questions remain that the code can't answer, ask the owner; else `needs-plan` |
| Plan comment written | read it; if it is wrong or too big for the turn limit, comment and re-label `needs-plan`, or split the issue (below); else `ready-for-dev` when a slot of the in-flight limit (§1) is free |
| `architecture-discussion` added `needs-human-input` | put the open question to the owner, with your recommendation, and wait |
| PR still a draft with `needs-human-input` | read the visual-check report; fix it if small (§6), else ask the owner |
| Unresolved review comments, or a Vercel preview check ❌/🟠 that names a real gap | add `agent-review` |
| CI red | read the failing job log (the run's log zip); a failure this PR caused → a PR comment naming it plus `agent-review`, or fix it yourself (§6) |
| PR conflicts with `main` (`mergeable_state: dirty`) | `PUT pulls/{n}/update-branch`; if GitHub can't merge it, merge `main` into the branch locally, resolve, validate, push |
| A label started no run | read `.github/workflows/README.md`: a PR with conflicts gets no run at all, and a PR branch with an old copy of a workflow file fails at startup. Bring the branch up to date with `main` before you add the label again |
| `agent-error:max-turns` | read the failure comment, split the issue in two sub-issues (state change / UI change is the usual cut), plan each, then `ready-for-dev` each |
| any other `agent-error:<reason>` | read the comment and the log (the run's log zip); re-run once by re-labelling if the run died before the agent did any work; otherwise report it |

**Splitting an issue.** Create each sub-issue with `POST issues` and link it with
`POST issues/{parent}/sub_issues` and its `id`, each with its own acceptance checks and the part of the parent's
plan that applies to it. They join the issue set. Tell the owner about the split when you
make it.

## 6. Fixing things yourself

Prefer a label: the workflows carry the repo's checks and its browser verification. Fix
in this session only what is small (a lint error, a failing assertion the diff explains,
a conflict) or what the same workflow has already failed on once. Then follow "Fixing
Existing PRs" and "Validation" in AGENTS.md.

The same holds for an issue, a comment or an answer you write: follow "What goes in this
file" at the top of AGENTS.md. Ask for no feature detail in AGENTS.md; a feature's
description goes in a code comment, a test or a file in `docs/`.

## 7. Merge gate

Run `git fetch origin main` first (§0). Merge a PR only when **all** of these hold on its
current head commit:

1. It is not a draft, and no `needs-human-input`, `visual-check` or `agent-review` label
   is pending.
2. CI `test`, `typecheck` and `build` are green (`GET commits/{sha}/check-runs`), and the
   Vercel deployment succeeded (`GET commits/{sha}/status`).
3. `## Visual Verification` holds a real report, not "Pending.", and it covers and passes
   each acceptance check of the issue. A `## Dev Server Issues` section stops the merge.
4. The Vercel preview check comment is ✅, or its concern is one you checked and dismissed
   in a PR comment that says why.
5. No review thread is unresolved (`GET pulls/{n}/ccr/review_threads`), and `mergeable_state` (`GET pulls/{n}`)
   is `clean`.
6. You read the diff yourself (`GET pulls/{n}/files`). It does what the issue asks and nothing unrelated, new
   behaviour has tests, and no test was skipped or deleted. Its change to AGENTS.md, if any,
   is one that "What goes in this file" at the top of AGENTS.md allows: no feature detail. If
   you would not approve it, don't merge it: say what is wrong in a PR comment and add
   `agent-review`.
7. The body still has `Closes #<issue>`.

Then merge with `PUT pulls/{n}/merge`, `merge_method=squash`, `sha` set to the head SHA you
checked (so a later push can't merge unchecked), and a `commit_title`, its own `-f` argument, of the
form `<Area>: <summary> (#<pr>)`, in the style of `git log --oneline main` (for
example `Practice table: a Load deck picker of its own (#1112)`). Confirm the issue
closed, and close it with `PATCH issues/{n}` (`state=closed`, `state_reason=completed`) if
not. Unsubscribe from the PR (`unsubscribe_pr_activity`).

After a merge, every other open PR in the set is behind `main`: update its branch before
its next gate check (`PUT pulls/{n}/update-branch`).

With `no-merge`, stop at the gate and list the PRs that pass it.

## 8. Reporting

Post to the owner only when something changes state or needs them, in one line:

```
#1114 merged (#1121) · #1115 PR #1122 in visual check · #1116 planning · #1117 waiting on you: <question>
```

Ask the owner only for decisions that are theirs: product behaviour the issue leaves
open, a design choice from `architecture-discussion`, a split that changes scope, or a PR
that fails the gate twice. Decide everything else, and say what you decided.

When the set is done, cancel pending check-ins and send a final table: issue, outcome,
PR, and anything left for the owner.

## Never

- Skip, disable or delete a test to get CI green.
- Push to `main` directly, or force-push a branch you did not create.
