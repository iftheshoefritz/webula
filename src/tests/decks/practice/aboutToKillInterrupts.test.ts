// Issue #2616 (part 12a of #2361): the interrupts used when your personnel is about to be killed by a dilemma.
//
// Emergency Treatment: "When your unique personnel is about to be killed by a dilemma, if your Medical personnel is
// present, that unique personnel is stopped instead. That dilemma's owner may draw three cards." (the draw is #2443)
// Genetronic Treatment: "When one of your personnel is about to be killed by a dilemma, if he or she is present with a
// Medical personnel, stop that personnel instead. Then you may discard the top card of your deck to shuffle this
// interrupt into your deck." (the follow-up is not modelled)
// Superior Position: "To play this interrupt, you must have more points or command more ships than one of your
// opponents. When your [Car] personnel is about to be killed by a dilemma, stop that personnel instead. Order - Discard
// the top card of your deck to take a [Car] card from your discard pile and place it on top of its owner's deck."
// Slithering Escape: "To play this interrupt, you must command three [Dom] personnel. When your Infiltrator is about to
// be captured or killed, you may discard a random card from hand to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
// interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15) "Only the word
// "prevent" will prevent a dilemma effect from occurring in the first place." (Glossary › instead, p. 17)
//
// The personnel are invented, on Anneli's row; the dilemma is an invented model under a real title, as
// `medicalTeams.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import {
  attemptingCards,
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const EMERGENCY = 'Emergency Treatment';
const GENETRONIC = 'Genetronic Treatment';
const SUPERIOR = 'Superior Position';
const SLITHERING = 'Slithering Escape';

// "Kill the last personnel." or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.kill([u[u.length - 1]]);
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[u.length - 1]]);
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, not unique, no Medical, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const PATIENT = invented('Invented Patient', { unique: 'y' });
const COMMON = invented('Invented Common', {});
const MEDIC = invented('Invented Medic', { skills: 'medical' });
const GUL = invented('Invented Gul', { affiliation: 'cardassian' });
const INFILTRATOR = invented('Invented Infiltrator', { keywords: 'infiltrator', affiliation: 'dominion' });
const VORTA = (n: number) => invented(`Invented Vorta ${n}`, { affiliation: 'dominion' });

// The fixture crew's own Medical personnel, moved to the away team at the first mission, another group.
const FIXTURE_MEDIC = 'Beverly Crusher Captain Picard *VP';

// The revealed dilemma with `crew` at the end of the attempting crew, the last of them its subject, and `hand` after
// the fixture's hand, or alone with `onlyHand`. The log holds the flip.
const deal = (model: unknown, crew: object[], hand: string[], onlyHand = false): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand: hand.map(rowNamed), core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const moved = tableReducer(table, {
    type: 'move',
    id: idOf(crewOf(table), FIXTURE_MEDIC),
    to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' },
  });
  const dealt = onlyHand ? { ...moved, hand: moved.hand.filter((c) => hand.includes(c.card!.originalName!)) } : moved;
  return { ...initialGameState(dealt), log: [flip] };
};
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string) => dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
// The personnel `name` moved to the away team at the first mission, another group than the crew.
const elsewhere = (s: GameState, name: string): GameState => ({
  ...s,
  table: tableReducer(s.table, {
    type: 'move',
    id: idOf(crewOf(s.table), name),
    to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' },
  }),
});
const withStopped = (s: GameState, name: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'setStopped', ids: [idOf(crewOf(s.table), name)], stopped: true }),
});

// The use leaves the subject alive and stopped, the kill prevented, and the interrupt in the discard pile.
const expectStoppedInstead = (s: GameState, name: string, subjectName: string) => {
  const subject = idOf(crewOf(s.table), subjectName);
  const card = idOf(s.table.hand, name);
  const offer = offerOf(s, name)!;
  expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: subject }] });
  expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
  const used = take(s, name);
  expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([
    expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' }),
  ]);
  expect(stoppedOf(used, subject)).toBe(true);
  expect(zoneOf(used, card)).toBe('discard');
  const done = pressAll(used);
  expect(zoneOf(done, subject)).not.toBe('discard');
  expect(stoppedOf(done, subject)).toBe(true);
};

describe('the definitions (#2616)', () => {
  it.each([
    [
      EMERGENCY,
      "When your unique personnel is about to be killed by a dilemma, if your Medical personnel is present, that unique personnel is stopped instead. That dilemma's owner may draw three cards.",
    ],
    [
      GENETRONIC,
      'When one of your personnel is about to be killed by a dilemma, if he or she is present with a Medical personnel, stop that personnel instead. Then you may discard the top card of your deck to shuffle this interrupt into your deck.',
    ],
    [SUPERIOR, 'When your [Car] personnel is about to be killed by a dilemma, stop that personnel instead.'],
  ])('%s: an optional prevent from the hand of a kill by a dilemma, with no cost, stopped instead', (title, text) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title)[0]).toMatchObject({
      source: 'hand',
      may: true,
      useCost: [],
      preventsOne: true,
      instead: 'stop',
      event: { kind: 'aboutTo', byDilemma: true },
    });
  });

  it('Slithering Escape: an optional prevent from the hand, paid with a random card of the hand, and its play requirement', () => {
    const def = cardDefinitionOf(SLITHERING)!;
    expect(def.abilities.map((a) => a.clause)).toEqual([
      'To play this interrupt, you must command three [Dom] personnel.',
      'When your Infiltrator is about to be captured or killed, you may discard a random card from hand to prevent that.',
    ]);
    const [row] = triggerRowsOf(SLITHERING);
    expect(row).toMatchObject({
      source: 'hand',
      may: true,
      useCost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      preventsOne: true,
    });
    expect(row.instead).toBeUndefined();
  });

  it("Superior Position: the order's cost, its unchecked play requirement, and the place of a [Car] card on top of the deck", () => {
    const order = cardDefinitionOf(SUPERIOR)!.abilities.find((a) => a.opens && 'order' in a.opens)!;
    expect(order.clause).toBe(
      "Order - Discard the top card of your deck to take a [Car] card from your discard pile and place it on top of its owner's deck.",
    );
    expect(order.model).toMatchObject({
      concern: 'order',
      row: {
        cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
        condition: { kind: 'unchecked' },
        steps: [
          {
            kind: 'place',
            of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, test: [{ affiliations: ['cardassian'] }] },
            to: { kind: 'drawDeckTop' },
          },
        ],
      },
    });
  });
});

describe('Emergency Treatment (#2616)', () => {
  it('is offered on the kill of a unique personnel with a Medical personnel present, and stops him instead', () => {
    expectStoppedInstead(deal(kills.models[0], [MEDIC, PATIENT], [EMERGENCY]), EMERGENCY, PATIENT.originalName);
  });

  it('is not offered on a stop, for a personnel who is not unique, or with no Medical personnel present', () => {
    expect(offerOf(deal(stops.models[0], [MEDIC, PATIENT], [EMERGENCY]), EMERGENCY)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [MEDIC, COMMON], [EMERGENCY]), EMERGENCY)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [PATIENT], [EMERGENCY]), EMERGENCY)).toBeUndefined();
    const s = deal(kills.models[0], [MEDIC, PATIENT], [EMERGENCY]);
    expect(offerOf(withStopped(s, MEDIC.originalName), EMERGENCY)).toBeUndefined();
    expect(offerOf(elsewhere(s, MEDIC.originalName), EMERGENCY)).toBeUndefined();
  });

  it('does not count the subject as his own Medical personnel', () => {
    const doctor = invented('Invented Doctor', { unique: 'y', skills: 'medical' });
    expect(offerOf(deal(kills.models[0], [doctor], [EMERGENCY]), EMERGENCY)).toBeUndefined();
  });
});

describe('Genetronic Treatment (#2616)', () => {
  it('is offered on the kill of a personnel present with a Medical personnel, unique or not, and stops him instead', () => {
    expectStoppedInstead(deal(kills.models[0], [MEDIC, COMMON], [GENETRONIC]), GENETRONIC, COMMON.originalName);
  });

  it('is not offered on a stop, or with no Medical personnel present', () => {
    expect(offerOf(deal(stops.models[0], [MEDIC, COMMON], [GENETRONIC]), GENETRONIC)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON], [GENETRONIC]), GENETRONIC)).toBeUndefined();
    const s = deal(kills.models[0], [MEDIC, COMMON], [GENETRONIC]);
    expect(offerOf(elsewhere(s, MEDIC.originalName), GENETRONIC)).toBeUndefined();
  });
});

describe('Superior Position (#2616)', () => {
  it('is offered on the kill of a [Car] personnel, and stops him instead', () => {
    expectStoppedInstead(deal(kills.models[0], [GUL], [SUPERIOR]), SUPERIOR, GUL.originalName);
  });

  it('is not offered on a stop, or for a personnel who is not [Car]', () => {
    expect(offerOf(deal(stops.models[0], [GUL], [SUPERIOR]), SUPERIOR)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON], [SUPERIOR]), SUPERIOR)).toBeUndefined();
  });
});

describe('Slithering Escape (#2616)', () => {
  const dominion = [VORTA(1), VORTA(2), INFILTRATOR];

  it('is offered on the kill of an Infiltrator while the player commands three [Dom] personnel', () => {
    const s = deal(kills.models[0], dominion, [SLITHERING, EMERGENCY]);
    const offer = offerOf(s, SLITHERING)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: idOf(crewOf(s.table), INFILTRATOR.originalName) }] });
  });

  it('is not offered below three [Dom] personnel, on a stop, for a personnel who is not an Infiltrator, or with no card to discard', () => {
    expect(offerOf(deal(kills.models[0], [VORTA(1), INFILTRATOR], [SLITHERING, EMERGENCY]), SLITHERING)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], dominion, [SLITHERING, EMERGENCY]), SLITHERING)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [VORTA(1), VORTA(2), VORTA(3)], [SLITHERING, EMERGENCY]), SLITHERING)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], dominion, [SLITHERING], true), SLITHERING)).toBeUndefined();
  });

  it('discards the other card of the hand, prevents the kill with no stop, and goes to the discard pile', () => {
    const s = deal(kills.models[0], dominion, [SLITHERING, EMERGENCY], true);
    const infiltrator = idOf(crewOf(s.table), INFILTRATOR.originalName);
    const [slithering, other] = [idOf(s.table.hand, SLITHERING), idOf(s.table.hand, EMERGENCY)];
    const used = take(s, SLITHERING);
    expect(zoneOf(used, other)).toBe('discard');
    expect(zoneOf(used, slithering)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'kill', ids: [infiltrator] })]);
    const done = pressAll(used);
    expect(zoneOf(done, infiltrator)).not.toBe('discard');
    expect(stoppedOf(done, infiltrator)).toBe(false);
  });
});

describe("Superior Position's order (#2616)", () => {
  const card = (id: string, row: Record<string, unknown>): CardInstance => ({
    id,
    card: {
      collectorsinfo: id,
      imagefile: id,
      unique: 'n',
      gametext: '',
      cost: '1',
      name: id,
      originalName: id,
      ...row,
    } as CardInstance['card'],
    face: 'up',
  });
  const start = (drawDeck = [card('top', { type: 'event' }), card('next', { type: 'event' })]): GameState =>
    initialGameState({
      ...initialTableState,
      segment: 'orders',
      missions: Array.from({ length: MISSION_SLOTS }, () => ({ mission: null, ships: [], awayTeam: [], underMission: [] })),
      hand: [card('sp', { type: 'interrupt', name: 'superior position', originalName: SUPERIOR })],
      discard: [card('fed', { type: 'personnel', affiliation: 'federation' }), card('car', { type: 'ship', affiliation: 'cardassian' })],
      drawDeck,
    });

  it('discards the top card of the deck, then places a [Car] card of the discard pile on top of the deck', () => {
    const s = start();
    expect(availableOrdersOf(s).map((o) => o.instance.id)).toEqual(['sp']);
    const used = gameReducer(s, { type: 'useOrder', id: 'sp', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('unchecked');
    expect(used.table.discard.map((c) => c.id)).toContain('top');
    expect(gameReducer(used, { type: 'effectStep', ids: ['fed'] })).toBe(used);
    const done = gameReducer(used, { type: 'effectStep', ids: ['car'] });
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['car', 'next']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(zoneOf(done, 'sp')).toBe('discard');
  });

  it('is refused with an empty draw deck, which pays no cost', () => {
    const s = start([]);
    expect(gameReducer(s, { type: 'useOrder', id: 'sp', order: 0 })).toBe(s);
  });
});
