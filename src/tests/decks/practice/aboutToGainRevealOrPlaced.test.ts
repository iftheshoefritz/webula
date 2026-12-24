// Issue #2865 (part 2 of #2805, batch 4c of #2763): three responses to a dilemma's pending action, each with a piece of
// the engine of its own.
//
// Doctor Chaotica Ruler of the Cosmos: "When this personnel is about to be killed, you may place a card from one of your
// Holoprogram events in its owner's discard pile to stop him instead."
//
// "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Rulebook v4, Glossary ›
// instead, p. 17).
//
// The dilemma is an invented model under a real title, as `aboutToKillPlacedInstead.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CHAOTICA = 'Doctor Chaotica Ruler of the Cosmos';
const HOLOPROGRAM = 'Photons Be Free';

// "Kill the last personnel." or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
const last = (s: PlayState) => {
  const u = s.unstopped();
  return [u[u.length - 1]];
};
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(last(s));
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.stop(last(s));
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row.
const COMMON = { ...rowNamed('Anneli'), name: 'invented common', title: 'invented common', originalName: 'Invented Common' };

// The revealed dilemma with `group` at the end of the crew at Bilana System, the last of them its subject, the fixture's
// other personnel moved to Moab IV; `core` at the end of the core.
const deal = (model: unknown, group: object[], core: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck({ title: TITLE, collectorsInfo: '67V005' }, true, { crew: group, core });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(group.map((c) => (c as { originalName: string }).originalName));
  const moved = groupOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState(moved), log: [flip] };
};
const groupOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idIn = (s: GameState, name: string) => groupOf(s.table).find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const where = (s: GameState, id: string) => findInstanceAnywhere(s.table, id);
const stoppedOf = (s: GameState, id: string) => !!where(s, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;

describe('Doctor Chaotica Ruler of the Cosmos (#2865)', () => {
  const TEXT =
    "When this personnel is about to be killed, you may place a card from one of your Holoprogram events in its owner's discard pile to stop him instead.";
  // The first card of the hand placed on the Holoprogram event of the core.
  const withCardOnEvent = (s: GameState): { game: GameState; placed: string } => {
    const event = s.table.core.find((c) => c.card?.originalName === HOLOPROGRAM)!;
    const placed = s.table.hand[0].id;
    return { game: { ...s, table: tableReducer(s.table, { type: 'move', id: placed, to: { zone: 'on', targetId: event.id } }) }, placed };
  };

  it('is an optional prevent of his own pending kill, stopped instead, whose cost places a card of a Holoprogram event', () => {
    const ability = cardDefinitionOf(CHAOTICA)!.abilities.find((a) => a.clause === TEXT)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(CHAOTICA).find((r) => r.text === TEXT)).toMatchObject({
      source: 'self',
      may: true,
      instead: 'stop',
      event: { kind: 'aboutTo', byDilemma: true, self: true },
      useCost: [{ kind: 'place', of: { kind: 'onYourEvents' }, to: { kind: 'discardPile' } }],
    });
  });

  it('places the card in the discard pile and stops him instead of the kill', () => {
    const { game: s, placed } = withCardOnEvent(deal(kills.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)]));
    const chaotica = idIn(s, CHAOTICA);
    const offer = offerOf(s, CHAOTICA)!;
    // With no card picked, or one that is not on the event, the use is refused.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target })).toBe(s);
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [s.table.hand[1].id] })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [placed] });
    expect(where(used, placed)?.zone).toBe('discard');
    expect(stoppedOf(used, chaotica)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [chaotica], instead: 'stop' })]);
    expect(gameLogText(used.log)).toMatch(/placed .+ in the discard pile/);
    const done = pressAll(used);
    expect(where(done, chaotica)?.zone).toEqual({ zone: 'crew', shipId: done.table.missions[2].ships[0].id });
  });

  it('is not offered with no card on a Holoprogram event, for another personnel, or on a stop', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)]), CHAOTICA)).toBeUndefined();
    expect(
      offerOf(withCardOnEvent(deal(kills.models[0], [rowNamed(CHAOTICA), COMMON], [rowNamed(HOLOPROGRAM)])).game, CHAOTICA),
    ).toBeUndefined();
    expect(
      offerOf(withCardOnEvent(deal(stops.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)])).game, CHAOTICA),
    ).toBeUndefined();
  });
});
