# GitHub calls: REST and the CCR routes

GraphQL and the GitHub MCP (`mcp__github__*`) are not available in a Claude Code session.
The session's proxy refuses GraphQL with `HTTP 403: GitHub GraphQL is not available`, so the `gh`
porcelain commands that use it fail there (#2384). Make every GitHub read and write with `gh api`
and the REST paths below.

Plain REST works in a Claude Code session, in the Actions workflows with their `GITHUB_TOKEN` and
with a local `gh` login. The `ccr/` routes exist only behind a Claude Code session's proxy; they
cover the four operations GitHub offers only in GraphQL. Use one only where the table names it.

`gh api` fills `{owner}` and `{repo}` from the git remote of the current directory, so run it inside
the checkout, or write `iftheshoefritz/webula`. `{n}` is the issue or PR number.

| To | Call |
|---|---|
| check who the session acts as | `gh api user --jq .login` (`GET /user`) |
| read an issue or a PR | `GET repos/{owner}/{repo}/issues/{n}` (labels, state, `pull_request` on a PR), `GET repos/{owner}/{repo}/pulls/{n}` (draft, `mergeable_state`, `head.sha`, body) |
| read comments | `GET repos/{owner}/{repo}/issues/{n}/comments?per_page=100&page=N` |
| list open issues | `GET repos/{owner}/{repo}/issues?state=open&per_page=100&page=N`; skip the rows that have `pull_request` |
| search issues or PRs | `gh api -X GET search/issues -f q='repo:iftheshoefritz/webula is:pr "#<n>" in:body'` (GitHub's query syntax; with `-f` and no `-X GET`, `gh api` sends a POST) |
| find the PR for an issue | the search above, or `GET repos/{owner}/{repo}/issues/{n}/timeline` and its `cross-referenced` events |
| create an issue | `POST repos/{owner}/{repo}/issues` with `-f title=… -F body=@file`, and no labels |
| edit an issue's title or body, or close it | `PATCH repos/{owner}/{repo}/issues/{n}` with `-f title=…`, `-F body=@file`, or `-f state=closed -f state_reason=completed` |
| comment on an issue or a PR | `POST repos/{owner}/{repo}/issues/{n}/comments` with `-F body=@file` |
| add a label to an issue or a PR | `POST repos/{owner}/{repo}/issues/{n}/labels` with `-f 'labels[]=<name>'` (adds; keeps the other labels) |
| remove a label | `DELETE repos/{owner}/{repo}/issues/{n}/labels/<name>` |
| list sub-issues, or link one | `GET repos/{owner}/{repo}/issues/{n}/sub_issues`; `POST repos/{owner}/{repo}/issues/{n}/sub_issues` with `-F sub_issue_id=<the child's id>` (its `id`, not its number) |
| read or write a PR body | `GET repos/{owner}/{repo}/pulls/{n}`, `PATCH repos/{owner}/{repo}/pulls/{n}` with `-F body=@file`; to change one section use `scripts/replace_pr_section.sh` |
| open a PR | `POST repos/{owner}/{repo}/pulls` with `-f title=… -f head=<branch> -f base=main -F body=@file`, and `-F draft=true` for a draft |
| read the diff and the changed files | `GET repos/{owner}/{repo}/pulls/{n}/files?per_page=100&page=N`, or `gh api repos/{owner}/{repo}/pulls/{n} -H 'Accept: application/vnd.github.diff'` |
| read reviews and review comments | `GET repos/{owner}/{repo}/pulls/{n}/reviews`, `GET repos/{owner}/{repo}/pulls/{n}/comments` |
| read review threads, resolved or not | `GET repos/{owner}/{repo}/pulls/{n}/ccr/review_threads` |
| resolve or unresolve a thread | `POST repos/{owner}/{repo}/pulls/{n}/ccr/comments/{comment_id}/resolve` (or `/unresolve`) |
| mark a draft ready, or back to draft | `POST repos/{owner}/{repo}/pulls/{n}/ccr/ready_for_review`, `POST repos/{owner}/{repo}/pulls/{n}/ccr/convert_to_draft` |
| enable or disable auto-merge | `PUT repos/{owner}/{repo}/pulls/{n}/ccr/auto_merge` with `-f merge_method=squash`, or `DELETE` |
| bring a PR up to date with `main` | `PUT repos/{owner}/{repo}/pulls/{n}/update-branch` with `-f expected_head_sha=<head sha>` |
| merge now | `PUT repos/{owner}/{repo}/pulls/{n}/merge` with `-f merge_method=squash -f sha=<head sha> -f commit_title='<title>'` |
| read CI | `GET repos/{owner}/{repo}/commits/{sha}/check-runs` (the jobs), `GET repos/{owner}/{repo}/commits/{sha}/status` (commit statuses, Vercel) |
| list a workflow's runs | `GET repos/{owner}/{repo}/actions/workflows/claude-implement.yml/runs?event=issues&per_page=20` |
| re-run a run's failed jobs | `POST repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs`; `{run_id}` is the number after `/actions/runs/` in the `details_url` of a check run whose `app.slug` is `github-actions`. Writes under `check-runs` and `check-suites` are refused |
| read why a run failed | `GET repos/{owner}/{repo}/actions/runs/{run_id}/logs`, the zip of AGENTS.md › "To read why a workflow run failed" |
| watch a PR's events | the `subscribe_pr_activity` and `unsubscribe_pr_activity` tools, which remain |

Three traps:

- `--paginate` can stop after the first page. Page with `per_page=100&page=N` until a page comes
  back short.
- Pass a value that holds a colon or spaces, such as a merge title, as its own `-f` argument. Never
  split values with `IFS=:` in a shell loop: that cut two squash titles to "Practice table".
- A body goes in with `-F body=@file`, not `-f body="$(cat file)"`, so quoting cannot change it.
