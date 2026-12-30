// The theme gives no standard Tailwind name another value (#3135). A person or an agent who knows
// Tailwind gets the size they expect from `text-sm` or `rounded-md`; the sizes under Tailwind's
// smallest text have names of their own (`text-2xs`, `text-3xs`, `text-4xs`). The standard names
// come from the `--text-*`, `--radius-*` and `--tracking-*` variables of the installed Tailwind, so
// the list follows its version.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import tailwindConfig from '../../tailwind.config.js';

const ROOT = join(__dirname, '..', '..');
const themeCss = readFileSync(join(ROOT, 'node_modules', 'tailwindcss', 'theme.css'), 'utf8');

/** The names of the standard Tailwind variables `--<namespace>-<name>`, with no `--` suffix. */
const standardNames = (namespace: string): string[] =>
  Array.from(themeCss.matchAll(new RegExp(`--${namespace}-([a-z0-9]+):`, 'g')), (m) => m[1]);

type Theme = Record<string, Record<string, unknown> | undefined>;
const theme = tailwindConfig.theme as Theme & { extend?: Theme };

const configNames = (key: string): string[] => [...Object.keys(theme[key] ?? {}), ...Object.keys(theme.extend?.[key] ?? {})];

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : /\.(tsx?|css)$/.test(name) ? [path] : [];
  });

describe('the standard Tailwind names of the theme', () => {
  it('reads the standard names of the installed Tailwind', () => {
    expect(standardNames('text')).toEqual(expect.arrayContaining(['xs', 'sm', 'base', 'lg', 'xl', '2xl']));
    expect(standardNames('radius')).toEqual(expect.arrayContaining(['sm', 'md', 'lg', 'xl']));
    expect(standardNames('tracking')).toEqual(expect.arrayContaining(['wide', 'wider']));
  });

  it.each([
    ['fontSize', 'text'],
    ['borderRadius', 'radius'],
    ['letterSpacing', 'tracking'],
  ])('the config gives no standard %s name another value', (key, namespace) => {
    const standard = standardNames(namespace);
    expect(configNames(key).filter((name) => standard.includes(name))).toEqual([]);
  });

  it('holds our three small text sizes, and no name that nothing uses', () => {
    expect(configNames('fontSize').sort()).toEqual(['2xs', '3xs', '4xs']);
    expect(configNames('transitionDuration')).toEqual([]);
  });

  // An arbitrary text size of 11, 10 or 9 px is `text-2xs`, `text-3xs` or `text-4xs`.
  it('no source file writes the small sizes as arbitrary values', () => {
    const offenders = filesUnder(join(ROOT, 'src'))
      .filter((path) => /(?<![\w-])text-\[(9|10|11)px\]/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(ROOT, path));
    expect(offenders).toEqual([]);
  });
});
