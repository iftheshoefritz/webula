import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

import { days, monthWindows, rateLimitWait } from '../../../scripts/stats/backfill.mjs';
import { countIssues, openIssueStatus } from '../../../scripts/stats/issueStatus.mjs';
import { closedWithin, isMisfiledItem, itemKindOf, itemRecord } from '../../../scripts/stats/items.mjs';
import { groupByMonth, mergeLines, monthOf, parseLines } from '../../../scripts/stats/records.mjs';
import {
  claudeFromLog,
  claudeFromRecord,
  findResultRecord,
  findResultRecords,
  needsCacheTokens,
  needsSessionTotals,
  needsToolCalls,
  targetFromLog,
  withoutSessionTotals,
} from '../../../scripts/stats/resultRecord.mjs';
import { needsPrLookup, prForRun } from '../../../scripts/stats/runPr.mjs';
import { TOP_FOLDERS, bashKind, callFolders, folderOf, toolCallsFromMessages } from '../../../scripts/stats/toolCalls.mjs';

const fixtures = path.join(__dirname, 'fixtures');
const log = (name: string) => fs.readFileSync(path.join(fixtures, name), 'utf8');

describe('the result record parser', () => {
  const expected = {
    subtype: 'success',
    is_error: false,
    num_turns: 14,
    duration_ms: 159477,
    duration_api_ms: 150020,
    total_cost_usd_estimate: 0.6852023999999999,
    models: {
      'claude-haiku-4-5-20251001': {
        input_tokens: 2480,
        cache_creation_input_tokens: null,
        cache_read_input_tokens: null,
        output_tokens: 15,
      },
      'claude-opus-5-5': {
        input_tokens: 28,
        cache_creation_input_tokens: 41250,
        cache_read_input_tokens: 703097,
        output_tokens: 7222,
      },
    },
  };

  it('reads a record whose is_error follows "type": "result"', () => {
    expect(claudeFromLog(log('result-type-first.log'))).toEqual({ ...expected, result_records: 1 });
  });

  it('reads a record whose is_error comes before "type": "result"', () => {
    expect(claudeFromLog(log('result-is-error-first.log'))).toEqual({ ...expected, result_records: 1 });
  });

  it('finds one record in a log whose result text holds a "{" line', () => {
    expect(findResultRecords(log('result-type-first.log'))).toHaveLength(1);
  });

  it('keeps the whole multi-line result, past a line that is "}" alone', () => {
    const record = findResultRecord(log('result-type-first.log'));
    expect(record.result).toBe(
      'All five checks pass.\n\n{\n  "type": "result" is quoted here\n}\nI wrote the Visual Verification section.',
    );
  });

  it('gives no claude field for a log with no result record', () => {
    expect(claudeFromLog(log('result-none.log'))).toBeUndefined();
  });

  it('gives null for all four token counts of a short result record (#2116)', () => {
    // Claude Issue Outcome printed this record before it set show_full_output.
    const claude = claudeFromRecord({
      type: 'result',
      subtype: 'success',
      total_cost_usd: 0.2,
      modelUsage: { 'claude-opus-5-5': { contextWindow: 200000, maxOutputTokens: 32000 } },
    });
    expect(claude?.models).toEqual({
      'claude-opus-5-5': {
        input_tokens: null,
        cache_creation_input_tokens: null,
        cache_read_input_tokens: null,
        output_tokens: null,
      },
    });
  });

  it('reads a filed run again only when a model lacks the cache keys (#2116)', () => {
    const old = { claude: { models: { 'claude-opus-5-5': { input_tokens: 42, output_tokens: 13293 } } } };
    expect(needsCacheTokens(old)).toBe(true);
    const short = {
      claude: {
        models: {
          'claude-opus-5-5': {
            input_tokens: null,
            cache_creation_input_tokens: null,
            cache_read_input_tokens: null,
            output_tokens: null,
          },
        },
      },
    };
    expect(needsCacheTokens(short)).toBe(false);
    expect(needsCacheTokens({ claude: claudeFromLog(log('result-type-first.log')) })).toBe(false);
    expect(needsCacheTokens({ claude: { models: {} } })).toBe(false);
    expect(needsCacheTokens({})).toBe(false);
  });

  describe('a session with follow-up queries (#2385)', () => {
    it('sums the turns and durations and takes the session totals from the last record', () => {
      expect(findResultRecords(log('result-follow-ups.log'))).toHaveLength(3);
      expect(claudeFromLog(log('result-follow-ups.log'))).toEqual({
        subtype: 'success',
        is_error: false,
        num_turns: 75,
        duration_ms: 666973 + 2105 + 1972,
        duration_api_ms: 379853,
        total_cost_usd_estimate: 4.98,
        models: {
          'claude-opus-5-5': {
            input_tokens: 120,
            cache_creation_input_tokens: 50000,
            cache_read_input_tokens: 900000,
            output_tokens: 20200,
          },
        },
        result_records: 3,
      });
    });

    it('keeps the error of a main query that hit the turn limit before a success follow-up', () => {
      const claude = claudeFromLog(log('result-follow-ups-max-turns.log'));
      expect(claude?.subtype).toBe('error_max_turns');
      expect(claude?.is_error).toBe(true);
    });

    it('combines only the session of the last record', () => {
      const other = log('result-type-first.log');
      const claude = claudeFromLog(`${log('result-follow-ups.log')}${other}`);
      expect(claude?.result_records).toBe(1);
      expect(claude?.num_turns).toBe(14);
    });

    it('reads a filed record again only before the cutoff and without the marker', () => {
      const before = '2026-09-19T10:00:00Z';
      expect(needsSessionTotals({ created_at: before, claude: { num_turns: 1 } })).toBe(true);
      expect(needsSessionTotals({ created_at: before, claude: { num_turns: 75, result_records: 3 } })).toBe(false);
      expect(needsSessionTotals({ created_at: before, claude: { num_turns: null, result_records: null } })).toBe(false);
      expect(needsSessionTotals({ created_at: '2026-09-25T16:31:12Z', claude: { num_turns: 1 } })).toBe(false);
      expect(needsSessionTotals({ created_at: before })).toBe(false);
    });

    it('nulls the turns and duration of an expired record and keeps the rest', () => {
      const models = {
        'claude-opus-5-5': { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 3, output_tokens: 4 },
      };
      const filed = {
        run_id: 7,
        created_at: '2026-08-30T10:00:00Z',
        claude: {
          subtype: 'success',
          is_error: false,
          num_turns: 1,
          duration_ms: 1972,
          duration_api_ms: 379853,
          total_cost_usd_estimate: 4.98,
          models,
        },
      };
      const nulled = withoutSessionTotals(filed);
      expect(nulled).toEqual({
        ...filed,
        claude: { ...filed.claude, num_turns: null, duration_ms: null, result_records: null },
      });
      expect(needsSessionTotals(nulled)).toBe(false);
    });
  });

  it('finds the target as the classifier does', () => {
    expect(targetFromLog(log('result-type-first.log'))).toBe(1425);
    expect(targetFromLog(log('result-none.log'))).toBe(1429);
    expect(targetFromLog('no number here')).toBeNull();
  });
});

describe('the tool calls of a run (#3162)', () => {
  const R = '/home/runner/work/webula/webula';

  it('counts the main-thread calls of the session combined', () => {
    const claude = claudeFromLog(log('tool-calls.log'));
    expect(claude?.subtype).toBe('error_max_turns');
    expect(claude?.tool_calls).toEqual({
      total: 6,
      by_tool: { Bash: 4, Edit: 1, Read: 1 },
      per_message: { '1': 4, '2': 1 },
      bash_kinds: { check: 1, edit: 1, read: 2 },
      folders: { 'AGENTS.md': 1, 'src/app/decks': 1, 'src/lib/cards': 2 },
      first_edit: 4,
    });
  });

  it('gives no tool_calls to a log with no assistant message', () => {
    for (const name of ['result-type-first.log', 'result-none.log', 'result-follow-ups.log']) {
      const claude = claudeFromLog(log(name));
      expect(claude === undefined || !('tool_calls' in claude)).toBe(true);
    }
  });

  it('files the same bytes twice', () => {
    const record = {
      repository: 'r',
      run_id: 1,
      run_attempt: 1,
      created_at: '2026-12-01T10:00:00Z',
      claude: claudeFromLog(log('tool-calls.log')),
    };
    const once = mergeLines('runs', '', [record]);
    expect(mergeLines('runs', once, [{ ...record, claude: claudeFromLog(log('tool-calls.log')) }])).toBe(once);
  });

  it.each([
    ["sed -i 's/a/b/' x.ts", 'edit'],
    ['sed -E -i.bak "s/a/b/" x.ts', 'edit'],
    ["perl -pi -e 's/a/b/' x.ts", 'edit'],
    ["cat > notes.md <<'EOF'\nhello\nEOF", 'edit'],
    ["cat <<'EOF' > notes.md\nhello\nEOF", 'edit'],
    ['echo hi | tee out.txt', 'edit'],
    ["python3 - <<'EOF'\nopen('x.ts', 'w').write('y')\nEOF", 'edit'],
    ["node -e \"require('fs').writeFileSync('x', 'y')\"", 'edit'],
    ['grep -n foo x.ts && sed -i "s/a/b/" x.ts', 'edit'],
    ['yarn test 2>&1 | tail -20', 'check'],
    ['npx jest src/tests/lib', 'check'],
    ['node node_modules/typescript/bin/tsc --noEmit', 'check'],
    ['yarn format:check', 'check'],
    ['git diff --stat | head', 'git'],
    ['gh issue view 1 --json body', 'gh'],
    ['gh pr create --draft --body "$(cat <<\'EOF\'\nUse sed -i -> here\nEOF\n)"', 'gh'],
    ['npx agent-browser snapshot', 'browser'],
    ['bash scripts/practice_drag.sh a b', 'browser'],
    ['sed -n 1,40p x.ts', 'read'],
    ['cat x.ts 2>/dev/null', 'read'],
    ['cd /repo && grep -rn foo src', 'read'],
    ["python3 -c 'print(1)'", 'other'],
    ['sleep 5', 'other'],
    ['echo .github/ ghost', 'other'],
  ])('a Bash command %p is %p', (command, kind) => {
    expect(bashKind(command)).toBe(kind);
  });

  it.each([
    ['src/app/decks/practice/PracticeTable.tsx', 'src/app/decks'],
    ['src/lib/cards/', 'src/lib/cards'],
    ['src/lib/effectSteps.ts', 'src/lib'],
    ['docs/rulebook/13-glossary.md', 'docs/rulebook'],
    ['public/cardimages/a/b.jpg', 'public/cardimages'],
    ['scripts/stats/toolCalls.mjs', 'scripts/stats'],
    ['AGENTS.md', 'AGENTS.md'],
    ['.github/workflows/ci.yml', '.github/workflows'],
    [`${R}/src/lib/cards/x.ts`, 'src/lib/cards'],
    [`${R}/docs/stats.md`, 'docs'],
    ['src/**/*.ts', 'src'],
    ['src/lib/stats.ts:120', 'src/lib'],
    ['/tmp/out.log', null],
    ['/home/runner/.claude/x.json', null],
    [R, null],
    ['origin/main', null],
    ['repos/iftheshoefritz/webula', null],
    ['node_modules/typescript/bin/tsc', null],
  ])('the path %p counts under %p', (p, folder) => {
    expect(folderOf(p)).toBe(folder);
  });

  it('names every tracked folder at the top of the repository', () => {
    const root = path.join(__dirname, '../../..');
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })
      .split('\0')
      .filter((file) => file.includes('/'))
      .map((file) => file.split('/')[0]);
    expect([...TOP_FOLDERS].sort()).toEqual([...new Set(tracked)].sort());
  });

  it('counts the calls of one message that the log prints as several records', () => {
    const record = (id: string, command: string) => ({
      message: { id, content: [{ type: 'tool_use', name: 'Bash', input: { command } }] },
    });
    const messages = [
      { message: { id: 'a', content: [{ type: 'text', text: 'Both.' }] } },
      record('a', 'ls docs'),
      record('a', 'git diff origin/main'),
      record('b', 'yarn test'),
    ];
    expect(toolCallsFromMessages(messages)).toMatchObject({ total: 3, per_message: { '1': 1, '2': 1 }, folders: {} });
  });

  it('counts a call once per folder it names', () => {
    expect(
      callFolders({ name: 'Bash', input: { command: `grep -n a src/lib/cards/a.ts src/lib/cards/b.ts ${R}/docs/rulebook/x.md /tmp/y` } }),
    ).toEqual(['docs/rulebook', 'src/lib/cards']);
    expect(callFolders({ name: 'Grep', input: { pattern: 'x', path: `${R}/src/lib` } })).toEqual(['src/lib']);
    expect(callFolders({ name: 'Bash', input: { command: 'yarn test' } })).toEqual([]);
    // A bare name is a pattern more often than a top-level file; a quoted string with a space is text.
    expect(callFolders({ name: 'Bash', input: { command: 'find src -name GameMenu.tsx; cat package.json' } })).toEqual(['package.json']);
    expect(
      callFolders({ name: 'Bash', input: { command: `sed -i "s#from './useLeanCamera'#from '../lib/x'#" src/lib/cards/a.ts` } }),
    ).toEqual(['src/lib/cards']);
  });

  it('sums the folders under 1% of the calls under other', () => {
    const call = (file: string) => ({ type: 'tool_use', name: 'Read', input: { file_path: file } });
    const messages = [
      ...Array.from({ length: 199 }, () => ({ message: { content: [call('src/lib/cards/a.ts')] } })),
      { message: { content: [call('docs/rulebook/a.md')] } },
      { message: { content: [call('public/x/y.txt'), call('scripts/stats/a.mjs')] } },
    ];
    const toolCalls = toolCallsFromMessages(messages);
    expect(toolCalls?.total).toBe(202);
    expect(toolCalls?.folders).toEqual({ other: 3, 'src/lib/cards': 199 });
    expect(toolCalls?.first_edit).toBeNull();
    expect(toolCallsFromMessages([])).toBeUndefined();
  });

  it('reads a filed record again only for a full record with no tool_calls', () => {
    const full = { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 3, output_tokens: 4 };
    const short = { input_tokens: null, cache_creation_input_tokens: null, cache_read_input_tokens: null, output_tokens: null };
    expect(needsToolCalls({ claude: { models: { opus: full } } })).toBe(true);
    expect(needsToolCalls({ claude: { models: { opus: short } } })).toBe(false);
    expect(needsToolCalls({ claude: { models: { opus: full }, tool_calls: { total: 1 } } })).toBe(false);
    expect(needsToolCalls({ claude: { models: {} } })).toBe(false);
    expect(needsToolCalls({})).toBe(false);
  });
});

describe('the issue status counts', () => {
  it('counts an open issue under the status label added last', () => {
    const issue = {
      labels: ['bug', 'needs-plan', 'agent-error:max-turns', 'ready-for-dev'],
      labelEvents: [
        { label: 'ready-for-dev', createdAt: '2026-10-01T10:00:00Z' },
        { label: 'agent-error:max-turns', createdAt: '2026-10-03T10:00:00Z' },
        { label: 'needs-plan', createdAt: '2026-10-02T10:00:00Z' },
        { label: 'bug', createdAt: '2026-10-04T10:00:00Z' },
      ],
      hasOpenPr: true,
    };
    expect(openIssueStatus(issue)).toBe('agent-error:max-turns');
  });

  it('counts a status label that was added again by its newest event', () => {
    const issue = {
      labels: ['needs-plan', 'blocked'],
      labelEvents: [
        { label: 'needs-plan', createdAt: '2026-10-01T10:00:00Z' },
        { label: 'blocked', createdAt: '2026-10-02T10:00:00Z' },
        { label: 'needs-plan', createdAt: '2026-10-05T10:00:00Z' },
      ],
      hasOpenPr: false,
    };
    expect(openIssueStatus(issue)).toBe('needs-plan');
  });

  it('counts an open issue with no status and a linked open PR as open-with-pr', () => {
    // needs-plan was added and then removed: the linked open PR wins.
    const issue = {
      labels: ['bug'],
      labelEvents: [{ label: 'needs-plan', createdAt: '2026-10-01T10:00:00Z' }],
      hasOpenPr: true,
    };
    expect(openIssueStatus(issue)).toBe('open-with-pr');
  });

  it('counts an open issue with no status and no PR as open-no-status', () => {
    expect(openIssueStatus({ labels: [], labelEvents: [], hasOpenPr: false })).toBe('open-no-status');
  });

  it('counts each issue once, and the closed issues by state_reason', () => {
    const open = [
      { labels: ['blocked'], labelEvents: [{ label: 'blocked', createdAt: '2026-10-01T10:00:00Z' }], hasOpenPr: false },
      { labels: [], labelEvents: [], hasOpenPr: true },
      { labels: [], labelEvents: [], hasOpenPr: false },
      { labels: [], labelEvents: [], hasOpenPr: false },
    ];
    const closed = [
      { stateReason: 'COMPLETED' },
      { stateReason: 'COMPLETED' },
      { stateReason: 'NOT_PLANNED' },
      { stateReason: 'DUPLICATE' },
    ];
    const counts = countIssues(open, closed);
    expect(counts).toEqual({
      blocked: 1,
      completed: 2,
      duplicate: 1,
      not_planned: 1,
      'open-no-status': 2,
      'open-with-pr': 1,
    });
    expect(Object.keys(counts)).toEqual(Object.keys(counts).sort());
  });
});

describe('the month files', () => {
  const run = (id: number, attempt: number, createdAt: string, conclusion = 'success') => ({
    repository: 'iftheshoefritz/webula',
    workflow: 'CI',
    run_id: id,
    run_attempt: attempt,
    created_at: createdAt,
    conclusion,
  });

  it('is idempotent and dedupes by key', () => {
    const records = [run(2, 1, '2026-10-30T10:00:00Z'), run(1, 1, '2026-10-30T09:00:00Z')];
    const once = mergeLines('runs', '', records);
    const twice = mergeLines('runs', once, records);
    expect(twice).toBe(once);
    expect(parseLines(once).map((r) => r.run_id)).toEqual([1, 2]);
    expect(once).toBe(
      once
        .split('\n')
        .filter(Boolean)
        .map((line) => line + '\n')
        .join(''),
    );
    expect(once).not.toContain('  ');

    const rerun = run(2, 2, '2026-10-30T10:00:00Z');
    const updated = mergeLines('runs', once, [run(1, 1, '2026-10-30T09:00:00Z', 'failure'), rerun]);
    expect(parseLines(updated).map((r) => [r.run_id, r.run_attempt, r.conclusion])).toEqual([
      [1, 1, 'failure'],
      [2, 1, 'success'],
      [2, 2, 'success'],
    ]);
  });

  it('dedupes snapshots by date and items by number and kind', () => {
    const snapshot = (counts: Record<string, number>) => ({ repository: 'r', date: '2026-10-31', counts });
    expect(parseLines(mergeLines('issues', mergeLines('issues', '', [snapshot({ a: 1 })]), [snapshot({ a: 2 })]))).toEqual([
      snapshot({ a: 2 }),
    ]);
    // A PR record always has merged_at; one without it is an issue filed as a PR, and the merge drops it (#2122).
    const item = (number: number, kind: string) => ({
      repository: 'r',
      kind,
      number,
      closed_at: '2026-10-31T00:00:00Z',
      ...(kind === 'pr' ? { merged_at: null } : {}),
    });
    const text = mergeLines('items', '', [item(5, 'issue'), item(5, 'pr'), item(5, 'issue')]);
    expect(parseLines(text)).toEqual([item(5, 'issue'), item(5, 'pr')]);
  });

  it('files a record in the month of its own time', () => {
    expect(monthOf('2026-10-31T23:59:59Z')).toBe('2026-10');
    const groups = groupByMonth('runs', [run(1, 1, '2026-10-31T23:59:59Z'), run(2, 1, '2026-11-01T00:00:00Z')]);
    expect(Object.keys(groups).sort()).toEqual(['2026-10', '2026-11']);
    expect(groups['2026-11'].map((r: { run_id: number }) => r.run_id)).toEqual([2]);
    const items = groupByMonth('items', [{ closed_at: '2026-09-30T12:00:00Z' }]);
    expect(Object.keys(items)).toEqual(['2026-09']);
    expect(Object.keys(groupByMonth('issues', [{ date: '2026-03-08' }]))).toEqual(['2026-03']);
  });
});

describe('a backfill', () => {
  const headers = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

  it('lists every day of the window, both ends included, across a month end', () => {
    expect(days('2026-10-30', '2026-11-02')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
  });

  it('splits the window at month ends, so no search passes 1,000 results', () => {
    expect(monthWindows('2026-09-29', '2026-11-03')).toEqual([
      ['2026-09-29', '2026-09-30'],
      ['2026-10-01', '2026-10-31'],
      ['2026-11-01', '2026-11-03'],
    ]);
    expect(monthWindows('2026-11-05', '2026-11-05')).toEqual([['2026-11-05', '2026-11-05']]);
  });

  it('waits until the reset, plus 5 s, when the hourly limit is used up', () => {
    const now = 1_000_000_000_000;
    const reset = String(now / 1000 + 600);
    expect(rateLimitWait(403, headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }), now)).toBe(605_000);
  });

  it('waits for Retry-After on a secondary rate limit', () => {
    expect(rateLimitWait(429, headers({ 'retry-after': '30' }))).toBe(30_000);
  });

  it('does not wait on a 403 that is not a rate limit, nor on a success', () => {
    expect(rateLimitWait(403, headers({ 'x-ratelimit-remaining': '4000' }))).toBe(0);
    expect(rateLimitWait(200, headers({ 'x-ratelimit-remaining': '0' }))).toBe(0);
  });
});

describe('the item records (#2122)', () => {
  const issueNode = {
    __typename: 'Issue',
    number: 1996,
    createdAt: '2026-11-18T10:00:00Z',
    closedAt: '2026-11-20T22:50:00Z',
    stateReason: 'COMPLETED',
    timelineItems: { nodes: [{ createdAt: '2026-11-18T11:00:00Z' }] },
    closedByPullRequestsReferences: { nodes: [{ createdAt: '2026-11-19T09:00:00Z' }, { createdAt: '2026-11-18T12:00:00Z' }] },
  };
  const prNode = {
    __typename: 'PullRequest',
    number: 2047,
    createdAt: '2026-11-29T04:38:25Z',
    closedAt: '2026-11-29T05:11:54Z',
    mergedAt: '2026-11-29T05:11:54Z',
    headRefName: 'issue-2021-return-to-hand-orders',
    timelineItems: { nodes: [] },
  };

  it('takes the kind from __typename, not from the search that found the node', () => {
    expect(itemKindOf(issueNode)).toBe('issue');
    expect(itemKindOf(prNode)).toBe('pr');
    expect(itemKindOf({ __typename: 'Discussion' })).toBeNull();
    expect(itemRecord('r', { __typename: 'Discussion', number: 1 })).toBeNull();
  });

  it('files an issue that a PR search returned as an issue, with no merged_at', () => {
    expect(itemRecord('r', issueNode)).toEqual({
      repository: 'r',
      kind: 'issue',
      number: 1996,
      opened_at: '2026-11-18T10:00:00Z',
      closed_at: '2026-11-20T22:50:00Z',
      state_reason: 'completed',
      first_label_at: '2026-11-18T11:00:00Z',
      first_linked_pr_at: '2026-11-18T12:00:00Z',
    });
  });

  it('files a PR with merged_at, null when it closed unmerged', () => {
    expect(itemRecord('r', prNode)).toMatchObject({ kind: 'pr', number: 2047, merged_at: '2026-11-29T05:11:54Z', first_label_at: null });
    expect(itemRecord('r', { ...prNode, mergedAt: null })).toHaveProperty('merged_at', null);
  });

  it('drops the issues filed as PRs at every merge, and keeps the real PRs', () => {
    const misfiled = {
      repository: 'r',
      kind: 'pr',
      number: 1996,
      opened_at: 'a',
      closed_at: '2026-11-20T22:50:00Z',
      state_reason: null,
      first_label_at: null,
      pushes: 0,
      ci_runs: 0,
    };
    const issue = itemRecord('r', issueNode);
    const pr = { ...itemRecord('r', prNode), pushes: 2, ci_runs: 3 };
    expect(isMisfiledItem(misfiled)).toBe(true);
    expect(isMisfiledItem(pr)).toBe(false);
    expect(isMisfiledItem({ ...pr, merged_at: null })).toBe(false);
    expect(isMisfiledItem(issue)).toBe(false);
    const text = [misfiled, issue].map((r) => JSON.stringify(r) + '\n').join('');
    expect(parseLines(mergeLines('items', text, [])).map((r) => [r.kind, r.number])).toEqual([['issue', 1996]]);
    expect(parseLines(mergeLines('items', '', [misfiled, pr])).map((r) => [r.kind, r.number])).toEqual([['pr', 2047]]);
  });

  it('puts a close in a window of UTC dates, both ends included', () => {
    expect(closedWithin('2026-11-01T00:00:00Z', '2026-11-01', '2026-11-30')).toBe(true);
    expect(closedWithin('2026-11-30T23:59:59Z', '2026-11-01', '2026-11-30')).toBe(true);
    expect(closedWithin('2026-10-31T23:59:59Z', '2026-11-01', '2026-11-30')).toBe(false);
    expect(closedWithin(null, '2026-11-01', '2026-11-30')).toBe(false);
  });
});

describe('the PR of a run with no pull_requests[] (#2122)', () => {
  const visualCheck = {
    number: null,
    event: 'pull_request',
    head_branch: 'issue-2021-return-to-hand-orders',
    created_at: '2026-11-29T04:38:31Z',
  };

  it('looks up a pull_request run with no number and a branch, and nothing else', () => {
    expect(needsPrLookup(visualCheck)).toBe(true);
    expect(needsPrLookup({ ...visualCheck, event: 'pull_request_target' })).toBe(true);
    expect(needsPrLookup({ ...visualCheck, number: 2047 })).toBe(false);
    expect(needsPrLookup({ ...visualCheck, event: 'push' })).toBe(false);
    expect(needsPrLookup({ ...visualCheck, event: 'issues' })).toBe(false);
    expect(needsPrLookup({ ...visualCheck, head_branch: null })).toBe(false);
  });

  it('takes the PR of the branch that was open when the run was created', () => {
    const pulls = [{ number: 2047, created_at: '2026-11-29T04:38:25Z', closed_at: '2026-11-29T05:11:54Z' }];
    expect(prForRun(pulls, visualCheck.created_at)).toBe(2047);
    expect(prForRun(pulls, '2026-11-29T04:38:00Z')).toBeNull();
    expect(prForRun(pulls, '2026-11-29T06:00:00Z')).toBeNull();
    expect(prForRun([], visualCheck.created_at)).toBeNull();
  });

  it('takes the latest open PR when a branch was reused', () => {
    const pulls = [
      { number: 10, created_at: '2026-11-01T00:00:00Z', closed_at: '2026-11-02T00:00:00Z' },
      { number: 20, created_at: '2026-11-03T00:00:00Z', closed_at: null },
    ];
    expect(prForRun(pulls, '2026-11-01T12:00:00Z')).toBe(10);
    expect(prForRun(pulls, '2026-11-04T00:00:00Z')).toBe(20);
  });
});
