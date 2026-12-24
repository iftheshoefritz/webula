// Issue #2975 (10c-2 of #2758, part 2 of #2844): a random selection, a cost, the start of the turn.
//
// - Rom Younger Brother (7U090): "When a [Fer] personnel present is randomly selected by a dilemma, you may make that
//   personnel attributes +1 until the end of the dilemma."
//
// A Pattern of Lies, revealed at Bilana System: "Randomly select three personnel. …" The test sets the kept roll by hand.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import {
  attemptingCards,
  pruneDilemmaTimed,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ROM = 'Rom Younger Brother';
const WINN = 'Winn Adami Religious Opportunist';
const DOHLEM = 'Dohlem';
const PATTERN = { title: 'A Pattern of Lies', collectorsInfo: '10C001' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented [Fer] personnel.
const FERENGI = { ...rowNamed(DOHLEM), originalName: 'Invented Ferengi', name: 'Invented Ferengi', affiliation: 'Ferengi' };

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
// The crew of `crew` alone (the fixture's other crew to the first mission's away team), and the kept roll `picks` (by
// title) in place of the flip's.
const deal = (crew: { originalName: string }[], picks: string[]): GameState => {
  const s = dealRevealFixtureWithDeck(PATTERN, true, { crew });
  const names = new Set(crew.map((c) => c.originalName));
  let table = crewOf(s.table)
    .filter((c) => !names.has(c.card?.originalName ?? ''))
    .reduce((t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }), s.table);
  const ids = picks.map((n) => idOf(crewOf(table), n));
  const attempt = table.attempt!;
  table = { ...table, attempt: { ...attempt, revealSnapshot: { ...attempt.revealSnapshot!, picks: [ids] } } };
  return withFlip(table);
};
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);

describe('Rom Younger Brother (#2975)', () => {
  it('is a "may" row of the table at the reveal', () => {
    expect(cardDefinitionOf(ROM)!.abilities[0]).toMatchObject({
      clause:
        'When a [Fer] personnel present is randomly selected by a dilemma, you may make that personnel attributes +1 until the end of the dilemma.',
      is: 'action',
      opens: { when: 'dilemma.revealed' },
    });
    expect(triggerRowsOf(ROM)[0]).toMatchObject({ source: 'table', may: true, event: { kind: 'dilemmaRevealed' } });
  });

  it('is offered when the roll takes a [Fer] personnel present, himself too, not a non-[Fer] one only or nobody', () => {
    const crew = [rowNamed(ROM), FERENGI, rowNamed(WINN)];
    expect(offerOf(deal(crew, ['Invented Ferengi', WINN]), ROM)).toBeDefined();
    expect(offerOf(deal(crew, [ROM]), ROM)).toBeDefined();
    expect(offerOf(deal(crew, [WINN]), ROM)).toBeUndefined();
    expect(offerOf(deal(crew, []), ROM)).toBeUndefined();
  });

  it('is not offered for a [Fer] personnel who is not present with him', () => {
    // Rom in the away team at the first mission, the invented Ferengi aboard the attempting ship.
    const s = deal([FERENGI, rowNamed(WINN)], ['Invented Ferengi']);
    expect(offerOf(s, ROM)).toBeUndefined();
  });

  it('makes that personnel attributes +1 until the end of the faced dilemma', () => {
    const s = deal([rowNamed(ROM), FERENGI, rowNamed(WINN)], ['Invented Ferengi', WINN]);
    const ferengi = idOf(crewOf(s), 'Invented Ferengi');
    const dilemma = s.table.dilemmaStack[0].id;
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, ROM)!.target });
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ targetId: ferengi, changes: { integrity: 1, cunning: 1, strength: 1 }, untilDilemma: dilemma }),
    ]);
    expect(used.table.turnTimed ?? []).toEqual([]);
    // The dilemma leaves the stack: it is no longer faced, and the change ends with it.
    const ended = pruneDilemmaTimed({ ...used.table, dilemmaStack: used.table.dilemmaStack.slice(1) });
    expect(ended.attempt?.timed ?? []).toEqual([]);
  });
});
