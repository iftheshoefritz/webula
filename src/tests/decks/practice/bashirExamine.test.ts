// Issue #2194: Julian Bashir Displaced Doctor examines the face-down top card of the dilemma stack at step 3.b, and bans
// the 3.b abilities of the cards the player owns for that dilemma.
//
// "While this personnel is attempting a mission, if he is present with three of your personnel who each have a cost of
// 2, you may examine the top card of the dilemma stack. If you do, cards you own cannot use their abilities when that
// dilemma is about to be revealed. You may do this only once each turn." The bot attempt at Bilana System of
// `?fixture=bot-resolve-becalmed`, with its top card face down again, as `aboutToReveal.test.ts` builds it, and a crew
// of Bashir, James T. Kirk Original Thinker (a 3.b row, cost 5) and the fixture's cost-2 Simmons, each real card data.
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { aboutToRevealEventOf } from '../../../app/decks/practice/game/events/dilemmaRevealed';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { tableReducer, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToRevealTriggersOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';
import { attemptAbilitiesOfTitle, bansAboutToReveal } from '../../../lib/attemptAbilities';
import { downloadTakes } from '../../../lib/effectSteps';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BASHIR = 'Julian Bashir Displaced Doctor';
const KIRK = 'James T. Kirk Original Thinker';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

// The attempting crew: Bashir, Kirk and `simmons` of the fixture's Simmons (cost 2), nobody else.
function beforeReveal(simmons: number, edit: (t: TableState) => TableState = (t) => t): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: [rowOf(BASHIR), rowOf(KIRK)] });
  const attempt = table.attempt!;
  const missions = table.missions.map((m, i) =>
    i !== attempt.missionIndex
      ? m
      : {
          ...m,
          ships: m.ships.map((sh) => {
            if (sh.id !== attempt.shipId) return sh;
            const crew = sh.crew ?? [];
            const kept = crew.filter((c) => c.card?.originalName === BASHIR || c.card?.originalName === KIRK);
            return { ...sh, crew: [...kept, ...crew.filter((c) => c.card?.originalName === 'Simmons').slice(0, simmons)] };
          }),
        },
  );
  return initialGameState(
    edit({
      ...table,
      missions,
      dilemmaStack: table.dilemmaStack.map((c) => ({ ...c, face: 'down' as const })),
      attempt: { ...attempt, botRevealed: [], revealSnapshot: undefined },
    }),
  );
}

const bashirOffers = (s: GameState) => attemptAbilitiesOf(s).filter((o) => o.name === BASHIR);
const kirkOffers = (s: GameState) => aboutToRevealTriggersOf(s).filter((o) => o.source?.card?.originalName === KIRK);
const useBashir = (s: GameState) => {
  const [o] = bashirOffers(s);
  return run(s, { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
};

describe('Julian Bashir Displaced Doctor (#2194)', () => {
  it('is offered at the face-down top card with three cost-2 personnel present, not with two, nor once it is face up', () => {
    const s = beforeReveal(3);
    expect(aboutToRevealEventOf(s.table)).not.toBeNull();
    expect(bashirOffers(s)).toHaveLength(1);
    expect(bashirOffers(beforeReveal(2))).toEqual([]);
    const revealed = run(s, { type: 'flip', id: s.table.dilemmaStack[0].id });
    expect(bashirOffers(revealed)).toEqual([]);
  });

  it('examines the top card by id alone, leaves the stack as it was, and bans the 3.b offers for that dilemma', () => {
    const s = beforeReveal(3);
    expect(kirkOffers(s)).toHaveLength(1);
    const top = s.table.dilemmaStack[0];
    const used = useBashir(s);
    expect(used).not.toBe(s);
    const entry = used.log[used.log.length - 1];
    expect(entry).toMatchObject({ kind: 'attemptAbilityUsed', dilemmaId: top.id, examinedTop: true });
    expect(entry.kind === 'attemptAbilityUsed' && entry.dilemma).toBeFalsy();
    expect(logEntryText(entry)).toBe(`${BASHIR}: examined the top card of the dilemma stack`);
    expect(logEntryText(entry)).not.toContain('Becalmed');
    expect(used.table.dilemmaStack).toEqual(s.table.dilemmaStack);
    expect(used.table.attempt!.timed ?? []).toEqual(s.table.attempt!.timed ?? []);
    expect(kirkOffers(used)).toEqual([]);
    expect(pendingTriggersOf(used).some((o) => o.event.kind === 'aboutToRevealDilemma')).toBe(false);
    // Once each turn.
    expect(bashirOffers(used)).toEqual([]);
    // One undo takes back the use and the ban.
    const undone = run(used, { type: 'undo' });
    expect(kirkOffers(undone)).toHaveLength(1);
    expect(bashirOffers(undone)).toHaveLength(1);
  });

  it('bans only that dilemma: the next face-down top card has Kirk again, and no second examine this turn', () => {
    const s = beforeReveal(3);
    const top = s.table.dilemmaStack[0];
    let g = run(useBashir(s), { type: 'flip', id: top.id });
    for (let i = 0; i < 6 && g.table.dilemmaStack[0]?.id === top.id; i++) {
      const step = botResolveStepOf(g);
      if (!step) break;
      g = run(g, step.press);
    }
    // Becalmed stops personnel it selects at random: unstop the crew, so only the ban decides the offers.
    const crew = g.table.missions[g.table.attempt!.missionIndex].ships.find((sh) => sh.id === g.table.attempt!.shipId)!.crew ?? [];
    g = { ...g, table: tableReducer(g.table, { type: 'setStopped', ids: crew.map((c) => c.id), stopped: false }) };
    const next = g.table.dilemmaStack[0];
    expect(next.id).not.toBe(top.id);
    expect(next.face).toBe('down');
    expect(aboutToRevealEventOf(g.table)?.dilemma.id).toBe(next.id);
    expect(kirkOffers(g)).toHaveLength(1);
    expect(bashirOffers(g)).toEqual([]);
  });
});

// #2312: the ban is a step of its own, `cannotUseAbilities`, beside the examine; `presentWith` is a card test.
describe('Julian Bashir Displaced Doctor: the ban step and the "present with" card test (#2312)', () => {
  const [row] = attemptAbilitiesOfTitle(BASHIR);

  it('composes the examine and the ban as two steps, and the ban step is what bans', () => {
    expect(row.steps.map((st) => st.kind)).toEqual(['examine', 'cannotUseAbilities']);
    expect(bansAboutToReveal(row)).toBe(true);
    expect(bansAboutToReveal({ ...row, steps: row.steps.filter((st) => st.kind !== 'cannotUseAbilities') })).toBe(false);
  });

  it('bans the same 3.b offers for the same dilemma after an undo and a redo, and after a reload of the save', () => {
    const s = beforeReveal(3);
    const used = useBashir(s);
    expect(kirkOffers(used)).toEqual([]);
    const redone = run(used, { type: 'undo' }, { type: 'redo' });
    expect(kirkOffers(redone)).toEqual([]);
    const reloaded = JSON.parse(JSON.stringify(used)) as GameState;
    expect(kirkOffers(reloaded)).toEqual([]);
    expect(kirkOffers(run(reloaded, { type: 'undo' }))).toHaveLength(1);
  });

  it('holds "present with" by the card test as the printed cost did: cost 2 personnel pass, Kirk (cost 5) does not', () => {
    expect(row.presentWith?.count).toBe(3);
    expect(downloadTakes(row.presentWith!, rowOf('Simmons'))).toBe(true);
    expect(downloadTakes(row.presentWith!, rowOf(KIRK))).toBe(false);
    expect(bashirOffers(beforeReveal(3))).toHaveLength(1);
    expect(bashirOffers(beforeReveal(2))).toEqual([]);
  });
});
