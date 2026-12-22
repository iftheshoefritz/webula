import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const script = path.join(process.cwd(), 'scripts', 'replace_pr_section.sh');

let workdir: string;

beforeEach(() => {
  workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'replace-pr-section-'));
});

afterEach(() => {
  fs.rmSync(workdir, { recursive: true, force: true });
});

function run(body: string, heading: string, report: string, flags: string[] = []): string {
  const bodyFile = path.join(workdir, 'body.md');
  const reportFile = path.join(workdir, 'report.md');
  fs.writeFileSync(bodyFile, body);
  fs.writeFileSync(reportFile, report);
  return execFileSync('bash', [script, ...flags, '657', heading, reportFile], {
    encoding: 'utf8',
    env: { ...process.env, PR_BODY_FILE: bodyFile },
  });
}

const body = [
  'Closes #644',
  '',
  '## Summary',
  '',
  '- Added a thing.',
  '',
  '## Visual Verification',
  '',
  'Pending.',
  '',
  '## Test plan',
  '',
  '- `yarn test`',
  '',
].join('\n');

describe('replace_pr_section.sh', () => {
  it('keeps the Closes line and the Summary section', () => {
    const out = run(body, '## Visual Verification', 'Visited `/decks?fixture=1`.\n');
    expect(out).toContain('Closes #644');
    expect(out).toContain('## Summary');
    expect(out).toContain('- Added a thing.');
  });

  it('replaces only the text of the named section', () => {
    const out = run(body, '## Visual Verification', 'Visited `/decks?fixture=1`.\n');
    expect(out).toContain('Visited `/decks?fixture=1`.');
    expect(out).not.toContain('Pending.');
    expect(out).toContain('## Test plan');
    expect(out).toContain('- `yarn test`');
  });

  it('replaces a section that ends the body', () => {
    const last = 'Closes #644\n\n## Visual Verification\n\nPending.\n';
    const out = run(last, '## Visual Verification', 'All checks passed.\n');
    expect(out).toContain('Closes #644');
    expect(out).toContain('All checks passed.');
    expect(out).not.toContain('Pending.');
  });

  it('keeps every section that comes after the one it replaces', () => {
    const out = run(body, '## Summary', '- A new summary.\n');
    expect(out).toContain('- A new summary.');
    expect(out).toContain('## Visual Verification');
    expect(out).toContain('Pending.');
  });

  it('keeps a subheading inside the section it replaces', () => {
    const withSub = ['Closes #644', '', '## Visual Verification', '', '### Viewport', '', 'Pending.', '', '## Test plan', ''].join('\n');
    const out = run(withSub, '## Visual Verification', 'Done.\n');
    expect(out).not.toContain('### Viewport');
    expect(out).toContain('Done.');
    expect(out).toContain('## Test plan');
  });

  it('fails and writes nothing when the body holds no such heading', () => {
    expect(() => run(body, '## Dev Server Issues', 'text\n')).toThrow();
  });

  it('keeps the attribution footer when it replaces the last section', () => {
    const withFooter = [
      'Closes #644',
      '',
      '## Visual Verification',
      '',
      'Pending.',
      '',
      '\u{1F916} Generated with [Claude Code](https://claude.com/claude-code)',
      '',
      'https://claude.ai/code/session_abc',
      '',
    ].join('\n');
    const out = run(withFooter, '## Visual Verification', 'All checks passed.\n');
    expect(out).toContain('Closes #644');
    expect(out).toContain('All checks passed.');
    expect(out).not.toContain('Pending.');
    expect(out).toContain('\u{1F916} Generated with [Claude Code](https://claude.com/claude-code)');
    expect(out).toContain('https://claude.ai/code/session_abc');
  });

  it('adds a missing section before the attribution footer', () => {
    const withFooter = [
      'Closes #644',
      '',
      '## Summary',
      '',
      '- Added a thing.',
      '',
      '\u{1F916} Generated with [Claude Code](https://claude.com/claude-code)',
      '',
    ].join('\n');
    const out = run(withFooter, '## Dev Server Issues', 'The dev server did not start.\n', ['--add-if-missing']);
    expect(out.indexOf('## Dev Server Issues')).toBeLessThan(out.indexOf('\u{1F916} Generated with'));
    expect(out).toContain('The dev server did not start.');
  });

  it('adds a missing section at the end with --add-if-missing', () => {
    const out = run(body, '## Dev Server Issues', 'The dev server did not start.\n', ['--add-if-missing']);
    expect(out).toContain('Closes #644');
    expect(out).toContain('## Test plan');
    expect(out).toContain('## Dev Server Issues');
    expect(out).toContain('The dev server did not start.');
    expect(out.indexOf('## Dev Server Issues')).toBeGreaterThan(out.indexOf('## Test plan'));
  });

  it('fails and writes nothing when the report file starts with the heading', () => {
    const report = '## Visual Verification\n\nAll checks passed.\n';
    expect(() => run(body, '## Visual Verification', report)).toThrow();
    expect(() => run(body, '## Dev Server Issues', '## Dev Server Issues\n\ntext\n', ['--add-if-missing'])).toThrow();
  });

  it('fails and writes nothing when the body holds the heading twice', () => {
    const twice = ['Closes #644', '', '## Measurement', '', 'One.', '', '## Measurement', '', 'Two.', ''].join('\n');
    expect(() => run(twice, '## Measurement', 'Three.\n')).toThrow();
  });

  it('fails when the new body drops a Closes line', () => {
    const inside = ['## Summary', '', 'Closes #644', '', '## Visual Verification', '', 'Pending.', ''].join('\n');
    expect(() => run(inside, '## Summary', '- A new summary.\n')).toThrow();
  });

  // A Claude Code session cannot reach GraphQL, so the script must read and
  // write the body with REST `gh api` on pulls/<n>, never with `gh pr` (#2384).
  describe('with gh stubbed', () => {
    function stubGh(served: string): { log: string; sent: string } {
      const bin = path.join(workdir, 'bin');
      fs.mkdirSync(bin);
      const log = path.join(workdir, 'gh.log');
      const sent = path.join(workdir, 'sent.md');
      const servedFile = path.join(workdir, 'served.md');
      fs.writeFileSync(servedFile, served);
      fs.writeFileSync(
        path.join(bin, 'gh'),
        [
          '#!/usr/bin/env bash',
          `printf '%s\\n' "$*" >> '${log}'`,
          '[ "$1" = api ] || { echo "not REST: $*" >&2; exit 9; }',
          'for a in "$@"; do case "$a" in body=@*) cat "${a#body=@}" > ' + `'${sent}'` + ';; esac; done',
          'case "$*" in',
          `  *"--method PATCH"*) echo https://github.com/o/r/pull/657 ;;`,
          `  *) cat '${servedFile}' ;;`,
          'esac',
        ].join('\n'),
        { mode: 0o755 },
      );
      return { log, sent };
    }

    function runStubbed(report: string): { calls: string[]; sent: string } {
      const { log, sent } = stubGh(body);
      const reportFile = path.join(workdir, 'report.md');
      fs.writeFileSync(reportFile, report);
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PATH: `${path.join(workdir, 'bin')}:${process.env.PATH}`,
        PR_BODY_FILE: '',
      };
      execFileSync('bash', [script, '657', '## Visual Verification', reportFile], {
        encoding: 'utf8',
        env,
      });
      return {
        calls: fs.readFileSync(log, 'utf8').trim().split('\n'),
        sent: fs.readFileSync(sent, 'utf8'),
      };
    }

    it('reads with GET pulls/<n> and writes with PATCH pulls/<n>', () => {
      const { calls } = runStubbed('Visited `/decks?fixture=1`.\n');
      expect(calls).toHaveLength(2);
      expect(calls[0]).toMatch(/^api repos\/\{owner\}\/\{repo\}\/pulls\/657 /);
      expect(calls[0]).not.toContain('PATCH');
      expect(calls[1]).toMatch(/^api --method PATCH repos\/\{owner\}\/\{repo\}\/pulls\/657 -F body=@/);
    });

    it('sends the whole body with the section replaced', () => {
      const { sent } = runStubbed('Visited `/decks?fixture=1`.\n');
      expect(sent).toContain('Closes #644');
      expect(sent).toContain('## Summary');
      expect(sent).toContain('Visited `/decks?fixture=1`.');
      expect(sent).not.toContain('Pending.');
      expect(sent).toContain('## Test plan');
    });
  });
});
