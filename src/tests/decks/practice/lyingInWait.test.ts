// Issue #2690: Lying in Wait, an interrupt. "When a personnel is about to be randomly selected by a dilemma, if you
// command a [Rom] personnel at the same mission, make the selection as follows instead: the player who commands the
// eligible personnel excludes one from that selection, then the dilemma's owner chooses from the remaining eligible
// personnel." The use makes the faced dilemma's next random selection an exclusion by the player, which the Resolve
// waits for, then the bot's choice from the rest (`excludeThenBotChooses`).
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import type { TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Lying in Wait';
const ROMULAN = 'Velal Reluctant Aggressor';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const gametextOf = (title: string) => String(rowOf(title).gametext).replace(/""/g, '"');

// `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. …", revealed at Bilana System's crew
// with its roll kept), with Lying in Wait at the end of the hand and a [Rom] personnel at the end of the crew when
// `romulan`, stopped when `stopped`.
function deal({ romulan = true, stopped = false } = {}): { state: GameState; deck: any } {
  const { table, deck } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, {
    hand: [rowOf(TITLE)],
    crew: romulan ? [rowOf(ROMULAN)] : [],
  });
  const missions = stopped
    ? table.missions.map((slot, i) =>
        i === 2
          ? {
              ...slot,
              ships: slot.ships.map((sh) => ({
                ...sh,
                crew: (sh.crew ?? []).map((c) => (c.card?.originalName === ROMULAN ? { ...c, stopped: true } : c)),
              })),
            }
          : slot,
      )
    : table.missions;
  const extras = [rowOf(TITLE), rowOf(ROMULAN)].map((row) => [`extra-${row.collectorsinfo}`, { count: 1, row }]);
  return { state: initialGameState({ ...table, missions }), deck: { ...deck, ...Object.fromEntries(extras) } };
}

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === TITLE);
const facingOf = (t: TableState) => t.missions[2].ships[0].crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped);
const saveAndRestore = (table: TableState, deck: any) => fromSavedGame(JSON.stringify(toSavedGame(table, deck, 'builder')), deck)!.table;
const use = (s: GameState) => {
  const [o] = offersOf(s);
  return run(s, { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
};

describe('the row (#2690)', () => {
  it('quotes its game text: a hand row while a dilemma is faced, with its play requirement as its condition', () => {
    const [row] = attemptAbilitiesOfTitle(TITLE);
    expect(cardDefinitionOf(TITLE)!.abilities).toHaveLength(1);
    expect(gametextOf(TITLE)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeThenBotChooses' }]);
    expect(row.condition).toBeDefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Lying in Wait (#2690)', () => {
  it('is offered once, on the faced dilemma, only while the player commands a [Rom] personnel at the mission', () => {
    const { state } = deal();
    expect(offersOf(state).map((o) => o.targetId)).toEqual([state.table.dilemmaStack[0].id]);
    expect(offersOf(deal({ romulan: false }).state)).toEqual([]);
    // "Command" needs no unstopped personnel: a stopped [Rom] personnel at the mission is enough.
    expect(offersOf(deal({ stopped: true }).state)).toHaveLength(1);
  });

  it("is not offered once the dilemma's first action is applied, nor after Overrun made its selections the player's", () => {
    const { state } = deal();
    const snapshot = state.table.attempt!.revealSnapshot!;
    const attempt = state.table.attempt!;
    const applied = {
      ...state,
      table: { ...state.table, attempt: { ...attempt, revealSnapshot: { ...snapshot, applied: [{ op: 'stop', ids: [] }] as any } } },
    };
    expect(offersOf(applied)).toEqual([]);
    const overrun = {
      ...state,
      table: {
        ...state.table,
        attempt: {
          ...attempt,
          timed: [
            { title: 'Overrun', sourceId: 'x', targetId: snapshot.dilemmaId, changes: {}, selection: 'randomIsPlayerChoice' as const },
          ],
        },
      },
    };
    expect(offersOf(overrun)).toEqual([]);
  });

  it('makes the Resolve wait for the exclusion, then the bot chooses from the rest; an undo and a reload', () => {
    const base = deal();
    const used = use(base.state);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: TITLE, targetId: top.id, selection: 'excludeThenBotChooses' }),
    ]);
    expect(used.table.discard.at(-1)!.card?.originalName).toBe(TITLE);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      `${TITLE}: played it, made the next random selection of Becalmed an exclusion, then the opponent's choice`,
    );
    // Once each dilemma.
    expect(offersOf(used)).toEqual([]);

    const pending = botResolveOf(used.table);
    expect(pending).toMatchObject({ resolvable: true, pending: true, changes: [], preview: 'Exclude 1 personnel from the selection' });
    const out = facingOf(used.table)[0].id;
    const resolved = botResolveOf(used.table, undefined, [out]);
    expect(resolved.resolvable && resolved.pending).toBeFalsy();
    expect(resolved.resolvable && resolved.changes.flatMap((c) => c.ids)).not.toContain(out);
    // The bot's label is the choice from the rest of the player's exclusion, not the reveal's guess of it.
    expect(pending.resolvable && pending.label).toBeFalsy();
    const label = resolved.resolvable ? resolved.label : undefined;
    expect(label).toMatch(/^Chose /);
    expect(label).not.toContain(facingOf(used.table)[0].card!.originalName);

    const undone = gameReducer(used, { type: 'undo' });
    expect(undone.table.attempt!.timed).toBeUndefined();
    expect(undone.table.attempt!.revealSnapshot!.picks).toEqual(base.state.table.attempt!.revealSnapshot!.picks);

    const restored = saveAndRestore(used.table, base.deck);
    expect(restored.attempt!.timed).toEqual(used.table.attempt!.timed);
  });
});
