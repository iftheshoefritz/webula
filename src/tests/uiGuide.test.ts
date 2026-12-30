// `docs/ui-guide.md` names the components to reuse (#3134). The guide it replaced described classes that no longer
// existed, and no check said so. This test fails on a repo path in backticks or a relative Markdown link that does
// not exist, and on a `?fixture=` of the practice table that `docs/practice-fixtures.md` does not list.

import { existsSync, readFileSync } from 'fs';
import { dirname, join } from 'path';

const ROOT = join(__dirname, '..', '..');
const GUIDE = join(ROOT, 'docs', 'ui-guide.md');
const guide = readFileSync(GUIDE, 'utf8');

describe('docs/ui-guide.md', () => {
  it('names only paths that exist', () => {
    const paths = [...guide.matchAll(/`((?:src|docs|scripts|\.github)\/[^`\s]+)`/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !existsSync(join(ROOT, path)))).toEqual([]);
  });

  it('links only files that exist', () => {
    const links = [...guide.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]).filter((href) => !/^[a-z]+:/.test(href));
    expect(links.filter((href) => !existsSync(join(dirname(GUIDE), href)))).toEqual([]);
  });

  it('opens only the fixtures that exist', () => {
    const listed = readFileSync(join(ROOT, 'docs', 'practice-fixtures.md'), 'utf8');
    const urls = [...guide.matchAll(/`(\/decks[^`\s]*\?fixture=([\w-]+)[^`\s]*)`/g)];
    expect(urls.length).toBeGreaterThan(0);
    const unknown = urls
      .filter(([, url, name]) => !(url.startsWith('/decks?') && name === '1'))
      .filter(([, url, name]) => !(url.startsWith('/decks/practice?') && listed.includes(`\`?fixture=${name}\``)))
      .map(([, url]) => url);
    expect(unknown).toEqual([]);
  });
});
