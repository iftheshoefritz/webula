// Issue #2611: Shrouded in Light, an interrupt. "To play this interrupt, you must command {Founders' Homeworld}. While
// your Jem'Hadar is facing a dilemma, you may exclude him from random selections until the end of that dilemma." A
// random selection is the Glossary's (selections, p. 19): "When a card is to be chosen by random selection, shuffle
// together all eligible cards …". The use leaves the chosen Jem'Hadar out of the pool of each random selection of the
// faced dilemma's own text; a pick of the kept roll that did not name him stays, and only his is rolled again, before
// the dispatch (`withShuffleOrders`), so an undo restores the old picks and a reload rolls nothing.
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

const TITLE = 'Shrouded in Light';
const REQUIREMENT = "To play this interrupt, you must command {Founders' Homeworld}.";
const JEM_HADAR = "Imat'Korex";
const HOMEWORLD = "Founders' Homeworld Home of the Great Link";

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const gametextOf = (title: string) => String(rowOf(title).gametext).replace(/""/g, '"');

// `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. …", revealed at Bilana System's crew
// with its roll kept), with Shrouded in Light at the end of the hand, a Jem'Hadar at the end of the crew, and Founders'
// Homeworld in place of the first mission when `homeworld`.
function deal({ homeworld = true, jemHadar = true } = {}): { state: GameState; deck: any } {
  const { table, deck } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, {
    hand: [rowOf(TITLE)],
    crew: jemHadar ? [rowOf(JEM_HADAR)] : [],
  });
  const missions = homeworld
    ? table.missions.map((slot, i) => (i === 0 ? { ...slot, mission: { ...slot.mission!, card: rowOf(HOMEWORLD) } } : slot))
    : table.missions;
  const extras = [rowOf(TITLE), rowOf(JEM_HADAR), rowOf(HOMEWORLD)].map((row) => [`extra-${row.collectorsinfo}`, { count: 1, row }]);
  return { state: initialGameState({ ...table, missions }), deck: { ...deck, ...Object.fromEntries(extras) } };
}

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === TITLE);
const facingOf = (t: TableState) => t.missions[2].ships[0].crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped);
const jemHadarOf = (t: TableState) => facingOf(t).find((c) => c.card?.originalName === JEM_HADAR)!;
const withPicks = (s: GameState, picks: string[][]): GameState => ({
  ...s,
  table: { ...s.table, attempt: { ...s.table.attempt!, revealSnapshot: { ...s.table.attempt!.revealSnapshot!, picks } } },
});
const saveAndRestore = (table: TableState, deck: any) => fromSavedGame(JSON.stringify(toSavedGame(table, deck, 'builder')), deck)!.table;

describe('the rows (#2611)', () => {
  it('quote its game text: the play requirement, and a hand row while a Jem’Hadar faces a dilemma', () => {
    expect(cardDefinitionOf(TITLE)!.abilities.map((a) => a.clause)[0]).toBe(REQUIREMENT);
    const [row] = attemptAbilitiesOfTitle(TITLE);
    expect(gametextOf(TITLE)).toBe(`${REQUIREMENT} ${row.text}`.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }]);
    expect(row.condition).toBeDefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Shrouded in Light (#2611)', () => {
  it("is offered on the faced dilemma for each Jem'Hadar facing it, only while the player commands Founders' Homeworld", () => {
    const { state } = deal();
    const offers = offersOf(state);
    expect(offers.map((o) => o.targetId)).toEqual([jemHadarOf(state.table).id]);
    expect(offersOf(deal({ homeworld: false }).state)).toEqual([]);
    expect(offersOf(deal({ jemHadar: false }).state)).toEqual([]);
  });

  it("is not offered once the dilemma's first action is applied", () => {
    const { state } = deal();
    const snapshot = state.table.attempt!.revealSnapshot!;
    const applied = {
      ...state,
      table: {
        ...state.table,
        attempt: { ...state.table.attempt!, revealSnapshot: { ...snapshot, applied: [{ op: 'stop', ids: [] }] as any } },
      },
    };
    expect(offersOf(applied)).toEqual([]);
  });

  it('leaves him out of the selection: only his pick is rolled again, then an undo and a reload', () => {
    const base = deal();
    const jh = jemHadarOf(base.state.table).id;
    const others = facingOf(base.state.table)
      .map((c) => c.id)
      .filter((id) => id !== jh);
    const state = withPicks(base.state, [[others[0], jh, others[1]]]);
    const [o] = offersOf(state);
    const used = run(state, { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: TITLE, targetId: top.id, selection: 'excludeChosen', excluded: jh, untilDilemma: top.id }),
    ]);
    const [picks] = used.table.attempt!.revealSnapshot!.picks!;
    expect(picks).toHaveLength(3);
    expect(picks).not.toContain(jh);
    expect(picks.slice(0, 1)).toEqual([others[0]]);
    expect(picks).toContain(others[1]);
    // The interrupt is played to the discard pile, and the log names him.
    expect(used.table.discard.at(-1)!.id).toBe(o.id);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      `${TITLE}: played it, excluded ${o.targetName} from the random selections of Becalmed until the end of that dilemma`,
    );
    // The Resolve reads the new picks: he is never among the personnel Becalmed changes.
    const resolve = botResolveOf(used.table);
    expect(resolve.resolvable && resolve.changes.flatMap((c) => c.ids).includes(jh)).toBe(false);
    // Used once on him: no second offer.
    expect(offersOf(used)).toEqual([]);

    const undone = gameReducer(used, { type: 'undo' });
    expect(undone.table.attempt!.revealSnapshot!.picks).toEqual([[others[0], jh, others[1]]]);
    expect(undone.table.attempt!.timed).toBeUndefined();

    const random = jest.spyOn(Math, 'random');
    random.mockClear();
    const restored = saveAndRestore(used.table, base.deck);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    expect(restored.attempt!.timed).toEqual(used.table.attempt!.timed);
    expect(restored.attempt!.revealSnapshot!.picks).toEqual(used.table.attempt!.revealSnapshot!.picks);
  });

  it('keeps a kept roll that did not name him', () => {
    const base = deal();
    const jh = jemHadarOf(base.state.table).id;
    const kept = [
      facingOf(base.state.table)
        .map((c) => c.id)
        .filter((id) => id !== jh)
        .slice(0, 3),
    ];
    const state = withPicks(base.state, kept);
    const [o] = offersOf(state);
    const used = run(state, { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
    expect(used.table.attempt!.revealSnapshot!.picks).toEqual(kept);
  });
});
