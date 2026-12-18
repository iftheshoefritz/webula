import fs from 'fs';
import os from 'os';
import path from 'path';
import { checkNodeModulesLink } from '../../jest.globalSetup';

let workdir: string;

beforeEach(() => {
  workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'jest-global-setup-'));
});

afterEach(() => {
  fs.rmSync(workdir, { recursive: true, force: true });
});

function checkout(name: string): string {
  const dir = path.join(workdir, name);
  fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true });
  return dir;
}

describe('checkNodeModulesLink', () => {
  it('passes a node_modules with no inner link', () => {
    expect(() => checkNodeModulesLink(checkout('main'))).not.toThrow();
  });

  it('passes a link to its own node_modules, as in the main checkout', () => {
    const main = checkout('main');
    fs.symlinkSync(path.join(main, 'node_modules'), path.join(main, 'node_modules', 'node_modules'));
    expect(() => checkNodeModulesLink(main)).not.toThrow();
  });

  it("throws on a link to another checkout's node_modules, and names the fix", () => {
    const main = checkout('main');
    const second = checkout('second');
    const link = path.join(second, 'node_modules', 'node_modules');
    fs.symlinkSync(path.join(main, 'node_modules'), link);
    expect(() => checkNodeModulesLink(second)).toThrow(link);
    expect(() => checkNodeModulesLink(second)).toThrow(`rm ${link}`);
    expect(() => checkNodeModulesLink(second)).toThrow('scripts/worktree.sh');
  });
});
