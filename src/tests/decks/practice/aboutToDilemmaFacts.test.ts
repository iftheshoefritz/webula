// Issue #2864 (part 1 of #2805, batch 4c of #2763): the prevents that read the subject's species, or whether the
// dilemma requires a skill.
//
// Dr. Crell Moset Medical Consultant Program: "When your [Voy] personnel present is about to be killed by a dilemma,
// you may discard a [Voy] personnel of a different species from hand to stop that personnel instead."
// Benjamin Sisko Preserving History: "When any number of your personnel who each have a cost of 2 present are about to
// be stopped by a dilemma that requires a skill, you may stop this personnel to prevent up to three of those personnel
// from being stopped."
// Neelix "Fearless Warrior": "When any number of your [Kli] personnel present at a [DQ] mission are about to be stopped
// by a dilemma that does not require a skill, you may stop this personnel to prevent that."
// Robin Lefler Pragmatic Specialist: "When any number of your [TNG] personnel present are about to be stopped by a
// dilemma that does not require a skill, if a copy of that dilemma is overcome beneath your mission, you may stop this
// personnel to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
//
// The personnel are invented, on Anneli's row; the dilemma is an invented model under a real title, as
// `aboutToKillFromPresent.test.ts` puts one. A model "requires a skill" when its play reads one (`modelRequiresSkill`).
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { aboutToEventOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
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
import type { GameEventOf } from '../../../lib/triggers/model';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MOSET = 'Dr. Crell Moset Medical Consultant Program';
const SISKO = 'Benjamin Sisko Preserving History';
const NEELIX = 'Neelix "Fearless Warrior"';
const LEFLER = 'Robin Lefler Pragmatic Specialist';

// "Kill the last personnel.", "Stop the last personnel." or "Stop the last two personnel."; `skilled` reads a skill
// first, so the dilemma requires one.
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const lastOf = (s: PlayState, n: number) => s.unstopped().slice(-n);
const modelOf = (act: (s: PlayState) => void, skilled = false) => {
  const list = dilemmaList();
  list.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
    if (skilled) s.skill(s.unstopped()[0], 0);
    act(s);
  });
  return list.models[0];
};
const kills = modelOf((s) => s.kill(lastOf(s, 1)));
const stops = modelOf((s) => s.stop(lastOf(s, 1)));
const stopsTwo = modelOf((s) => s.stop(lastOf(s, 2)));
const skilledStops = modelOf((s) => s.stop(lastOf(s, 1)), true);
const skilledStopsFour = modelOf((s) => s.stop(lastOf(s, 4)), true);
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  // The file doubles a quote in a name, as `"Neelix ""Fearless Warrior"""`, and the fixture reader keeps both.
  const row = cardData.find((r) => r.originalName.replace(/""/g, '"') === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, originalName: name, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword, cost 1).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const VOY_HUMAN = invented('Invented Voy Human', { icons: '[Voy]', species: 'Human' });
const VOY_HUMAN_HAND = invented('Invented Voy Human Hand', { icons: '[Voy]', species: 'Human' });
const VOY_BAJORAN_HAND = invented('Invented Voy Bajoran Hand', { icons: '[Voy]', species: 'Bajoran' });
const DS9_TALAXIAN_HAND = invented('Invented DS9 Talaxian Hand', { icons: '[DS9]', species: 'Talaxian' });
const COMMON = invented('Invented Common', { icons: '[Stf]', species: 'Human' });
const COST_2 = (n: number) => invented(`Invented Two ${n}`, { icons: '[Stf]', cost: '2' });
const KLINGON = invented('Invented Klingon', { affiliation: 'Klingon', icons: '[Stf]' });
const TNG = invented('Invented TNG', { icons: '[TNG]' });

// The revealed dilemma with `crew` as the attempting crew, the last of them its subject, and `hand` after the fixture's
// hand; `beneath` puts a copy of it beneath the attempted mission.
const deal = (model: unknown, crew: object[], hand: object[] = [], beneath = false): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(beneath ? { ...FIXTURE, beneath: true } : FIXTURE, true, { crew, hand, core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState(moved), log: [flip] };
};
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const crewId = (s: GameState, name: string) => idOf(crewOf(s.table), name);
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { ids?: string[]; subject?: string; subjects?: string[] } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;
// The attempted mission in the Delta Quadrant ("d", as the view reads the `quadrant` field).
const inDelta = (s: GameState): GameState => {
  const i = s.table.attempt!.missionIndex;
  const missions = s.table.missions.map((m, k) =>
    k === i && m.mission ? { ...m, mission: { ...m.mission, card: { ...m.mission.card, quadrant: 'd' } } } : m,
  );
  return { ...s, table: { ...s.table, missions } };
};
const aboutTo = (s: GameState) => aboutToEventOf(s.table) as GameEventOf<'aboutTo'>;

describe('the definitions (#2864)', () => {
  it.each([
    [
      MOSET,
      'When your [Voy] personnel present is about to be killed by a dilemma, you may discard a [Voy] personnel of a different species from hand to stop that personnel instead.',
      { preventsOne: true, instead: 'stop', useCost: [{ kind: 'discard', of: { kind: 'fromHand', notSpeciesOfTarget: true } }] },
    ],
    [
      SISKO,
      'When any number of your personnel who each have a cost of 2 present are about to be stopped by a dilemma that requires a skill, you may stop this personnel to prevent up to three of those personnel from being stopped.',
      { preventsUpTo: 3, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
    [
      NEELIX,
      'When any number of your [Kli] personnel present at a [DQ] mission are about to be stopped by a dilemma that does not require a skill, you may stop this personnel to prevent that.',
      { preventsEach: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
    [
      LEFLER,
      'When any number of your [TNG] personnel present are about to be stopped by a dilemma that does not require a skill, if a copy of that dilemma is overcome beneath your mission, you may stop this personnel to prevent that.',
      { preventsEach: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
  ])('%s: an optional prevent of the table', (title, text, row) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title).find((r) => r.text === text)).toMatchObject({
      source: 'table',
      may: true,
      event: { kind: 'aboutTo', byDilemma: true },
      ...row,
    });
  });

  it('gives the VP printing of Neelix "Fearless Warrior" the row of its title', () => {
    expect(triggerRowsOf('Neelix "Fearless Warrior" *VP').map((r) => r.text)).toEqual(triggerRowsOf(NEELIX).map((r) => r.text));
  });
});

describe('the aboutTo event: whether its dilemma requires a skill (#2864)', () => {
  it('reads the model of the dilemma', () => {
    expect(aboutTo(deal(stops, [COMMON, TNG])).dilemmaRequiresSkill).toBe(false);
    expect(aboutTo(deal(skilledStops, [COMMON, TNG])).dilemmaRequiresSkill).toBe(true);
  });
});

describe('Dr. Crell Moset Medical Consultant Program (#2864)', () => {
  it('discards a [Voy] personnel of another species to stop the [Voy] personnel instead of the kill', () => {
    const s = deal(kills, [rowNamed(MOSET), VOY_HUMAN], [VOY_BAJORAN_HAND]);
    const [subject, card] = [crewId(s, VOY_HUMAN.originalName), idOf(s.table.hand, VOY_BAJORAN_HAND.originalName)];
    const used = take(s, MOSET, { subject, ids: [card] });
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(true);
    expect(stoppedOf(done, crewId(done, MOSET))).toBe(false);
  });

  it('refuses a discard of the same species', () => {
    const s = deal(kills, [rowNamed(MOSET), VOY_HUMAN], [VOY_HUMAN_HAND, VOY_BAJORAN_HAND]);
    const [subject, same] = [crewId(s, VOY_HUMAN.originalName), idOf(s.table.hand, VOY_HUMAN_HAND.originalName)];
    expect(take(s, MOSET, { subject, ids: [same] }).table).toBe(s.table);
  });

  it('is not offered with only the same species or non-[Voy] personnel in hand, for a non-[Voy] personnel, or on a stop', () => {
    expect(offerOf(deal(kills, [rowNamed(MOSET), VOY_HUMAN], [VOY_HUMAN_HAND, DS9_TALAXIAN_HAND]), MOSET)).toBeUndefined();
    expect(offerOf(deal(kills, [rowNamed(MOSET), COMMON], [VOY_BAJORAN_HAND]), MOSET)).toBeUndefined();
    expect(offerOf(deal(stops, [rowNamed(MOSET), VOY_HUMAN], [VOY_BAJORAN_HAND]), MOSET)).toBeUndefined();
    expect(offerOf(deal(kills, [rowNamed(MOSET), VOY_HUMAN], [VOY_BAJORAN_HAND]), MOSET)).toBeDefined();
  });
});

describe('Benjamin Sisko Preserving History (#2864)', () => {
  it('stops him to prevent the stop of up to three cost-2 personnel, by a dilemma that requires a skill', () => {
    const crew = [rowNamed(SISKO), COST_2(1), COST_2(2), COST_2(3), COST_2(4)];
    const s = deal(skilledStopsFour, crew);
    const ids = [1, 2, 3, 4].map((n) => crewId(s, `Invented Two ${n}`));
    const used = take(s, SISKO, { subjects: ids.slice(0, 3) });
    expect(stoppedOf(used, crewId(used, SISKO))).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: ids.slice(0, 3) })]);
    const done = pressAll(used);
    expect(ids.map((id) => stoppedOf(done, id))).toEqual([false, false, false, true]);
  });

  it('is not offered by a dilemma that requires no skill, or for a personnel of another cost', () => {
    expect(offerOf(deal(stops, [rowNamed(SISKO), COST_2(1)]), SISKO)).toBeUndefined();
    expect(offerOf(deal(skilledStops, [rowNamed(SISKO), COMMON]), SISKO)).toBeUndefined();
    expect(offerOf(deal(skilledStops, [rowNamed(SISKO), COST_2(1)]), SISKO)).toBeDefined();
  });
});

describe('Neelix "Fearless Warrior" (#2864)', () => {
  it('stops him to prevent the stop of the [Kli] personnel at a [DQ] mission, by a dilemma that requires no skill', () => {
    const s = inDelta(deal(stopsTwo, [rowNamed(NEELIX), COMMON, KLINGON]));
    const [klingon, common] = [crewId(s, KLINGON.originalName), crewId(s, COMMON.originalName)];
    const used = take(s, NEELIX);
    expect(stoppedOf(used, crewId(used, NEELIX))).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [klingon] })]);
    const done = pressAll(used);
    expect(stoppedOf(done, klingon)).toBe(false);
    expect(stoppedOf(done, common)).toBe(true);
  });

  it('is not offered outside the Delta Quadrant, by a dilemma that requires a skill, or for a non-[Kli] personnel', () => {
    expect(offerOf(deal(stops, [rowNamed(NEELIX), KLINGON]), NEELIX)).toBeUndefined();
    expect(offerOf(inDelta(deal(skilledStops, [rowNamed(NEELIX), KLINGON])), NEELIX)).toBeUndefined();
    expect(offerOf(inDelta(deal(stops, [rowNamed(NEELIX), COMMON])), NEELIX)).toBeUndefined();
    expect(offerOf(inDelta(deal(stops, [rowNamed(NEELIX), KLINGON])), NEELIX)).toBeDefined();
  });
});

describe('Robin Lefler Pragmatic Specialist (#2864)', () => {
  it('stops her to prevent the stop of the [TNG] personnel, with a copy of the dilemma beneath the mission', () => {
    const s = deal(stops, [rowNamed(LEFLER), TNG], [], true);
    const tng = crewId(s, TNG.originalName);
    const used = take(s, LEFLER);
    expect(stoppedOf(used, crewId(used, LEFLER))).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [tng] })]);
    expect(stoppedOf(pressAll(used), tng)).toBe(false);
  });

  it('is not offered with no copy beneath, by a dilemma that requires a skill, or for a non-[TNG] personnel', () => {
    expect(offerOf(deal(stops, [rowNamed(LEFLER), TNG]), LEFLER)).toBeUndefined();
    expect(offerOf(deal(skilledStops, [rowNamed(LEFLER), TNG], [], true), LEFLER)).toBeUndefined();
    expect(offerOf(deal(stops, [rowNamed(LEFLER), COMMON], [], true), LEFLER)).toBeUndefined();
  });
});
