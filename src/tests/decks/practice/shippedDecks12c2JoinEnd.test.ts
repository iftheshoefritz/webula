// Issue #2982 (12c-2 of #2818, part of #2771): two cards of the shipped decks that join an attempt and end one.
// Jeremiah Hayes Diligent Major is real, on the table of `?fixture=bot-select-again`, which faces Hard of Heart at Moab
// IV (slot 0), a planet mission, with an away team; the MACO who faces it, the completed space mission and the other
// personnel are invented.
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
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

// Kes Getting Back in the attempting away team at Moab IV, with one more dilemma beneath the faced one in the stack.
const KES = 'Kes Getting Back';
const KES_TEXT =
  "While this personnel is facing a dilemma, you may discard a card from hand and stop her and each personnel present to end your mission attempt. That dilemma and all remaining dilemmas in the dilemma stack are returned to their owner's dilemma pile.";
const LATER = 'later-dilemma';
function dealKes({ stopped = false, hand = 2, facing = true }: { stopped?: boolean; hand?: number; facing?: boolean } = {}): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-select-again', true);
  const kes: CardInstance = { id: 'kes', card: rowOf(KES), face: 'up', ...(stopped ? { stopped: true } : {}) };
  const attempt = table.attempt!;
  const snapshot = attempt.revealSnapshot!;
  return initialGameState({
    ...table,
    hand: Array.from({ length: hand }, (_, i) => invented(`hand-${i}`)),
    dilemmaStack: [...table.dilemmaStack.slice(0, 1), { ...table.dilemmaStack[0], id: LATER, face: 'down' }],
    missions: table.missions.map((m, i) =>
      i === (facing ? 0 : 1) ? { ...m, awayTeam: [...m.awayTeam, kes, invented('stopped-one', '', true)] } : m,
    ),
    attempt: {
      ...attempt,
      revealSnapshot: { ...snapshot, personnel: [...snapshot.personnel, ...(facing ? [{ id: 'kes', stopped }] : [])] },
    },
  });
}
const kesOffersOf = (s: GameState) => pendingTriggersOf(s).filter((o) => o.name === KES);
const useKes = (s: GameState, id = 'hand-0') => run(s, { type: 'useTrigger', target: kesOffersOf(s)[0].target, ids: [id] });

describe('Kes Getting Back (#2982)', () => {
  it('quotes her text as a "While" trigger row of her own in play at the facing of a dilemma', () => {
    const [row] = triggerRowsOf(KES);
    expect(row.text).toBe(KES_TEXT);
    expect(row).toMatchObject({ source: 'table', event: { kind: 'facingDilemma' }, may: true });
  });

  it('is offered at the facing, before the dilemma acts, to an unstopped Kes who faces it, with a card to discard', () => {
    const dealt = dealKes();
    const s = press(dealt);
    expect(kesOffersOf(s)).toHaveLength(1);
    // The press opened the moment: no action of the dilemma has been applied.
    expect(s.table.missions[0].awayTeam.filter((c) => c.stopped).map((c) => c.id)).toEqual(['stopped-one']);
    expect(kesOffersOf(press(dealKes({ stopped: true })))).toEqual([]);
    expect(kesOffersOf(press(dealKes({ hand: 0 })))).toEqual([]);
    expect(kesOffersOf(press(dealKes({ facing: false })))).toEqual([]);
  });

  it('discards a card, stops her and each personnel present, and ends the attempt with the whole stack back in the pile', () => {
    const s = press(dealKes());
    const faced = s.table.dilemmaStack[0].id;
    const under = s.table.missions[0].underMission.map((c) => c.id);
    const pile = s.table.dilemmaPile.map((c) => c.id);
    const used = useKes(s);
    expect(pendingTriggerOf(used)).toBeNull();
    expect(used.table.discard.map((c) => c.id)).toContain('hand-0');
    expect(used.table.hand.map((c) => c.id)).toEqual(['hand-1']);
    const team = used.table.missions[0].awayTeam.filter((c) => c.card?.type === 'personnel');
    expect(team.length).toBeGreaterThan(2);
    expect(team.every((c) => c.stopped)).toBe(true);
    expect(used.table.attempt).toBeUndefined();
    expect(used.table.dilemmaStack).toEqual([]);
    // None is overcome: the mission's pile is as it was, and both are at the bottom of the dilemma pile.
    expect(used.table.missions[0].underMission.map((c) => c.id)).toEqual(under);
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual([...pile, faced, LATER]);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/ended the mission attempt at .*, returning .* to the dilemma pile/);
    // The attempt did not fail, so no entry of an ended or failed attempt is logged.
    expect(used.log.some((e) => e.kind === 'attemptEnded')).toBe(false);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('stops nobody at another mission', () => {
    const s = press(dealKes());
    const elsewhere = (g: GameState) => g.table.missions.slice(1).map((m) => [m.awayTeam, m.ships]);
    const used = useKes(s);
    expect(used.table.attempt).toBeUndefined();
    expect(elsewhere(used)).toEqual(elsewhere(s));
  });

  it('a save with the use in its log restores', () => {
    const used = useKes(press(dealKes()));
    expect(isRecordEntry(JSON.parse(JSON.stringify(used.log.at(-1))))).toBe(true);
  });
});
