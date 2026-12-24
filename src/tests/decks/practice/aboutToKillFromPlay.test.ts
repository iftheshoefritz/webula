// Issue #2850 (part 1 of #2801, batch 4a of #2763): the prevents of a dilemma's pending kill or capture from a card in
// play.
//
// Beverly Crusher Battleship Doctor: "When your [TNG] personnel present who has a cost of 4 or more is about to be killed
// by a dilemma, you may discard a card from hand to stop that personnel instead."
// The Doctor Emergency Medical Hologram: "When your [Voy] personnel present is about to be killed by a dilemma that costs
// 3 or more, you may discard two cards from hand to stop that personnel instead."
// Julian Bashir Nostalgic Doctor: "When your [Fut] personnel present is about to be killed by a dilemma, you may stop
// that personnel and discard a non-[Fut] personnel from hand to prevent that."
// Sim Sacrificial Lamb: "When your [SF] personnel present is about to be killed, kill this personnel to prevent that."
// U.S.S. Sao Paulo NCC-75633: "When your [DS9] personnel aboard this ship is about to be killed by a dilemma, you may
// stop that personnel instead."
// Eight of Eleven Laura: "When your Dissident present is about to be killed by a dilemma at a [DQ] mission, you may
// discard a card from hand and stop that personnel to prevent that."
// Hypospray: "When your personnel present is about to be killed by a dilemma, you may stop that personnel and your
// Medical personnel present to prevent that. You may do this only once each turn."
// Jadzia Dax Conversant Veteran: "When this personnel is about to be captured or killed, you may stop her to prevent
// that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15) "Only the word "prevent" will prevent a dilemma effect
// from occurring in the first place." (Glossary › instead, p. 17)
//
// The personnel about to be killed are invented, on Anneli's row ([DS9]); the dilemma is an invented model under a real
// title, as `aboutToKillCosts.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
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

const BEVERLY = 'Beverly Crusher Battleship Doctor';
const DOCTOR = 'The Doctor Emergency Medical Hologram';
const BASHIR = 'Julian Bashir Nostalgic Doctor';
const SIM = 'Sim Sacrificial Lamb';
const SAO_PAULO = 'U.S.S. Sao Paulo NCC-75633';
const EIGHT = 'Eight of Eleven Laura';
const HYPOSPRAY = 'Hypospray';
const JADZIA = 'Jadzia Dax Conversant Veteran';

// "Kill the last personnel.", "Stop the last personnel." or "Place the last personnel in the bot's brig."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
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
const brigs = dilemmaList();
brigs.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.brig(last(s));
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
const COMMON = invented('Invented Common', { icons: '[Stf]' });
const DS9 = invented('Invented Ds9', {});
const TNG_4 = invented('Invented Tng Four', { icons: '[TNG]', cost: '4' });
const TNG_3 = invented('Invented Tng Three', { icons: '[TNG]', cost: '3' });
const VOYAGER = invented('Invented Voyager', { icons: '[Voy]' });
const FUTURE = invented('Invented Future', { icons: '[Fut]' });
const FUTURE_HAND = invented('Invented Future Hand', { icons: '[Fut]' });
const STARFLEET = invented('Invented Starfleet', { affiliation: 'starfleet', icons: '[Stf]' });
const DISSIDENT = invented('Invented Dissident', { icons: '[Stf]', keywords: 'Dissident.' });
const DRONE = invented('Invented Drone', { affiliation: 'borg', icons: '[Stf]' });
const MEDIC = invented('Invented Medic', { icons: '[Stf]', skills: 'medical' });
// "While this personnel is facing a dilemma, he cannot be stopped."
const LORE = rowNamed('Lore The One');

// The revealed dilemma with `crew` at the end of the attempting crew, the last of them its subject, and `hand` after
// the fixture's hand. The fixture crew's own personnel are moved to the away team at the first mission, another group,
// so the crew is `crew` alone.
const deal = (model: unknown, crew: object[], hand: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand, core: [] });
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
const handOf = (...names: string[]) => names.map(rowNamed);
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const crewId = (s: GameState, name: string) => idOf(crewOf(s.table), name);
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { ids?: string[]; subject?: string } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const elsewhere = (s: GameState, name: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'move', id: crewId(s, name), to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
});
const withStopped = (s: GameState, id: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'setStopped', ids: [id], stopped: true }),
});
const withDilemmaCost = (s: GameState, cost: number): GameState => {
  const [top, ...rest] = s.table.dilemmaStack;
  return { ...s, table: { ...s.table, dilemmaStack: [{ ...top, card: { ...top.card!, cost: String(cost) } }, ...rest] } };
};
// The attempted mission's card in the quadrant `quadrant` ("D" for a [DQ] mission).
const atQuadrant = (s: GameState, quadrant: string): GameState => {
  const at = s.table.attempt!.missionIndex;
  const missions = s.table.missions.map((m, i) =>
    i === at ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, quadrant } } } : m,
  );
  return { ...s, table: { ...s.table, missions } };
};
// The attempting ship's card replaced with `row`, the same instance.
const shipAs = (s: GameState, row: object): GameState => {
  const { missionIndex, shipId } = s.table.attempt!;
  const missions = s.table.missions.map((m, i) =>
    i === missionIndex ? { ...m, ships: m.ships.map((sh) => (sh.id === shipId ? { ...sh, card: { ...sh.card!, ...row } } : sh)) } : m,
  );
  return { ...s, table: { ...s.table, missions } };
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;

describe('the definitions (#2850)', () => {
  it.each([
    [
      BEVERLY,
      'When your [TNG] personnel present who has a cost of 4 or more is about to be killed by a dilemma, you may discard a card from hand to stop that personnel instead.',
      { preventsOne: true, instead: 'stop', useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1 } }] },
    ],
    [
      DOCTOR,
      'When your [Voy] personnel present is about to be killed by a dilemma that costs 3 or more, you may discard two cards from hand to stop that personnel instead.',
      { preventsOne: true, instead: 'stop', useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2 } }] },
    ],
    [
      BASHIR,
      'When your [Fut] personnel present is about to be killed by a dilemma, you may stop that personnel and discard a non-[Fut] personnel from hand to prevent that.',
      { preventsOne: true, instead: 'stop', insteadIsCost: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1 } }] },
    ],
    [
      SIM,
      'When your [SF] personnel present is about to be killed, kill this personnel to prevent that.',
      { preventsOne: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
    ],
    [
      SAO_PAULO,
      'When your [DS9] personnel aboard this ship is about to be killed by a dilemma, you may stop that personnel instead.',
      { preventsOne: true, instead: 'stop', useCost: [] },
    ],
    [
      EIGHT,
      'When your Dissident present is about to be killed by a dilemma at a [DQ] mission, you may discard a card from hand and stop that personnel to prevent that.',
      { preventsOne: true, instead: 'stop', insteadIsCost: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1 } }] },
    ],
    [
      HYPOSPRAY,
      'When your personnel present is about to be killed by a dilemma, you may stop that personnel and your Medical personnel present to prevent that. You may do this only once each turn.',
      {
        preventsOne: true,
        instead: 'stop',
        insteadIsCost: true,
        limit: { times: 1 },
        useCost: [{ kind: 'stop', of: { kind: 'yourPersonnel', presentWithSubject: true } }],
      },
    ],
    [
      JADZIA,
      'When this personnel is about to be captured or killed, you may stop her to prevent that.',
      { useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
  ])('%s: an optional prevent of the table of a pending kill', (title, text, row) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title).find((r) => r.text === text)).toMatchObject({
      source: title === JADZIA ? 'self' : 'table',
      may: true,
      event: { kind: 'aboutTo', byDilemma: true },
      ...row,
    });
  });

  it('gives the reprints the rows of their titles', () => {
    expect(triggerRowsOf('Hypospray (IDR)').map((r) => r.text)).toEqual(triggerRowsOf(HYPOSPRAY).map((r) => r.text));
    expect(triggerRowsOf('The Doctor Emergency Medical Hologram (FOW)').map((r) => r.text)).toEqual(
      triggerRowsOf(DOCTOR).map((r) => r.text),
    );
  });
});

describe('Beverly Crusher Battleship Doctor (#2850)', () => {
  it('discards a card from hand and stops the [TNG] personnel of cost 4 instead of the kill', () => {
    const s = deal(kills.models[0], [rowNamed(BEVERLY), TNG_4], [COMMON]);
    const [subject, card] = [crewId(s, TNG_4.originalName), idOf(s.table.hand, COMMON.originalName)];
    expect(offerOf(s, BEVERLY)!.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: subject }] });
    const used = take(s, BEVERLY, { ids: [card] });
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(true);
  });

  it('is not offered for a cost of 3, on a stop, with her elsewhere or stopped, or with an empty hand', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(BEVERLY), TNG_3], [COMMON]), BEVERLY)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(BEVERLY), TNG_4], [COMMON]), BEVERLY)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(BEVERLY), TNG_4], [COMMON]);
    expect(offerOf(elsewhere(s, BEVERLY), BEVERLY)).toBeUndefined();
    expect(offerOf(withStopped(s, crewId(s, BEVERLY)), BEVERLY)).toBeUndefined();
    expect(offerOf({ ...s, table: { ...s.table, hand: [] } }, BEVERLY)).toBeUndefined();
  });
});

describe('The Doctor Emergency Medical Hologram (#2850)', () => {
  const at3 = (model: unknown, crew: object[], hand: object[]) => withDilemmaCost(deal(model, crew, hand), 3);

  it('discards two cards and stops the [Voy] personnel instead, by a dilemma of cost 3', () => {
    const s = at3(kills.models[0], [rowNamed(DOCTOR), VOYAGER], [COMMON, DS9]);
    const subject = crewId(s, VOYAGER.originalName);
    const cards = [idOf(s.table.hand, COMMON.originalName), idOf(s.table.hand, DS9.originalName)];
    const used = take(s, DOCTOR, { ids: cards });
    for (const id of cards) expect(zoneOf(used, id)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(true);
  });

  it('is not offered by a dilemma that costs 2, for a non-[Voy] personnel, or with one card in hand', () => {
    expect(offerOf(withDilemmaCost(deal(kills.models[0], [rowNamed(DOCTOR), VOYAGER], [COMMON, DS9]), 2), DOCTOR)).toBeUndefined();
    expect(offerOf(at3(kills.models[0], [rowNamed(DOCTOR), COMMON], [COMMON, DS9]), DOCTOR)).toBeUndefined();
    const s = at3(kills.models[0], [rowNamed(DOCTOR), VOYAGER], [COMMON]);
    expect(offerOf({ ...s, table: { ...s.table, hand: s.table.hand.slice(-1) } }, DOCTOR)).toBeUndefined();
  });
});

describe('Julian Bashir Nostalgic Doctor (#2850)', () => {
  it('discards a non-[Fut] personnel and stops the [Fut] personnel to prevent the kill', () => {
    const s = deal(kills.models[0], [rowNamed(BASHIR), FUTURE], [COMMON]);
    const [subject, card] = [crewId(s, FUTURE.originalName), idOf(s.table.hand, COMMON.originalName)];
    const used = take(s, BASHIR, { ids: [card] });
    expect(zoneOf(used, card)).toBe('discard');
    expect(stoppedOf(used, subject)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    expect(zoneOf(pressAll(used), subject)).not.toBe('discard');
  });

  it('is not offered with only a [Fut] personnel in hand, for a non-[Fut] personnel, or for one who cannot be stopped', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(BASHIR), FUTURE], [FUTURE_HAND]), BASHIR)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(BASHIR), COMMON], [COMMON]), BASHIR)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(BASHIR), { ...LORE, icons: '[Fut]' }], [COMMON]), BASHIR)).toBeUndefined();
  });
});

describe('Sim Sacrificial Lamb (#2850)', () => {
  it('kills Sim to prevent the kill of the [SF] personnel', () => {
    const s = deal(kills.models[0], [rowNamed(SIM), STARFLEET]);
    const [subject, sim] = [crewId(s, STARFLEET.originalName), crewId(s, SIM)];
    const used = take(s, SIM);
    expect(zoneOf(used, sim)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('is not offered for a non-[SF] personnel, for his own kill, or with him elsewhere', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(SIM), COMMON]), SIM)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [STARFLEET, rowNamed(SIM)]), SIM)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(SIM), STARFLEET]);
    expect(offerOf(elsewhere(s, SIM), SIM)).toBeUndefined();
  });
});

describe('U.S.S. Sao Paulo NCC-75633 (#2850)', () => {
  it('stops the [DS9] personnel aboard it instead of the kill', () => {
    const s = shipAs(deal(kills.models[0], [COMMON, DS9]), rowNamed(SAO_PAULO));
    const subject = crewId(s, DS9.originalName);
    const used = take(s, SAO_PAULO);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(true);
  });

  it('is not offered for a non-[DS9] personnel, aboard another ship, or on a stop', () => {
    expect(offerOf(shipAs(deal(kills.models[0], [DS9, COMMON]), rowNamed(SAO_PAULO)), SAO_PAULO)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON, DS9]), SAO_PAULO)).toBeUndefined();
    expect(offerOf(shipAs(deal(stops.models[0], [COMMON, DS9]), rowNamed(SAO_PAULO)), SAO_PAULO)).toBeUndefined();
  });
});

describe('Eight of Eleven Laura (#2850)', () => {
  const atDq = (model: unknown, crew: object[], hand: object[] = [COMMON]) => atQuadrant(deal(model, crew, hand), 'D');

  it('discards a card and stops the Dissident to prevent the kill at a [DQ] mission', () => {
    const s = atDq(kills.models[0], [rowNamed(EIGHT), DISSIDENT]);
    const [subject, card] = [crewId(s, DISSIDENT.originalName), idOf(s.table.hand, COMMON.originalName)];
    const used = take(s, EIGHT, { ids: [card] });
    expect(zoneOf(used, card)).toBe('discard');
    expect(stoppedOf(used, subject)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    expect(zoneOf(pressAll(used), subject)).not.toBe('discard');
  });

  it('is not offered at another mission, for a non-Dissident, or while she loses her next ability', () => {
    expect(offerOf(atQuadrant(deal(kills.models[0], [rowNamed(EIGHT), DISSIDENT], [COMMON]), 'A'), EIGHT)).toBeUndefined();
    expect(offerOf(atDq(kills.models[0], [rowNamed(EIGHT), COMMON]), EIGHT)).toBeUndefined();
    const s = atDq(kills.models[0], [rowNamed(EIGHT), DISSIDENT]);
    expect(offerOf(s, EIGHT)).toBeDefined();
    // A [Bor] personnel without Dissident, commanded in the away team at the first mission.
    expect(offerOf(elsewhere(atDq(kills.models[0], [DRONE, rowNamed(EIGHT), DISSIDENT]), DRONE.originalName), EIGHT)).toBeUndefined();
  });
});

describe('Hypospray (#2850)', () => {
  it('stops the Medical personnel present and the personnel about to be killed, and prevents the kill', () => {
    const s = deal(kills.models[0], [rowNamed(HYPOSPRAY), MEDIC, COMMON]);
    const [subject, medic] = [crewId(s, COMMON.originalName), crewId(s, MEDIC.originalName)];
    const used = take(s, HYPOSPRAY, { ids: [medic] });
    expect(stoppedOf(used, medic)).toBe(true);
    expect(stoppedOf(used, subject)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    expect(zoneOf(pressAll(used), subject)).not.toBe('discard');
  });

  it('is not offered with no Medical personnel present, with the equipment elsewhere, or on a stop', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(HYPOSPRAY), DS9, COMMON]), HYPOSPRAY)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(HYPOSPRAY), MEDIC, COMMON]), HYPOSPRAY)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(HYPOSPRAY), MEDIC, COMMON]);
    expect(offerOf(elsewhere(s, MEDIC.originalName), HYPOSPRAY)).toBeUndefined();
    expect(offerOf(elsewhere(s, HYPOSPRAY), HYPOSPRAY)).toBeUndefined();
  });
});

describe('Jadzia Dax Conversant Veteran (#2850)', () => {
  it.each([
    ['killed', kills],
    ['captured', brigs],
  ])('stops her to prevent her being %s', (_, list) => {
    const s = deal(list.models[0], [COMMON, rowNamed(JADZIA)]);
    const jadzia = crewId(s, JADZIA);
    const used = take(s, JADZIA);
    expect(stoppedOf(used, jadzia)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ ids: [jadzia] })]);
    const done = pressAll(used);
    expect(zoneOf(done, jadzia)).not.toBe('discard');
    expect(done.table.botBrig.map((c) => c.id)).not.toContain(jadzia);
  });

  it("is not offered for another personnel's kill, or on a stop", () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(JADZIA), COMMON]), JADZIA)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [COMMON, rowNamed(JADZIA)]), JADZIA)).toBeUndefined();
  });
});
