// Issue #2913 (3c-2 of #2812, part of #2762): James T. Kirk Experienced Commander. "You may play this personnel at cost
// -2 to ignore his next ability. When you play this personnel, he gains "This personnel and each [TOS] personnel present
// who has a cost of 4 or more may be excluded from random selections" until the end of this turn." The play gives Kirk a
// turn-timed change (`mayExcludeFromRandomSelections`), and while he holds it his attempt ability row leaves a chosen
// [TOS] personnel of cost 4 or more out of the random selections of the faced dilemma (Glossary › selections, p. 19:
// "When a card is to be chosen by random selection, shuffle together all eligible cards …"), on Shrouded in Light's
// seam (`excludeChosen`). Kirk, Spock Trainee Instructor and Becalmed are real; every other card of the play tests is
// invented.
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { playModelOf, playStagesOf } from '../../../lib/playModels';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KIRK = 'James T. Kirk Experienced Commander';
const SPOCK = 'Spock Trainee Instructor';
const CLAUSE =
  'When you play this personnel, he gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn.';
const GAINED = 'This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections';

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

describe('the rows (#2913)', () => {
  it('quote the clause in a play ability, and the gained text in an attempt ability row', () => {
    const clauses = cardDefinitionOf(KIRK)!.abilities.map((a) => [a.clause, a.model?.concern]);
    expect(clauses).toContainEqual([CLAUSE, 'play']);
    expect(clauses).toContainEqual([GAINED, 'attemptAbility']);
    const [row] = attemptAbilitiesOfTitle(KIRK);
    expect(row).toMatchObject({ window: 'facingDilemma', text: GAINED });
    expect(row.source).toBeUndefined();
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('a modify of the played card, no "may", which the play at cost -2 ignores', () => {
    const model = playModelOf(KIRK)!;
    expect(playStagesOf(model).map((s) => ({ step: recordStepName(s.lead), may: s.may }))).toEqual([{ step: 'modify', may: false }]);
    expect(model.ignoredByCostChoice).toBe(true);
  });
});

describe('the play (#2913)', () => {
  const card = (id: string, row: Record<string, unknown>): CardInstance => ({
    id,
    card: { collectorsinfo: id, imagefile: id, cost: '4', ...row } as CardInstance['card'],
    face: 'up',
  });
  const kirk = card('p', { type: 'personnel', name: KIRK.toLowerCase(), originalName: KIRK, icons: '[Cmd][TOS][Pa]' });
  const other = card('o1', { type: 'personnel', name: 'invented officer', originalName: 'Invented Officer', icons: '[TOS]' });
  const table: TableState = {
    ...initialTableState,
    hand: [kirk],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' }),
      ships: [],
      awayTeam: i === 2 ? [other] : [],
      underMission: [],
    })),
  };

  it('gives Kirk, and no other personnel, the text until the next turn', () => {
    const game = run(initialGameState(table), { type: 'move', id: 'p', to: { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } });
    expect(pendingPlayEffectOf(game)).not.toBeNull();
    const ran = run(game, { type: 'effectStep' });
    expect(ran.table.turnTimed).toEqual([expect.objectContaining({ targetId: 'p', changes: {}, mayExcludeFromRandomSelections: true })]);
    expect(pendingPlayEffectOf(ran)).toBeNull();
    expect(logEntryText(ran.log.at(-1)!)).toContain(
      '; let James T. Kirk Experienced Commander exclude personnel from random selections this turn',
    );
    expect(tableReducer(ran.table, { type: 'nextTurn' }).turnTimed ?? []).toEqual([]);
  });
});

describe('a random selection of a dilemma (#2913)', () => {
  const rowOf = (name: string) => {
    const row = cardData.find((r) => r.originalName === name);
    if (!row) throw new Error(`no card ${name}`);
    return row;
  };
  // `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. …", revealed at Bilana System's crew
  // with its roll kept), with Kirk and Spock at the end of the crew, Kirk holding the gained text when `granted`.
  function deal(granted = true): { state: GameState; deck: any } {
    const { table, deck } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: [rowOf(KIRK), rowOf(SPOCK)] });
    const crew = table.missions[2].ships[0].crew!;
    const kirkId = crew.find((c) => c.card?.originalName === KIRK)!.id;
    const turnTimed = granted
      ? [{ title: KIRK, sourceId: kirkId, targetId: kirkId, changes: {}, mayExcludeFromRandomSelections: true as const }]
      : [];
    const extras = [rowOf(KIRK), rowOf(SPOCK)].map((row) => [`extra-${row.collectorsinfo}`, { count: 1, row }]);
    return { state: initialGameState({ ...table, turnTimed }), deck: { ...deck, ...Object.fromEntries(extras) } };
  }
  const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === KIRK);
  const facingOf = (t: TableState) => t.missions[2].ships[0].crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped);
  const idOf = (t: TableState, name: string) => facingOf(t).find((c) => c.card?.originalName === name)!.id;
  const withPicks = (s: GameState, picks: string[][]): GameState => ({
    ...s,
    table: { ...s.table, attempt: { ...s.table.attempt!, revealSnapshot: { ...s.table.attempt!.revealSnapshot!, picks } } },
  });

  it('is offered for Kirk and each [TOS] personnel of cost 4 or more facing it, only while he holds the text', () => {
    const { state } = deal();
    expect(offersOf(state).map((o) => o.targetId)).toEqual([idOf(state.table, KIRK), idOf(state.table, SPOCK)]);
    expect(offersOf(deal(false).state)).toEqual([]);
  });

  it('leaves Spock out of the selection, then the save keeps the gained text', () => {
    const base = deal();
    const spock = idOf(base.state.table, SPOCK);
    const others = facingOf(base.state.table)
      .map((c) => c.id)
      .filter((id) => id !== spock && id !== idOf(base.state.table, KIRK));
    const state = withPicks(base.state, [[others[0], spock, others[1]]]);
    const o = offersOf(state).find((x) => x.targetId === spock)!;
    const used = run(state, { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: KIRK, targetId: top.id, selection: 'excludeChosen', excluded: spock, untilDilemma: top.id }),
    ]);
    const [picks] = used.table.attempt!.revealSnapshot!.picks!;
    expect(picks).toHaveLength(3);
    expect(picks).not.toContain(spock);
    const resolve = botResolveOf(used.table);
    expect(resolve.resolvable && resolve.changes.flatMap((c) => c.ids).includes(spock)).toBe(false);
    // Spock is left out once; Kirk may still be.
    expect(offersOf(used).map((x) => x.targetId)).toEqual([idOf(used.table, KIRK)]);

    const restored = fromSavedGame(JSON.stringify(toSavedGame(used.table, base.deck, 'builder')), base.deck)!.table;
    expect(restored.turnTimed).toEqual(used.table.turnTimed);
  });
});
