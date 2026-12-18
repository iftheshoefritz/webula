import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const script = path.join(process.cwd(), 'scripts', 'worktree.sh');

let workdir: string;
let main: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

// A throwaway main checkout with an origin, a main branch, and a node_modules that holds a file
// and an absolute link to itself, as the cloud session's snapshot does (#2395).
beforeEach(() => {
  workdir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'worktree-')));
  const origin = path.join(workdir, 'origin.git');
  main = path.join(workdir, 'main');
  git(workdir, 'init', '--quiet', '--bare', '-b', 'main', origin);
  git(workdir, 'init', '--quiet', '-b', 'main', main);
  git(main, 'config', 'user.email', 'test@example.com');
  git(main, 'config', 'user.name', 'Test');
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
  git(main, 'add', '.gitignore');
  git(main, 'commit', '--quiet', '-m', 'init');
  git(main, 'remote', 'add', 'origin', origin);
  git(main, 'push', '--quiet', 'origin', 'main');
  fs.mkdirSync(path.join(main, 'node_modules', 'react'), { recursive: true });
  fs.writeFileSync(path.join(main, 'node_modules', 'react', 'index.js'), 'module.exports = 1;\n');
  fs.symlinkSync(path.join(main, 'node_modules'), path.join(main, 'node_modules', 'node_modules'));
});

afterEach(() => {
  fs.rmSync(workdir, { recursive: true, force: true });
});

function run(branch: string, dir: string) {
  return spawnSync('bash', [script, branch, dir], { cwd: main, encoding: 'utf8' });
}

describe('worktree.sh', () => {
  it('makes a worktree with a hardlinked node_modules and no link to the main checkout', () => {
    const dir = path.join(workdir, 'second');
    const result = run('feature', dir);
    expect(result.status).toBe(0);
    expect(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD').trim()).toBe('feature');
    const file = path.join('node_modules', 'react', 'index.js');
    expect(fs.statSync(path.join(dir, file)).ino).toBe(fs.statSync(path.join(main, file)).ino);
    expect(fs.existsSync(path.join(dir, 'node_modules', 'node_modules'))).toBe(false);
    expect(fs.lstatSync(path.join(main, 'node_modules', 'node_modules')).isSymbolicLink()).toBe(true);
  });

  it('fails and changes nothing when the directory or the branch exists', () => {
    const dir = path.join(workdir, 'second');
    expect(run('feature', dir).status).toBe(0);
    const again = run('other', dir);
    expect(again.status).not.toBe(0);
    expect(again.stderr).toContain('already exists');
    const sameBranch = run('feature', path.join(workdir, 'third'));
    expect(sameBranch.status).not.toBe(0);
    expect(sameBranch.stderr).toContain('already exists');
    expect(fs.existsSync(path.join(workdir, 'third'))).toBe(false);
    expect(git(main, 'branch', '--list', 'other').trim()).toBe('');
  });
});
