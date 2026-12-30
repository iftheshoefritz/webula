// The theme's text is readable (#3133): every text colour of the theme in `globals.css` but `text-disabled`
// reaches the WCAG 2 contrast of 4.5:1 on each background, and `text-muted`, which reaches only 4.07:1
// on `bg-raised`, never shares a `className` with it. `text-disabled` is for placeholders and decorative
// glyphs beside a control, so it is exempt.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { themeNames, themeVariables } from './themeVariables';

const ROOT = join(__dirname, '..', '..');
const variables = themeVariables();
const colors = themeNames('color', variables);

const themeColors = (prefix: string): [string, string][] =>
  colors.filter((name) => name.startsWith(prefix)).map((name) => [name, variables.get(`--color-${name}`)!]);

/** The WCAG 2 relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : /\.(tsx|css)$/.test(name) ? [path] : [];
  });

describe('the contrast of the theme', () => {
  const backgrounds = themeColors('bg-');
  const texts = themeColors('text-').filter(([name]) => name !== 'text-disabled');

  it('computes the WCAG ratio', () => {
    expect(contrast('#888888', '#0d0f0d')).toBeCloseTo(5.43, 1);
    expect(contrast('#888888', '#262b26')).toBeCloseTo(4.07, 1);
    expect(contrast('#666666', '#0d0f0d')).toBeCloseTo(3.35, 1);
  });

  it('holds the three backgrounds and the text colours', () => {
    expect(backgrounds.map(([name]) => name).sort()).toEqual(['bg-primary', 'bg-raised', 'bg-secondary']);
    expect(texts.map(([name]) => name)).toContain('text-muted');
  });

  it.each(backgrounds)('every text colour but text-disabled reaches 4.5:1 on %s', (bgName, bg) => {
    const failing = texts
      .filter(([name]) => !(bgName === 'bg-raised' && name === 'text-muted'))
      .filter(([, fg]) => contrast(fg, bg) < 4.5)
      .map(([name, fg]) => `${name} ${contrast(fg, bg).toFixed(2)}:1`);
    expect(failing).toEqual([]);
  });

  // Tailwind drops an unknown colour with no error, so a colour that leaves the theme would leave its text unstyled.
  it('every text-text-* class of src names a colour of the theme', () => {
    const unknown = filesUnder(join(ROOT, 'src'))
      .filter((path) => !path.includes(`${join('src', 'tests')}`))
      .flatMap((path) =>
        [...readFileSync(path, 'utf8').matchAll(/\btext-(text-[a-z]+)/g)]
          .filter((match) => !colors.includes(match[1]))
          .map((match) => `${relative(ROOT, path)} ${match[0]}`),
      );
    expect(unknown).toEqual([]);
  });

  it('no source puts muted text on the raised background', () => {
    const offenders = filesUnder(join(ROOT, 'src'))
      .filter((path) => !path.includes(`${join('src', 'tests')}`))
      .flatMap((path) => {
        const strings: string[] = readFileSync(path, 'utf8').match(/(['"`])(?:(?!\1)[\s\S])*?\1|@apply[^;]*;/g) ?? [];
        return strings.filter((text) => text.includes('text-text-muted') && text.includes('bg-bg-raised')).map(() => relative(ROOT, path));
      });
    expect(offenders).toEqual([]);
  });
});
