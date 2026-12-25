// Issue #2106 (part 1 of #2104): the headquarters' play rules moved from `hqPlayability.ts` into the mission
// definitions. Over the card data and every shipped deck (`championship-decks/*.txt` and
// `public/beginner-decks/*.txt`), the `reportsto:` matches, the deck builder's headquarters options and
// `playable:currentDeck` give what they gave on `main` before the move (`hqEquality.json`: each list as its length
// and a digest, so the fixture stays small; `HQ_EQUALITY=full` writes the lists themselves to `/tmp/hqEquality.json`,
// to diff against the same file written on `main`). A deliberate
// difference is settled by the card's text and listed in the pull request; record the values again with
// `HQ_EQUALITY=record yarn test hqEquality.test`. An update of the card data changes them too: check the change,
// then record.
//
// The differences of #2106, recorded:
// - A headquarters mission no longer reports to a headquarters. Its `affiliation` field ("Bajoran Headquarters")
//   matched "[Baj] cards", but "Personnel, Ships, and Equipment are played at a headquarters mission" (Playing
//   Specific Kinds of Cards, p. 9), and a mission is none of them.
// - Cardassia Prime Bastion of Resistance admits no [Car] ship: "You may play [Car] Dissidents, [NA] Dissidents at
//   cost +1, and equipment at this mission." names none.
//
// The differences of #2107, where the four no-headquarters values became abilities of the cards that grant them:
// - "caretaker's array voyager" admits no ship but those whose own text plays them at {Caretaker's Array}, or at
//   the same mission as the granting {U.S.S. Voyager} (the two Delta Flyers): U.S.S. Voyager's "you may play [Voy]
//   personnel, [NA] personnel, and equipment aboard this ship" names no ship, and "Personnel, Ships, and Equipment
//   are played at a headquarters mission" (Playing Specific Kinds of Cards, p. 9). The [Voy] and [NA] ships whose
//   text names neither left it, Fortune among them.
// - "caretaker's array equinox" admits the ships whose own text reads "While you do not command a headquarters
//   mission, you may play this ship at {Caretaker's Array}": U.S.S. Equinox, U.S.S. Voyager, the Drake and Cochrane
//   shuttles and the Baxial Salvage Ship.
// - "ceti alpha v khan" admits Marla McGivers Superior Woman and Pavel A. Chekov Hapless Puppet: "While you command
//   {Khan Noonien Singh}, you may play this personnel at cost 1 at {Ceti Alpha V}."
//
// The differences of #2108, where `playable:currentDeck`'s second half became the play-place model on a table built
// from the deck (`playPlaces/deck.ts`). Only `decks.*.playable` changed, and each deck only gained cards:
// - A deck whose headquarters is a `*VP` or `(MAH)` print lists the cards of its headquarters' rule. Its `reportsto:`
//   value keeps the suffix and matches no card, so the list was empty; the model reads the mission's title. Anij
//   Guiding Light, Artim Inspirational Child and Sojef Pacifistic Luddite are not among them: "This personnel may
//   (and must) play to {Ba'ku Planet}."
// - A card's own text that names a mission of the deck: I.K.S. Negh'Var Infiltrated Flagship and Martok Founder False
//   Flag Officer ("You may play this ship at {Qo'noS}", "… at your {Qo'noS}"), U.S.S. Oberth ("You may play this ship
//   at your {Earth}"), and Jadzia Dax Tongo Player ("While you command a [Fer][DS9] personnel, you may play this
//   personnel at {Mouth of the Wormhole}").
// - A card's own text that names a ship of the deck: Worf Governor of H'atoria ("You may play this personnel at cost
//   +2 aboard your [TNG] ship").
// - The `place` abilities of the definitions: Saavik Seeking Possibilities ("You may play this personnel as if she had
//   one of the following icons: [TOS], [TNG], [DS9], or [Voy]") at a [TNG] or [DS9] headquarters, and Danara Pel
//   Loving Life ("aboard the same ship or on the same planet where you command The Doctor") in a deck with The Doctor.
// - A ship's host clause: Seven of Nine Ideal Candidate, a Think Tank personnel, with Think Tank Ship Ivory Tower ("You
//   may play Think Tank personnel aboard this ship").
// No shipped deck lost a card. A deck with a headquarters mission no longer lists the Drake, Cochrane and Baxial
// shuttles and the Delta Flyers ("While you do not command a headquarters mission"), and Spock Experienced Officer
// needs a [TOS] personnel of cost 4 or more in the deck; no shipped deck shows either.
//
// The differences of #3075, two decks that only gained cards:
// - Think Tank Ship Ivory Tower ("While you do not command {Unicomplex}, you may play this ship at a mission worth 50 or
//   more points.") in the one deck with such a mission and no Unicomplex that did not list her.
// - The Androids of other affiliations, B-4, Data From the City of Rateg and Data Tempted by Flesh, in the Android
//   Beginner Deck, which holds Noonien Soong Often-Wrong ("you may play Androids on that planet or ship").
import { createHash } from 'crypto';
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { deckFromTsv } from '../../app/decks/deckBuilderUtils';
import { filterCards } from '../../lib/filterCards';
import { getReportsToOptions, reportsToMatches } from '../../lib/reportsToOptions';
import recorded from '../fixtures/hqEquality.json';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
const { cards, columns } = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"')));
  const cards = rows.map((r) => {
    const row: Record<string, any> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.keywords = row.keywords.replace(/U\.S\.S./i, 'uss').replace(/I\.K\.S\./i, 'iks');
    row.missiontype = row.type === 'mission' ? row.mission : '';
    delete row.mission;
    return row;
  });
  return { cards, columns: head.map((h) => h.toLowerCase()) };
})();

/** The `reportsto` values: every headquarters' title and name, and the four no-headquarters values. */
const VALUES = [
  ...new Set([
    ...cards.filter((c) => c.missiontype === 'h').flatMap((c) => [c.name, c.title]),
    "caretaker's array equinox",
    "caretaker's array voyager",
    'ceti alpha v khan',
    'prevent historical disruption relativity',
  ]),
].sort();

const DECK_DIRS = ['championship-decks', join('public', 'beginner-decks')];
const DECKS: [string, Record<string, any>[]][] = DECK_DIRS.flatMap((dir) =>
  readdirSync(join(process.cwd(), dir))
    .filter((f) => f.endsWith('.txt'))
    .sort()
    .map((f): [string, Record<string, any>[]] => {
      const deck: Record<string, { row: Record<string, any> }> = deckFromTsv(readFileSync(join(process.cwd(), dir, f), 'utf-8'), cards);
      return [`${dir}/${f}`, Object.values(deck).map((d) => d.row)];
    }),
);

/** The names of `rows`, each once, sorted: as a list, or as its length and a digest. */
type Names = string[] | string;
const namesOf = (rows: Record<string, any>[], full: boolean): Names => {
  const names = [...new Set(rows.map((c) => c.originalName as string))].sort();
  return full ? names : `${names.length} ${createHash('sha1').update(JSON.stringify(names)).digest('hex')}`;
};

const reportsTo = (full = false): Record<string, Names> =>
  Object.fromEntries(
    VALUES.map((v) => [
      v,
      namesOf(
        cards.filter((c) => reportsToMatches(c, v)),
        full,
      ),
    ]),
  );

const decks = (full = false): Record<string, { options: { label: string; value: string }[]; playable: Names }> =>
  Object.fromEntries(
    DECKS.map(([file, rows]) => [
      file,
      { options: getReportsToOptions(rows), playable: namesOf(filterCards(cards, columns, 'playable:currentdeck', rows), full) },
    ]),
  );

if (process.env.HQ_EQUALITY === 'record')
  writeFileSync(
    join(process.cwd(), 'src/tests/fixtures/hqEquality.json'),
    `${JSON.stringify({ reportsTo: reportsTo(), decks: decks() }, null, 1)}\n`,
  );
if (process.env.HQ_EQUALITY === 'full')
  writeFileSync('/tmp/hqEquality.json', `${JSON.stringify({ reportsTo: reportsTo(true), decks: decks(true) }, null, 1)}\n`);

describe('the headquarters rules give what they gave before #2106', () => {
  it('reads every shipped deck', () => {
    expect(DECKS.length).toBeGreaterThan(60);
    expect(VALUES.length).toBeGreaterThan(25);
  });

  it('reportsto: matches the same cards for every headquarters and no-headquarters value', () => {
    expect(reportsTo()).toEqual(recorded.reportsTo);
  });

  it('each deck has the same headquarters options and playable:currentDeck cards', () => {
    expect(decks()).toEqual(recorded.decks);
  });
});
