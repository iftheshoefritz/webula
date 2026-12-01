// The PR of a workflow run whose `pull_requests[]` is empty (#2122). GitHub leaves it empty for
// most Claude Visual Check runs, though their event is `pull_request`.

/** Whether a run's record lacks a PR number that its branch can give. */
export function needsPrLookup(record) {
  return (
    record.number === null &&
    typeof record.event === 'string' &&
    record.event.startsWith('pull_request') &&
    typeof record.head_branch === 'string' &&
    record.head_branch !== ''
  );
}

/**
 * The number of the PR whose head is the run's branch and that was open when the run was created,
 * from the REST list of the branch's pulls, or null. A branch reused by a later PR has several;
 * the latest one opened before the run, and not closed before it, is the run's.
 */
export function prForRun(pulls, runCreatedAt) {
  const open = pulls.filter(
    (pull) => pull.created_at <= runCreatedAt && (pull.closed_at === null || pull.closed_at === undefined || pull.closed_at >= runCreatedAt),
  );
  open.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return open[0]?.number ?? null;
}
