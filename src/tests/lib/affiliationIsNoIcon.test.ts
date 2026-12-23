import fs from 'fs';
import path from 'path';
import { cardData } from '../fixtures/botFixtureTables';
import { AFFILIATION_ABBREVIATIONS } from '../../lib/missionRequirements';
import { cardDefinitionOf } from '../../lib/cards';
import { downloadTakes, type DownloadTest } from '../../lib/effectSteps';

// Issue #2739: a card text writes an affiliation as a bracket token, "[Bor]", and the card data holds it in
// `Affiliation`, never among the `Icons` of a personnel or a ship. A test of the token as an icon matches no real card,
// and a test with an invented row that has the token in `icons` hides it.

const CARDS_DIR = path.join(__dirname, '../../lib/cards');
const rows = cardData;
const inPlay = rows.filter((r) => ['personnel', 'ship'].includes(String(r.type)));
const TOKENS = Object.values(AFFILIATION_ABBREVIATIONS).map((t) => t.toLowerCase());

// The places a definition tests the icons of a personnel or a ship. An `icon` of a mission's requirements, or of
// `hereAll`, reads the affiliation too, so those are not listed.
const token = `'(${TOKENS.map((t) => t.replace(/[[\]]/g, '\\$&')).join('|')})'`;
const ICON_TESTS = [
  new RegExp(`\\b(?:all|not)?icons: \\[[^\\]']*(?:'[^']*',\\s*)*${token}`, 'gi'),
  new RegExp(`\\b(?:personnel|commandedPersonnel)\\([^()]*\\bicon: ${token}`, 'gi'),
  new RegExp(`\\bship\\??\\.icons\\.includes\\(${token}`, 'gi'),
];
const iconTestsIn = (source: string): string[] => ICON_TESTS.flatMap((r) => source.match(r) ?? []);

describe('an affiliation is no icon of a personnel or a ship (#2739)', () => {
  it('is among the icons of no personnel or ship of the card data', () => {
    expect(TOKENS).toContain('[bor]');
    expect(inPlay.length).toBeGreaterThan(1000);
    expect(
      inPlay
        .filter((r) =>
          TOKENS.some((t) =>
            String(r.icons ?? '')
              .toLowerCase()
              .includes(t),
          ),
        )
        .map((r) => r.name),
    ).toEqual([]);
  });

  it('finds the forms the six definitions had', () => {
    expect(iconTestsIn("commandedPersonnel({ icon: '[kli]', skill: 'officer' })")).toHaveLength(1);
    expect(iconTestsIn("{ types: ['personnel'], icons: ['[bor]'] }")).toHaveLength(1);
    expect(iconTestsIn("!!ship?.icons.includes('[sf]')")).toHaveLength(1);
    expect(iconTestsIn("commandedPersonnel({ icon: '[au]' }), icons: ['[tos]']")).toEqual([]);
  });

  it('is tested as an icon by no card definition', () => {
    const found = fs
      .readdirSync(CARDS_DIR)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => iconTestsIn(fs.readFileSync(path.join(CARDS_DIR, f), 'utf8')).map((m) => `${f}: ${m}`));
    expect(found).toEqual([]);
  });

  // The tests a definition's steps and costs carry, wherever they sit in the model.
  const testsOf = (title: string): DownloadTest[] => {
    const out: DownloadTest[] = [];
    const walk = (o: unknown) => {
      if (!o || typeof o !== 'object') return;
      const test = (o as { test?: unknown }).test;
      if (Array.isArray(test)) out.push(...(test as DownloadTest[]));
      Object.values(o).forEach(walk);
    };
    walk(cardDefinitionOf(title));
    return out;
  };

  it.each(['Quintessence', 'Respect in Diversity', 'Immoral Choice'])('%s takes cards of the card data', (title) => {
    const tests = testsOf(title).filter((t) => t.affiliations);
    expect(tests.length).toBeGreaterThan(0);
    for (const t of tests) expect(rows.filter((r) => downloadTakes({ test: [t] }, r)).length).toBeGreaterThan(5);
  });
});
