import { readFileSync } from 'fs';
import { join } from 'path';
import { deckPlaceTableOf, playableOnDeck } from '../../lib/playPlaces/deck';

// `playable:currentDeck`'s second half (#2108): whether the play-place model gives a card a place on a table built
// from the deck. The played cards are real card rows, so the model reads their printed text.

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
const cards = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    return row;
  });
})();
const row = (name: string) => {
  const found = cards.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};

const makeShip = (icons: string, affiliation: string = '', name: string = 'a ship'): Record<string, string> => ({
  name,
  type: 'ship',
  icons,
  affiliation,
});
const tosPersonnel = { name: 'a tos personnel', type: 'personnel', icons: '[tos]', affiliation: 'federation', cost: '4' };

const playable = (name: string, deck: Record<string, string>[]) => playableOnDeck(row(name), deckPlaceTableOf(deck));

describe('playableOnDeck', () => {
  it('matches a [Rom]-gated personnel when a Romulan ship is in the deck', () => {
    expect(playable("Telek R'Mor Astrophysical Researcher", [makeShip('', 'romulan')])).toBe(true);
  });

  it('does not match a [Rom]-gated personnel without a qualifying ship in the deck', () => {
    expect(playable("Telek R'Mor Astrophysical Researcher", [makeShip('[tos]', 'federation')])).toBe(false);
    expect(playable("Telek R'Mor Astrophysical Researcher", [])).toBe(false);
  });

  it('matches James T. Kirk Self-Proclaimed Enemy Spy when a [TOS] or a Romulan ship is in the deck', () => {
    expect(playable('James T. Kirk Self-Proclaimed Enemy Spy', [makeShip('[tos]')])).toBe(true);
    expect(playable('James T. Kirk Self-Proclaimed Enemy Spy', [makeShip('', 'romulan')])).toBe(true);
  });

  it('does not match James T. Kirk Self-Proclaimed Enemy Spy without a qualifying ship in the deck', () => {
    expect(playable('James T. Kirk Self-Proclaimed Enemy Spy', [makeShip('', 'federation')])).toBe(false);
    expect(playable('James T. Kirk Self-Proclaimed Enemy Spy', [])).toBe(false);
  });

  it('matches Spock Experienced Officer only when a [TOS] ship and a [TOS] personnel of cost 4 or more are in the deck', () => {
    expect(playable('Spock Experienced Officer', [makeShip('[tos]'), tosPersonnel])).toBe(true);
    expect(playable('Spock Experienced Officer', [makeShip('[tos]')])).toBe(false);
    expect(playable('Spock Experienced Officer', [makeShip('[tos]'), { ...tosPersonnel, cost: '3' }])).toBe(false);
  });

  it('matches a [TOS]-gated personnel and its *VP version when a [TOS] ship is in the deck', () => {
    expect(playable('Benjamin Sisko Command Staffer', [makeShip('[tos]')])).toBe(true);
    expect(playable('Benjamin Sisko Command Staffer *VP', [makeShip('[tos]')])).toBe(true);
  });

  it('matches a [Car]-gated personnel when a Cardassian ship is in the deck', () => {
    expect(playable('Kira Nerys Ambitious Ally', [makeShip('', 'cardassian')])).toBe(true);
  });

  it('matches a [DS9]-gated personnel when a [DS9] ship is in the deck', () => {
    expect(playable('Worf Mentoring "Klingons"', [makeShip('[ds9]')])).toBe(true);
  });

  it('matches a [Dom]-gated personnel when a Dominion ship is in the deck', () => {
    expect(playable('Matthew Dougherty "Partner" in Crime', [makeShip('', 'dominion')])).toBe(true);
  });

  it('matches an [E]-gated personnel when an [E] ship is in the deck', () => {
    expect(playable('Quark Frontline Observer', [makeShip('[e]')])).toBe(true);
  });

  it('matches an [SF]-gated personnel when a Starfleet ship is in the deck', () => {
    expect(playable('Sim Sacrificial Lamb', [makeShip('', 'starfleet')])).toBe(true);
    expect(playable('Daniels Timeless Guardian', [makeShip('', 'starfleet')])).toBe(true);
  });

  it('matches a non-[Bor][Voy]-gated personnel when a non-Borg [Voy] ship is in the deck', () => {
    expect(playable("Telek R'Mor Anachronistic Visitor", [makeShip('[voy]', 'federation')])).toBe(true);
  });

  it('does not match a non-[Bor][Voy]-gated personnel when the only [Voy] ship is Borg-affiliated', () => {
    expect(playable("Telek R'Mor Anachronistic Visitor", [makeShip('[voy]', 'borg')])).toBe(false);
  });

  it('does not match a non-[Bor][Voy]-gated personnel when the deck has no [Voy] ship', () => {
    expect(playable("Telek R'Mor Anachronistic Visitor", [makeShip('[rom]', 'romulan')])).toBe(false);
    expect(playable("Telek R'Mor Anachronistic Visitor", [])).toBe(false);
  });

  it('does not match a card whose text gives it no place on the deck', () => {
    expect(playable('Tristan Adams Deranged Psychiatrist', [makeShip('[tos]')])).toBe(false);
  });

  it('matches a named-ship-gated ("aboard") personnel when that ship is in the deck', () => {
    expect(playable('Clark Terrell Reliant Captain', [row('U.S.S. Reliant Searching for Lifeless Planets')])).toBe(true);
  });

  it('does not match a named-ship-gated personnel without that ship in the deck', () => {
    expect(playable('Clark Terrell Reliant Captain', [makeShip('')])).toBe(false);
    expect(playable('Clark Terrell Reliant Captain', [])).toBe(false);
  });

  it('matches a named-ship-gated ("to the same mission as") ship when that ship is in the deck', () => {
    expect(playable('Shuttlepod One Reliable Transport', [row('Enterprise Damaged Starship')])).toBe(true);
  });

  it('does not match {Enterprise}-gated cards against a lookalike-but-distinct ship name', () => {
    expect(playable('Shuttlepod One Reliable Transport', [row('U.S.S. Enterprise-D Explorer')])).toBe(false);
  });

  it('matches U.S.S. Voyager-gated cards regardless of "aboard" or "same mission as" phrasing', () => {
    const voyager = row('U.S.S. Voyager Home Away From Home');
    expect(playable('William T. Riker Surprised Witness', [voyager])).toBe(true);
    expect(playable('Delta Flyer Innovative Vessel', [voyager])).toBe(true);
  });

  it('matches the *A and (FOW) prints of Delta Flyer Innovative Vessel, and the Baxial Salvage Ship', () => {
    const voyager = row('U.S.S. Voyager Home Away From Home');
    expect(playable('Delta Flyer Innovative Vessel *A', [voyager])).toBe(true);
    expect(playable('Delta Flyer Innovative Vessel (FOW)', [voyager])).toBe(true);
    expect(playable('Baxial Salvage Ship', [voyager])).toBe(true);
  });

  it('reads "while you do not command a headquarters mission" from the deck', () => {
    const voyager = row('U.S.S. Voyager Home Away From Home');
    expect(playable('Baxial Salvage Ship', [voyager, row('Cardassia Prime Subjugated Planet')])).toBe(false);
  });

  it('answers a condition only a game reads optimistically', () => {
    // "While this ship is at a [DQ] mission, you may play [Voy] personnel … aboard this ship."
    const voyager = row('U.S.S. Voyager Home Away From Home');
    const voyPersonnel = cards.find((c) => c.type === 'personnel' && c.icons.includes('[voy]') && !c.gametext.includes('you may play'))!;
    expect(playableOnDeck(voyPersonnel, deckPlaceTableOf([voyager, row('Moab IV Avert Danger')]))).toBe(true);
    // "While this mission is complete, you may play [Car] ships here." (Vanden Prime)
    const vanden = row('Vanden Prime Coordinate Resistance Operations');
    const carShip = cards.find((c) => c.type === 'ship' && c.affiliation === 'cardassian' && !c.gametext.includes('you may play'))!;
    expect(playableOnDeck(carShip, deckPlaceTableOf([vanden]))).toBe(true);
    expect(playableOnDeck(carShip, deckPlaceTableOf([]))).toBe(false);
  });
});
