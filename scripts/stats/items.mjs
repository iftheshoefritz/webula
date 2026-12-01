// The item records of `scripts/collect_stats.mjs` (#1431): one closed issue or PR each (#2122).

/** `issue` or `pr` from a node's `__typename`, or null for any other node. */
export function itemKindOf(node) {
  if (node?.__typename === 'Issue') return 'issue';
  if (node?.__typename === 'PullRequest') return 'pr';
  return null;
}

/**
 * The record of a closed issue or PR, without the CI counts of a PR, or null for a node that is
 * neither. The kind comes from the node, never from the search that found it: from 2026-11-20 the
 * search `is:pr` returned issues, and 160 of them were filed as PRs (#2122).
 */
export function itemRecord(repo, node) {
  const kind = itemKindOf(node);
  if (kind === null) return null;
  const record = { repository: repo, kind, number: node.number, opened_at: node.createdAt, closed_at: node.closedAt };
  if (kind === 'pr') record.merged_at = node.mergedAt ?? null;
  record.state_reason = node.stateReason ? node.stateReason.toLowerCase() : null;
  record.first_label_at = node.timelineItems?.nodes?.[0]?.createdAt ?? null;
  if (kind === 'issue') {
    record.first_linked_pr_at =
      (node.closedByPullRequestsReferences?.nodes ?? []).map((pr) => pr.createdAt).sort()[0] ?? null;
  }
  return record;
}

/**
 * Whether a record is one of the issues filed as a PR (#2122). A PR record always has the key
 * `merged_at`, null when it closed unmerged; those records have none.
 */
export function isMisfiledItem(record) {
  return record.kind === 'pr' && !Object.hasOwn(record, 'merged_at');
}

/** Whether an ISO time falls on a UTC date from `since` to `until`, both inclusive. */
export function closedWithin(closedAt, since, until) {
  if (!closedAt) return false;
  const date = closedAt.slice(0, 10);
  return date >= since && date <= until;
}
