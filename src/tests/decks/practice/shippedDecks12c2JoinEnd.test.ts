// Issue #2982 (12c-2 of #2818, part of #2771): two cards of the shipped decks that join an attempt and end one.
// Jeremiah Hayes Diligent Major is real, on the table of `?fixture=bot-select-again`, which faces Hard of Heart at Moab
// IV (slot 0), a planet mission, with an away team; the MACO who faces it, the completed space mission and the other
// personnel are invented.
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const HAYES = 'Jeremiah Hayes Diligent Major';
const HAYES_TEXT =
  'While your MACO is facing a dilemma at a planet mission and you command a completed space mission, you may place this personnel on that planet mission and have him join that attempt. You may use this ability only if this personnel is at another mission.';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

// One press of the stepped Resolve, which opens the moments of the facing.
const press = (s: GameState) => run(s, botResolveStepOf(s)!.press);

const invented = (id: string, keywords = '', stopped = false): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'personnel',
    name: `invented officer ${id}`,
    originalName: `Invented Officer ${id}`,
    keywords,
    affiliation: 'Starfleet',
    species: 'Human',
    cost: '2',
    integrity: '5',
    cunning: '5',
    strength: '5',
  } as CardInstance['card'],
  face: 'up',
  ...(stopped ? { stopped: true } : {}),
});
const hayes = (stopped = false): CardInstance => ({ id: 'hayes', card: rowOf(HAYES), face: 'up', ...(stopped ? { stopped: true } : {}) });

interface HayesDeal {
  // Where Hayes is: aboard the ship at Bilana System (slot 2), in the away team at Moab IV (slot 0), or in the hand.
  at?: 'ship' | 'attempted' | 'hand';
  maco?: boolean;
  completedSpace?: boolean;
  stopped?: boolean;
}
function dealHayes({ at = 'ship', maco = true, completedSpace = true, stopped = false }: HayesDeal = {}): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-select-again', true);
  const facing = table.missions[0].awayTeam.find((c) => c.card?.type === 'personnel' && !c.stopped)!;
  const dealt: TableState = {
    ...table,
    hand: at === 'hand' ? [...table.hand, hayes(stopped)] : table.hand,
    missions: table.missions.map((m, i) => {
      if (i === 0)
        return {
          ...m,
          awayTeam: m.awayTeam.map((c) =>
            c.id === facing.id && maco ? { ...c, card: { ...c.card!, keywords: `${c.card!.keywords ?? ''} MACO.` } } : c,
          ),
          ...(at === 'attempted' ? { ships: m.ships } : {}),
        };
      if (i === 2)
        return {
          ...m,
          completed: completedSpace,
          ships: m.ships.map((sh, j) => (j === 0 && at === 'ship' ? { ...sh, crew: [...(sh.crew ?? []), hayes(stopped)] } : sh)),
        };
      return m;
    }),
  };
  return press(initialGameState(dealt));
}
const hayesOffersOf = (s: GameState) => pendingTriggersOf(s).filter((o) => o.name === HAYES);

describe('Jeremiah Hayes Diligent Major (#2982)', () => {
  it('quotes his text as a "While" trigger row of his own in play at the facing of a dilemma', () => {
    const [row] = triggerRowsOf(HAYES);
    expect(row.text).toBe(HAYES_TEXT);
    expect(rowOf(HAYES).gametext).toBe(HAYES_TEXT.toLowerCase());
    expect(row).toMatchObject({ source: 'table', event: { kind: 'facingDilemma' }, may: true });
    expect(row.steps).toEqual([{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'joinsAttempt' } }]);
    expect(cardDefinitionOf(HAYES)!.abilities[0].opens).toEqual({ while: 'personnelFacing', during: 'facingDilemma' });
  });

  it('is offered while a MACO faces a dilemma at a planet mission, with a completed space mission, from another mission', () => {
    const s = dealHayes();
    expect(s.table.attempt!.missionIndex).toBe(0);
    expect(hayesOffersOf(s)).toHaveLength(1);
    expect(hayesOffersOf(dealHayes({ maco: false }))).toEqual([]);
    expect(hayesOffersOf(dealHayes({ completedSpace: false }))).toEqual([]);
    expect(hayesOffersOf(dealHayes({ stopped: true }))).toEqual([]);
    expect(hayesOffersOf(dealHayes({ at: 'hand' }))).toEqual([]);
  });

  it('places him in the attempting away team, so he joins the attempt and faces the dilemma', () => {
    const s = dealHayes();
    const used = run(s, { type: 'useTrigger', target: hayesOffersOf(s)[0].target });
    expect(pendingTriggerOf(used)).toBeNull();
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toContain('hayes');
    expect(used.table.missions[2].ships[0].crew!.map((c) => c.id)).not.toContain('hayes');
    expect(attemptingCards(used.table, 0, undefined)!.map((c) => c.id)).toContain('hayes');
    expect(used.table.attempt!.revealSnapshot!.personnel.map((p) => p.id)).toContain('hayes');
    const resolve = botResolveOf(used.table);
    expect(resolve.resolvable).toBe(true);
    expect(logEntryText(used.log.at(-1)!)).toContain(`placed ${HAYES} from`);
    expect(logEntryText(used.log.at(-1)!)).toContain('in the mission attempt');
    // He is at the attempted mission now: no second offer.
    expect(hayesOffersOf(used)).toEqual([]);
    // One undo takes the place and the snapshot back.
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(s.table);
  });

  it('is not offered while he is already at the attempted mission', () => {
    const s = dealHayes();
    const moved = run(s, { type: 'useTrigger', target: hayesOffersOf(s)[0].target });
    const withHim: GameState = { ...s, table: { ...s.table, missions: moved.table.missions } };
    expect(hayesOffersOf(withHim)).toEqual([]);
  });
});
