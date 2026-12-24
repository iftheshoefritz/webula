// Issue #2916 (6b-1 of #2807): personnel whose text answers their own random selection by a dilemma.
//
// - Beverly Crusher Principled Physician: "When this personnel is randomly selected, you may take a [NA] Honor personnel
//   from your discard pile into hand."
// - Chalan Aroya Accessible Restaurateur: "When this personnel is randomly selected by a dilemma, you may take a card
//   from your discard pile into hand."
// - Leeta Devoted Wife: "When this personnel is randomly selected by a dilemma, if you command {Ferenginar}, download a
//   card and place it beneath your Ferenginar."
// - Jadzia Dax Soldier of Fortune: "When this personnel is randomly selected by a dilemma, draw cards up to the cost of a
//   personnel present, then place the same number of cards from hand on the bottom of your deck in any order."
//
// "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Rulebook v4, Glossary ›
// selections, p. 19). A Pattern of Lies, revealed at Bilana System: "Randomly select three personnel. …" The test sets
// the kept roll by hand.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { attemptingCards, tableReducer, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BEVERLY = 'Beverly Crusher Principled Physician';
const CHALAN = 'Chalan Aroya Accessible Restaurateur';
const LEETA = 'Leeta Devoted Wife';
const JADZIA = 'Jadzia Dax Soldier of Fortune';
const WINN = 'Winn Adami Religious Opportunist';
const DOHLEM = 'Dohlem';
const PATTERN = { title: 'A Pattern of Lies', collectorsInfo: '10C001' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// Invented cards of the discard pile: a [NA] personnel with Honor, one with no Honor, and an event.
const HONOR = { ...rowNamed(DOHLEM), originalName: 'Invented Honor', name: 'Invented Honor', affiliation: 'Non-Aligned', skills: 'Honor' };
const NO_HONOR = { ...HONOR, originalName: 'Invented Plain', name: 'Invented Plain', skills: 'Medical' };
const EVENT = { ...rowNamed(DOHLEM), originalName: 'Invented Event', name: 'Invented Event', type: 'event' };

const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState | TableState) => {
  const table = 'table' in s ? s.table : s;
  return attemptingCards(table, table.attempt!.missionIndex, table.attempt!.shipId)!;
};
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
// The crew of `crew` alone (the fixture crew to the first mission's away team), the discard pile `discard`, the first
// mission Ferenginar when `ferenginar`, and the kept roll `picks` (by title) in place of the flip's.
const deal = (crew: string[], picks: string[], opts: { discard?: object[]; ferenginar?: true } = {}): GameState => {
  const rows = crew.map(rowNamed);
  const s = dealRevealFixtureWithDeck(PATTERN, true, { crew: rows });
  const names = new Set(crew);
  let table = crewOf(s.table)
    .filter((c) => !names.has(c.card?.originalName ?? ''))
    .reduce((t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }), s.table);
  const ids = picks.map((n) => idOf(crewOf(table), n));
  const attempt = table.attempt!;
  table = {
    ...table,
    attempt: { ...attempt, revealSnapshot: { ...attempt.revealSnapshot!, picks: [ids] } },
    discard: (opts.discard ?? []).map((card, i) => ({ id: `discard-${i}`, card, face: 'up' as const }) as CardInstance),
    missions: opts.ferenginar
      ? table.missions.map((m, i) =>
          i === 0 ? { ...m, mission: { id: 'ferenginar', card: rowNamed('Ferenginar Financial Hub'), face: 'up' } } : m,
        )
      : table.missions,
  };
  return withFlip(table);
};
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);

describe('the definitions (#2916)', () => {
  it.each([
    [BEVERLY, 'When this personnel is randomly selected, you may take a [NA] Honor personnel from your discard pile into hand.', true],
    [CHALAN, 'When this personnel is randomly selected by a dilemma, you may take a card from your discard pile into hand.', true],
    [
      JADZIA,
      'When this personnel is randomly selected by a dilemma, draw cards up to the cost of a personnel present, then place the same number of cards from hand on the bottom of your deck in any order.',
      false,
    ],
    [
      LEETA,
      'When this personnel is randomly selected by a dilemma, if you command {Ferenginar}, download a card and place it beneath your Ferenginar.',
      false,
    ],
  ])('%s is a row of the table at the reveal', (title, text, may) => {
    expect(cardDefinitionOf(title)!.abilities[0]).toMatchObject({ clause: text, is: 'action', opens: { when: 'dilemma.revealed' } });
    expect(triggerRowsOf(title)[0]).toMatchObject({ source: 'table', may, event: { kind: 'dilemmaRevealed' } });
  });
});

describe('Chalan Aroya (#2916)', () => {
  it('is offered when the roll takes her, not when it takes others only or nobody', () => {
    expect(offerOf(deal([CHALAN, WINN, DOHLEM], [CHALAN, WINN]), CHALAN)?.event).toMatchObject({ kind: 'dilemmaRevealed' });
    expect(offerOf(deal([CHALAN, WINN, DOHLEM], [WINN, DOHLEM]), CHALAN)).toBeUndefined();
    expect(offerOf(deal([CHALAN, WINN, DOHLEM], []), CHALAN)).toBeUndefined();
  });

  it('takes a card of the discard pile into hand', () => {
    const s = deal([CHALAN, WINN, DOHLEM], [CHALAN], { discard: [EVENT] });
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, CHALAN)!.target });
    const took = dispatch(used, { type: 'effectStep', ids: ['discard-0'] });
    expect(took.table.hand.map((c) => c.id)).toContain('discard-0');
    expect(took.table.discard).toEqual([]);
  });
});

describe('Beverly Crusher (#2916)', () => {
  it('takes a [NA] Honor personnel of the discard pile, and no other card', () => {
    const s = deal([BEVERLY, WINN, DOHLEM], [BEVERLY], { discard: [NO_HONOR, EVENT, HONOR] });
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, BEVERLY)!.target });
    expect(dispatch(used, { type: 'effectStep', ids: ['discard-0'] }).table.hand.map((c) => c.id)).not.toContain('discard-0');
    const took = dispatch(used, { type: 'effectStep', ids: ['discard-2'] });
    expect(took.table.hand.map((c) => c.id)).toContain('discard-2');
  });
});

describe('Leeta (#2916)', () => {
  it('is offered only while the player commands Ferenginar', () => {
    expect(offerOf(deal([LEETA, WINN, DOHLEM], [LEETA]), LEETA)).toBeUndefined();
    expect(offerOf(deal([LEETA, WINN, DOHLEM], [LEETA], { ferenginar: true }), LEETA)).toBeDefined();
  });

  it('downloads a card beneath Ferenginar, not into the hand', () => {
    const s = deal([LEETA, WINN, DOHLEM], [LEETA], { ferenginar: true });
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, LEETA)!.target });
    const card = used.table.drawDeck[3].id;
    const hand = used.table.hand.map((c) => c.id);
    const took = dispatch(used, { type: 'effectStep', ids: [card] });
    expect(took.table.missions[0].underMission.map((c) => c.id)).toEqual([card]);
    expect(took.table.hand.map((c) => c.id)).toEqual(hand);
  });
});

describe('Jadzia Dax (#2916)', () => {
  // Winn Adami (cost 3) and Dohlem (cost 1) are aboard with her; the fixture's other crew is in the away team at the
  // first mission, not present.
  const s = deal([JADZIA, WINN, DOHLEM], [JADZIA, DOHLEM]);
  const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, JADZIA)!.target });
  const [winn, dohlem] = [WINN, DOHLEM].map((n) => idOf(crewOf(s), n));
  const away = s.table.missions[0].awayTeam.find((c) => c.card?.type === 'personnel')!.id;

  it('draws up to the cost of a personnel present, and no more', () => {
    expect(dispatch(used, { type: 'effectStep', personnelId: away, count: 1 })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', personnelId: winn })).toBe(used);
    const top = used.table.drawDeck.slice(0, 3).map((c) => c.id);
    expect(dispatch(used, { type: 'effectStep', personnelId: winn, count: 3 }).table.hand.map((c) => c.id)).toEqual(
      expect.arrayContaining(top),
    );
    const two = dispatch(used, { type: 'effectStep', personnelId: winn, count: 2 });
    expect(two.table.hand.length).toBe(used.table.hand.length + 2);
    expect(dispatch(used, { type: 'effectStep', personnelId: dohlem, count: 3 }).table.hand.length).toBe(used.table.hand.length + 1);
  });

  it('then places as many cards of the hand on the bottom of the deck as it drew, in the order picked', () => {
    const drawn = dispatch(used, { type: 'effectStep', personnelId: winn, count: 2 });
    const hand = drawn.table.hand.map((c) => c.id);
    expect(dispatch(drawn, { type: 'effectStep', ids: hand.slice(0, 1) })).toBe(drawn);
    expect(dispatch(drawn, { type: 'effectStep', ids: hand.slice(0, 3) })).toBe(drawn);
    const placed = dispatch(drawn, { type: 'effectStep', ids: [hand[1], hand[0]] });
    expect(placed.table.drawDeck.slice(-2).map((c) => c.id)).toEqual([hand[1], hand[0]]);
    expect(placed.table.hand.length).toBe(hand.length - 2);
  });

  it('draws none and places none for a count of 0', () => {
    const none = dispatch(used, { type: 'effectStep', personnelId: winn, count: 0 });
    expect(none.table.hand.length).toBe(used.table.hand.length);
    const placed = dispatch(none, { type: 'effectStep', ids: [] });
    expect(placed.table.hand.length).toBe(used.table.hand.length);
  });
});
