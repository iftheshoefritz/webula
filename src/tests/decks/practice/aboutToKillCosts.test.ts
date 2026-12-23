// Issue #2617 (part 12b of #2361): the interrupts used when your personnel is about to be killed, whose costs or
// replacements are measured from the personnel about to be killed.
//
// Brutal Experiments: "When any number of your [AU] personnel facing a dilemma are about to be killed, destroy a
// non-Hand Weapon equipment present to prevent that. Those personnel are stopped instead."
// Dear Friends: "When a [DS9] personnel you command is about to be killed by a dilemma that costs 3 or more, discard an
// [E] personnel from hand to prevent that."
// Immoral Choice: "When one of your [E] Treachery personnel or Son'a is about to be killed by a dilemma, kill one of
// your [NA] Honor personnel on a planet to stop them instead."
// Empathic Touch: "When your personnel is about to be killed, if your Telepathy personnel is present, stop both
// personnel to prevent that."
// Twist of Fate: "When your [Rom] personnel is about to be killed, randomly select another of your personnel present to
// be killed instead."
// The Order of Things: "When your Founder or Vorta is about to be killed, kill your unique Jem'Hadar present with him or
// her to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
// interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15) "Only the word
// "prevent" will prevent a dilemma effect from occurring in the first place." (Glossary › instead, p. 17)
//
// The personnel are invented, on Anneli's row ([DS9]); the dilemma is an invented model under a real title, as
// `aboutToKillInterrupts.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BRUTAL = 'Brutal Experiments';
const DEAR = 'Dear Friends';
const IMMORAL = 'Immoral Choice';
const EMPATHIC = 'Empathic Touch';
const TWIST = 'Twist of Fate';
const ORDER = 'The Order of Things';

// "Kill the last personnel.", "Kill the last two personnel." or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.kill([u[u.length - 1]]);
});
const killsTwo = dilemmaList();
killsTwo.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.kill(u.slice(-2));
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
const ALTERNATE = invented('Invented Alternate', { icons: '[AU]' });
const ALTERNATE_2 = invented('Invented Alternate Two', { icons: '[AU]' });
const TELEPATH = invented('Invented Telepath', { icons: '[Stf]', skills: 'telepathy' });
const ROMULAN = invented('Invented Romulan', { affiliation: 'romulan', icons: '[Stf]' });
const TRAITOR = invented('Invented Traitor', { icons: '[E]', skills: 'treachery' });
const SONA = invented('Invented Sona', { icons: '[Stf]', species: "Son'a" });
const HONOR = invented('Invented Honor', { affiliation: 'non-aligned', icons: '[Stf]', skills: 'honor' });
const VORTA = invented('Invented Vorta', { affiliation: 'dominion', icons: '[Stf]', species: 'Vorta' });
const JEMHADAR = invented('Invented Jemhadar', { affiliation: 'dominion', icons: '[Stf]', species: "Jem'Hadar", unique: 'y' });
const JEMHADAR_COMMON = invented('Invented Jemhadar Common', { affiliation: 'dominion', icons: '[Stf]', species: "Jem'Hadar" });
const E_PERSONNEL = invented('Invented Exile', { icons: '[E]' });
const KIT = { ...rowNamed('Engineering Kit') };
const PISTOL = { ...rowNamed('Bajoran Phaser Pistol') };

// The revealed dilemma with `crew` at the end of the attempting crew, the last of them its subject, and `hand` after
// the fixture's hand. The fixture crew's own personnel are moved to the away team at the first mission, another group,
// so the crew is `crew` alone.
const deal = (model: unknown, crew: object[], hand: object[]): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand, core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const invented = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !invented.has(c.card!.originalName!))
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
// The personnel `name` of the crew moved to the away team at the first mission (Moab IV, a planet), another group.
const elsewhere = (s: GameState, name: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'move', id: crewId(s, name), to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
});
const withStopped = (s: GameState, id: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'setStopped', ids: [id], stopped: true }),
});
// The revealed dilemma with the printed cost `cost`.
const withDilemmaCost = (s: GameState, cost: number): GameState => {
  const [top, ...rest] = s.table.dilemmaStack;
  return { ...s, table: { ...s.table, dilemmaStack: [{ ...top, card: { ...top.card!, cost: String(cost) } }, ...rest] } };
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;
const lastLog = (s: GameState) => logEntryText(s.log[s.log.length - 1]);
const lastEvents = (s: GameState) => gameEventsOf(s.log[s.log.length - 1], s.table);

describe('the definitions (#2617)', () => {
  it.each([
    [
      BRUTAL,
      'When any number of your [AU] personnel facing a dilemma are about to be killed, destroy a non-Hand Weapon equipment present to prevent that. Those personnel are stopped instead.',
      { preventsEach: true, instead: 'stop', useCost: [{ kind: 'destroy', of: { kind: 'commanded', present: true } }] },
    ],
    [
      DEAR,
      'When a [DS9] personnel you command is about to be killed by a dilemma that costs 3 or more, discard an [E] personnel from hand to prevent that.',
      { preventsOne: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1 } }] },
    ],
    [
      IMMORAL,
      "When one of your [E] Treachery personnel or Son'a is about to be killed by a dilemma, kill one of your [NA] Honor personnel on a planet to stop them instead.",
      { preventsOne: true, instead: 'stop', useCost: [{ kind: 'kill', of: { kind: 'yourPersonnel', onPlanet: true } }] },
    ],
    [
      EMPATHIC,
      'When your personnel is about to be killed, if your Telepathy personnel is present, stop both personnel to prevent that.',
      {
        preventsOne: true,
        instead: 'stop',
        insteadIsCost: true,
        useCost: [{ kind: 'stop', of: { kind: 'yourPersonnel', presentWithSubject: true } }],
      },
    ],
    [
      TWIST,
      'When your [Rom] personnel is about to be killed, randomly select another of your personnel present to be killed instead.',
      { preventsOne: true, instead: 'killRandomPresent', useCost: [] },
    ],
    [
      ORDER,
      "When your Founder or Vorta is about to be killed, kill your unique Jem'Hadar present with him or her to prevent that.",
      { preventsOne: true, useCost: [{ kind: 'kill', of: { kind: 'yourPersonnel', presentWithSubject: true } }] },
    ],
  ])('%s: an optional prevent from the hand of a pending kill', (title, text, row) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title)[0]).toMatchObject({ source: 'hand', may: true, event: { kind: 'aboutTo', byDilemma: true }, ...row });
  });
});

describe('Brutal Experiments (#2617)', () => {
  const crew = [KIT, COMMON, ALTERNATE, ALTERNATE_2];

  it('destroys the equipment present, prevents the kill of every [AU] personnel of the action, and stops them instead', () => {
    const s = deal(killsTwo.models[0], crew, handOf(BRUTAL));
    const [kit, a, b, card] = [
      crewId(s, KIT.originalName),
      crewId(s, ALTERNATE.originalName),
      crewId(s, ALTERNATE_2.originalName),
      idOf(s.table.hand, BRUTAL),
    ];
    const offer = offerOf(s, BRUTAL)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'kill' });
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(step.cards.map((c) => c.id)).toEqual([kit]);
    const used = take(s, BRUTAL, { ids: [kit] });
    expect(zoneOf(used, kit)).toBe('discard');
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [a, b], instead: 'stop' })]);
    const done = pressAll(used);
    for (const id of [a, b]) {
      expect(zoneOf(done, id)).not.toBe('discard');
      expect(stoppedOf(done, id)).toBe(true);
    }
  });

  it('is not offered on a stop, for a personnel who is not [AU], with no equipment present, or with only a Hand Weapon', () => {
    expect(offerOf(deal(stops.models[0], crew, handOf(BRUTAL)), BRUTAL)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [KIT, ALTERNATE, COMMON], handOf(BRUTAL)), BRUTAL)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON, ALTERNATE], handOf(BRUTAL)), BRUTAL)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [PISTOL, COMMON, ALTERNATE], handOf(BRUTAL)), BRUTAL)).toBeUndefined();
  });
});

describe('Dear Friends (#2617)', () => {
  const at3 = (model: unknown, crew: object[], hand: object[]) => withDilemmaCost(deal(model, crew, hand), 3);

  it('discards an [E] personnel from the hand and prevents the kill of a [DS9] personnel by a dilemma of cost 3', () => {
    const s = at3(kills.models[0], [COMMON, DS9], [...handOf(DEAR), E_PERSONNEL]);
    const [subject, exile, card] = [crewId(s, DS9.originalName), idOf(s.table.hand, E_PERSONNEL.originalName), idOf(s.table.hand, DEAR)];
    expect(offerOf(s, DEAR)!.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: subject }], dilemmaCost: 3 });
    const used = take(s, DEAR, { ids: [exile] });
    expect(zoneOf(used, exile)).toBe('discard');
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('is not offered by a dilemma that costs less than 3, on a stop, for a non-[DS9] personnel, or with no [E] personnel in hand', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, DS9], [...handOf(DEAR), E_PERSONNEL]), DEAR)).toBeUndefined();
    expect(offerOf(at3(stops.models[0], [COMMON, DS9], [...handOf(DEAR), E_PERSONNEL]), DEAR)).toBeUndefined();
    expect(offerOf(at3(kills.models[0], [DS9, COMMON], [...handOf(DEAR), E_PERSONNEL]), DEAR)).toBeUndefined();
    expect(offerOf(at3(kills.models[0], [COMMON, DS9], [...handOf(DEAR), COMMON]), DEAR)).toBeUndefined();
  });
});

describe('Immoral Choice (#2617)', () => {
  // The [NA] Honor personnel in the away team at Moab IV, a planet.
  const onPlanet = (subject: object) => elsewhere(deal(kills.models[0], [HONOR, subject], handOf(IMMORAL)), HONOR.originalName);

  it.each([
    ['an [E] Treachery personnel', TRAITOR],
    ["a Son'a", SONA],
  ])('kills the [NA] Honor personnel on a planet and stops %s instead', (_, subject) => {
    const s = onPlanet(subject);
    const [target, honor, card] = [
      crewId(s, subject.originalName),
      idOf(s.table.missions[0].awayTeam, HONOR.originalName),
      idOf(s.table.hand, IMMORAL),
    ];
    const offer = offerOf(s, IMMORAL)!;
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(step.cards.map((c) => c.id)).toEqual([honor]);
    const used = take(s, IMMORAL, { ids: [honor] });
    expect(zoneOf(used, honor)).toBe('discard');
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [target], instead: 'stop' })]);
    expect(lastEvents(used)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'killed', byDilemma: false })]));
    const done = pressAll(used);
    expect(zoneOf(done, target)).not.toBe('discard');
    expect(stoppedOf(done, target)).toBe(true);
  });

  it('is not offered with the Honor personnel aboard a ship, on a stop, or for another personnel', () => {
    expect(offerOf(deal(kills.models[0], [HONOR, TRAITOR], handOf(IMMORAL)), IMMORAL)).toBeUndefined();
    expect(offerOf(elsewhere(deal(stops.models[0], [HONOR, TRAITOR], handOf(IMMORAL)), HONOR.originalName), IMMORAL)).toBeUndefined();
    expect(offerOf(onPlanet(COMMON), IMMORAL)).toBeUndefined();
  });
});

describe('Empathic Touch (#2617)', () => {
  it('stops the Telepathy personnel present and the personnel about to be killed, and prevents the kill', () => {
    const s = deal(kills.models[0], [TELEPATH, COMMON], handOf(EMPATHIC));
    const [subject, telepath, card] = [crewId(s, COMMON.originalName), crewId(s, TELEPATH.originalName), idOf(s.table.hand, EMPATHIC)];
    const used = take(s, EMPATHIC, { ids: [telepath] });
    expect(stoppedOf(used, telepath)).toBe(true);
    expect(stoppedOf(used, subject)).toBe(true);
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' })]);
    expect(lastLog(used)).toContain(`stopped ${TELEPATH.originalName} and ${COMMON.originalName}`);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
  });

  it('is not offered on a stop, with no Telepathy personnel present, or with the Telepathy personnel stopped or the subject', () => {
    expect(offerOf(deal(stops.models[0], [TELEPATH, COMMON], handOf(EMPATHIC)), EMPATHIC)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON, COMMON], handOf(EMPATHIC)), EMPATHIC)).toBeUndefined();
    const s = deal(kills.models[0], [TELEPATH, COMMON], handOf(EMPATHIC));
    expect(offerOf(elsewhere(s, TELEPATH.originalName), EMPATHIC)).toBeUndefined();
    expect(offerOf(withStopped(s, crewId(s, TELEPATH.originalName)), EMPATHIC)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON, TELEPATH], handOf(EMPATHIC)), EMPATHIC)).toBeUndefined();
  });
});

describe('Twist of Fate (#2617)', () => {
  it('kills another personnel present at random instead, by the card, and the [Rom] personnel stays', () => {
    const s = deal(kills.models[0], [COMMON, ROMULAN], handOf(TWIST));
    const [subject, other, card] = [crewId(s, ROMULAN.originalName), crewId(s, COMMON.originalName), idOf(s.table.hand, TWIST)];
    expect(triggerUseNeedsPick(offerOf(s, TWIST)!, s.table)).toBe(false);
    const used = take(s, TWIST);
    expect(zoneOf(used, other)).toBe('discard');
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'killRandomPresent' })]);
    expect(lastLog(used)).toContain(`${COMMON.originalName} killed instead`);
    expect(lastEvents(used)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'killed', byDilemma: false, cards: [expect.objectContaining({ id: other })] }),
      ]),
    );
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('kills exactly one of the personnel present, never the [Rom] personnel, and needs a fair roll', () => {
    const s = deal(kills.models[0], [COMMON, DS9, ROMULAN], handOf(TWIST));
    const subject = crewId(s, ROMULAN.originalName);
    const others = [crewId(s, COMMON.originalName), crewId(s, DS9.originalName)];
    const used = take(s, TWIST);
    expect(others.filter((id) => zoneOf(used, id) === 'discard')).toHaveLength(1);
    expect(zoneOf(used, subject)).not.toBe('discard');
    const target = offerOf(s, TWIST)!.target;
    expect(gameReducer(s, { type: 'useTrigger', target })).toBe(s);
    expect(gameReducer(s, { type: 'useTrigger', target, insteadId: subject })).toBe(s);
  });

  it('is not offered on a stop, for a non-[Rom] personnel, or with no other personnel present', () => {
    expect(offerOf(deal(stops.models[0], [COMMON, ROMULAN], handOf(TWIST)), TWIST)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [ROMULAN, COMMON], handOf(TWIST)), TWIST)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [ROMULAN], handOf(TWIST)), TWIST)).toBeUndefined();
    const s = deal(kills.models[0], [COMMON, ROMULAN], handOf(TWIST));
    expect(offerOf(withStopped(s, crewId(s, COMMON.originalName)), TWIST)).toBeUndefined();
  });
});

describe('The Order of Things (#2617)', () => {
  it("kills the unique Jem'Hadar present and prevents the kill of the Vorta", () => {
    const s = deal(kills.models[0], [JEMHADAR, VORTA], handOf(ORDER));
    const [subject, jem, card] = [crewId(s, VORTA.originalName), crewId(s, JEMHADAR.originalName), idOf(s.table.hand, ORDER)];
    const offer = offerOf(s, ORDER)!;
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(step.cards.map((c) => c.id)).toEqual([jem]);
    const used = take(s, ORDER, { ids: [jem] });
    expect(zoneOf(used, jem)).toBe('discard');
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it("is not offered on a stop, for another personnel, or with no unique Jem'Hadar present", () => {
    expect(offerOf(deal(stops.models[0], [JEMHADAR, VORTA], handOf(ORDER)), ORDER)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [JEMHADAR, COMMON], handOf(ORDER)), ORDER)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [JEMHADAR_COMMON, VORTA], handOf(ORDER)), ORDER)).toBeUndefined();
    const s = deal(kills.models[0], [JEMHADAR, VORTA], handOf(ORDER));
    expect(offerOf(elsewhere(s, JEMHADAR.originalName), ORDER)).toBeUndefined();
    expect(offerOf(withStopped(s, crewId(s, JEMHADAR.originalName)), ORDER)).toBeUndefined();
  });
});
