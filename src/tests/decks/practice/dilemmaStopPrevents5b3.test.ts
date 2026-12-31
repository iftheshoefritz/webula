// Issue #2870 (part 5b-3 of #2764): an unstop at the pending action of a dilemma, a response that is not a prevent.
//
// B'Etor Romulan Conspirator: "When this personnel is about to be stopped by a dilemma, you may unstop a stopped [Rom]
// personnel present. That personnel joins this mission attempt."
// Lorian Displaced Descendant: "When this personnel is about to be removed from the game, you may unstop each stopped
// [SF] personnel present. (Those personnel may join the mission attempt.)"
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15). "You cannot use the game text … of any of your personnel
// … that are stopped" (Glossary › stopped, p. 20).
//
// The personnel are invented, on Anneli's row; the dilemma is an invented model under a real title, as
// `dilemmaStopPrevents5b2.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf, triggerUnstopCandidatesOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import type { UnstopInstruction } from '../../../lib/effectSteps';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BETOR = "B'Etor Romulan Conspirator";
const LORIAN = 'Lorian Displaced Descendant';

const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
// Stops the last unstopped personnel of the group.
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[u.length - 1]]);
});
// Removes the last unstopped personnel of the group from the game.
const removes = dilemmaList();
removes.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.removeFromGame([u[u.length - 1]]);
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common', {});
const ROMULAN = invented('Invented Romulan', { affiliation: 'romulan' });
const ROMULAN_2 = invented('Invented Romulan Two', { affiliation: 'romulan' });
const STARFLEET = invented('Invented Starfleet', { affiliation: 'starfleet' });
const STARFLEET_2 = invented('Invented Starfleet Two', { affiliation: 'starfleet' });

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const allOf = (t: TableState): CardInstance[] =>
  t.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((sh) => sh.crew ?? [])]);
// Marks the cards of these names stopped, before the reveal.
const withStopped = (t: TableState, names: string[]): TableState => {
  const mark = (cards: CardInstance[]) => cards.map((c) => (names.includes(c.card!.originalName!) ? { ...c, stopped: true } : c));
  return {
    ...t,
    missions: t.missions.map((slot) => ({
      ...slot,
      awayTeam: mark(slot.awayTeam),
      ships: slot.ships.map((sh) => ({ ...sh, crew: mark(sh.crew ?? []) })),
    })),
  };
};

// The revealed dilemma with `crew` as the attempting crew, the last unstopped one its subject, and `stopped` of them
// stopped.
const deal = (model: unknown, crew: object[], stopped: string[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(withStopped(table, stopped)), log: [flip] };
};
const idOf = (s: GameState, name: string) => allOf(s.table).find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string) => dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target });
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};

describe('the definitions (#2870)', () => {
  it.each([BETOR, LORIAN])('%s: an optional response at the pending action, not a prevent, quoting the card text', (title) => {
    expect(rowNamed(title).gametext).toContain(TEXT(title).toLowerCase());
    expect(cardDefinitionOf(title)!.abilities[0]).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'other' });
    const row = triggerRowsOf(title)[0];
    expect(row).toMatchObject({ source: 'table', may: true, event: { kind: 'aboutTo', self: true }, steps: [{ kind: 'unstop' }] });
    expect(row.preventsOne).toBeFalsy();
    expect(row.preventsEach).toBeFalsy();
  });
});

describe("B'Etor Romulan Conspirator (#2870)", () => {
  it('unstops a stopped [Rom] personnel present, who attempts again, and is stopped herself', () => {
    const s = deal(stops.models[0], [ROMULAN, COMMON, rowNamed(BETOR)], [ROMULAN.originalName]);
    const [betor, romulan] = [idOf(s, BETOR), idOf(s, ROMULAN.originalName)];
    expect(crewOf(s.table).map((c) => c.id)).toContain(romulan);
    expect(stoppedOf(s, romulan)).toBe(true);
    const used = take(s, BETOR);
    const pending = pendingTriggerOf(used)!;
    expect(pending.stage.lead.kind).toBe('unstop');
    expect(triggerUnstopCandidatesOf(used, pending, pending.stage.lead as UnstopInstruction).map((c) => c.id)).toEqual([romulan]);
    const unstopped = dispatch(used, { type: 'effectStep', ids: [romulan] });
    // An unstopped personnel of the attempting group attempts (`attemptingCards`).
    expect(stoppedOf(unstopped, romulan)).toBe(false);
    const done = pressAll(unstopped);
    expect(stoppedOf(done, betor)).toBe(true);
    expect(stoppedOf(done, romulan)).toBe(false);
  });

  it('offers only one of two stopped [Rom] personnel, and never a stopped non-[Rom] one', () => {
    const s = deal(
      stops.models[0],
      [ROMULAN, ROMULAN_2, COMMON, rowNamed(BETOR)],
      [ROMULAN.originalName, ROMULAN_2.originalName, COMMON.originalName],
    );
    const used = take(s, BETOR);
    const pending = pendingTriggerOf(used)!;
    const candidates = triggerUnstopCandidatesOf(used, pending, pending.stage.lead as UnstopInstruction).map((c) => c.id);
    expect(candidates.sort()).toEqual([idOf(s, ROMULAN.originalName), idOf(s, ROMULAN_2.originalName)].sort());
    expect((pending.stage.lead as UnstopInstruction).upTo).toBe(1);
  });

  it('is not offered when another personnel is about to be stopped, nor on a removal', () => {
    expect(offerOf(deal(stops.models[0], [rowNamed(BETOR), COMMON], [ROMULAN.originalName]), BETOR)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [ROMULAN, COMMON, rowNamed(BETOR)], [ROMULAN.originalName]), BETOR)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [ROMULAN, COMMON, rowNamed(BETOR)], [ROMULAN.originalName]), BETOR)).toBeDefined();
  });
});

describe('Lorian Displaced Descendant (#2870)', () => {
  it('unstops each stopped [SF] personnel present, and is removed from the game himself', () => {
    const s = deal(
      removes.models[0],
      [STARFLEET, STARFLEET_2, COMMON, rowNamed(LORIAN)],
      [STARFLEET.originalName, STARFLEET_2.originalName, COMMON.originalName],
    );
    const [lorian, sf1, sf2, common] = [LORIAN, STARFLEET.originalName, STARFLEET_2.originalName, COMMON.originalName].map((n) =>
      idOf(s, n),
    );
    const used = take(s, LORIAN);
    const done = pressAll(pendingTriggerOf(used) ? dispatch(used, { type: 'effectStep' }) : used);
    expect(stoppedOf(done, sf1)).toBe(false);
    expect(stoppedOf(done, sf2)).toBe(false);
    expect(stoppedOf(done, common)).toBe(true);
    expect(crewOf(done.table).map((c) => c.id)).toEqual(expect.arrayContaining([sf1, sf2]));
    expect(crewOf(done.table).map((c) => c.id)).not.toContain(lorian);
  });

  it('is not offered on a stop, nor on the removal of another personnel', () => {
    expect(offerOf(deal(stops.models[0], [STARFLEET, rowNamed(LORIAN)], [STARFLEET.originalName]), LORIAN)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [rowNamed(LORIAN), STARFLEET, COMMON], [STARFLEET.originalName]), LORIAN)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [STARFLEET, COMMON, rowNamed(LORIAN)], [STARFLEET.originalName]), LORIAN)).toBeDefined();
  });
});
