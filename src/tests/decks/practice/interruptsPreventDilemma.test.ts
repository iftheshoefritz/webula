// Issue #2397 (batch 1 of #2361): the interrupts that prevent a dilemma, or its stop, while your personnel face it.
//
// Bridge Officer's Test: "When your personnel with 2 Leadership is facing a dilemma and that dilemma is about to stop all
// of your personnel, the opponent on your left chooses a personnel present. Kill that personnel to prevent and overcome
// that dilemma."
// Adapt: "When your [Bor] personnel is facing a dilemma, if a copy of that dilemma is overcome at a mission you command,
// prevent and overcome that dilemma."
// Relentless: "When your Honor Klingon is about to be stopped by a dilemma, discard an interrupt from hand to prevent
// that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. If a
// card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken. …
// All interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15)
// "A dilemma being placed beneath a mission for any reason is being overcome. Each dilemma beneath a mission is an
// overcome dilemma." (Glossary › dilemmas, p. 17)
//
// Telepathic Deception: "Unless you have Biology, Exobiology, and Security or Telepathy and Cunning>28, all your personnel
// are stopped and this dilemma returns to its owner's dilemma pile." The crew at Bilana System has no Biology.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { cardDisplayName } from '../../../lib/cardCount';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { revealedPreventionOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import {
  BOT_INTERRUPT_PREVENTS_CREW,
  BOT_INTERRUPTS_CREW,
  BOT_REPLACE_CREW,
  BOT_RESPONSES_CREW,
  PRACTICE_BOT_INTERRUPT_PREVENTS_TSV,
  PRACTICE_BOT_INTERRUPTS_TSV,
  PRACTICE_BOT_REPLACE_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  SECURITY_DRILLS_TITLE,
} from '../../../lib/practiceDeck';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { pileActionsText } from '../../../lib/dilemmaBot/pile/resolve';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BOT = "Bridge Officer's Test";
const ADAPT = 'Adapt';
const RELENTLESS = 'Relentless';
const MARTOK = 'Martok Soldier of the Empire';
const BOT_TEXT =
  'When your personnel with 2 Leadership is facing a dilemma and that dilemma is about to stop all of your personnel, the opponent on your left chooses a personnel present. Kill that personnel to prevent and overcome that dilemma.';
const ADAPT_TEXT =
  'When your [Bor] personnel is facing a dilemma, if a copy of that dilemma is overcome at a mission you command, prevent and overcome that dilemma.';
const RELENTLESS_TEXT = 'When your Honor Klingon is about to be stopped by a dilemma, discard an interrupt from hand to prevent that.';
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;

// Telepathic Deception revealed at Bilana System, Martok at the end of the crew, and `hand` at the end of the hand.
const dealDeception = (hand: string[], crew: string[] = [MARTOK]): GameState =>
  withFlip(dealRevealFixtureWithDeck(DECEPTION, true, { crew: crew.map(rowNamed), hand: hand.map(rowNamed) }).table);

// The page's `?fixture=bot-responses`, with every card it adds.
const dealResponses = (): GameState => {
  const tsv = [PRACTICE_BOT_RESPONSES_TSV, PRACTICE_BOT_INTERRUPTS_TSV, PRACTICE_BOT_REPLACE_TSV, PRACTICE_BOT_INTERRUPT_PREVENTS_TSV].join(
    '\n',
  );
  const rows = extractDrawDeck(deckFromTsv(tsv, cardData));
  const crewNames = [...BOT_RESPONSES_CREW, ...BOT_INTERRUPTS_CREW, ...BOT_REPLACE_CREW, ...BOT_INTERRUPT_PREVENTS_CREW];
  const crew = rows.filter((r: any) => crewNames.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r) && r.originalName !== 'Acclimation Drone');
  return withFlip(dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand }).table);
};

describe('the definitions (#2397)', () => {
  it.each([
    [BOT, BOT_TEXT, { when: 'dilemma.action' }],
    [ADAPT, ADAPT_TEXT, { when: 'dilemma.revealed' }],
    [RELENTLESS, RELENTLESS_TEXT, { when: 'dilemma.action' }],
  ])('%s: an optional "prevent" response from the hand', (title, text, opens) => {
    const [ability] = cardDefinitionOf(title)!.abilities;
    expect(ability).toMatchObject({ clause: text, is: 'action', opens, response: 'prevent' });
    expect(ability.mandatory).toBeUndefined();
    expect(triggerRowsOf(title)[0]).toMatchObject({ source: 'hand', may: true, steps: [] });
  });

  it('their rows name their costs and what they prevent', () => {
    expect(triggerRowsOf(BOT)[0]).toMatchObject({
      useCost: [{ kind: 'kill', of: { kind: 'randomAboutToFace' } }],
      instead: 'overcome',
      event: { kind: 'aboutTo' },
    });
    expect(triggerRowsOf(RELENTLESS)[0]).toMatchObject({
      useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['interrupt'] }] } }],
      preventsOne: true,
      event: { kind: 'aboutTo' },
    });
    expect(triggerRowsOf(ADAPT)[0]).toMatchObject({ event: { kind: 'dilemmaRevealed' } });
    expect(triggerRowsOf(ADAPT)[0].useCost).toBeUndefined();
  });
});

describe("Bridge Officer's Test (#2397)", () => {
  it('is offered from the hand when the dilemma is about to stop every personnel facing it, Martok has 2 Leadership', () => {
    const s = dealDeception([BOT]);
    const offer = offerOf(s, BOT)!;
    expect(offer).toBeDefined();
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'stop' });
    const ids = offer.event.kind === 'aboutTo' ? offer.event.cards.map((c) => c.id) : [];
    expect(new Set(ids)).toEqual(
      new Set(
        crewOf(s)
          .filter((c) => c.card?.type === 'personnel' && !c.stopped)
          .map((c) => c.id),
      ),
    );
    // The bot chooses the personnel at random: no pick of the player.
    expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
  });

  it('is not offered with no personnel who has 2 Leadership', () => {
    expect(offerOf(dealDeception([BOT], []), BOT)).toBeUndefined();
  });

  it('is not offered when the stop does not take all of the personnel', () => {
    const s = dealDeception([BOT]);
    const offer = offerOf(s, BOT)!;
    const martok = named(crewOf(s), MARTOK)!.id;
    const some = {
      ...offer.event,
      cards: offer.event.kind === 'aboutTo' ? offer.event.cards.filter((c) => c.id === martok) : [],
    } as TriggerOffer['event'];
    expect(triggerRowsOf(BOT)[0].event.where!(some as never, { view: tableViewOf(s.table), source: null })).toBe(false);
  });

  it('kills one of the facing personnel at random, then the dilemma is prevented and overcome, with no stop', () => {
    const s = dealDeception([BOT]);
    const offer = offerOf(s, BOT)!;
    const bot = named(s.table.hand, BOT)!.id;
    const action = withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target }, s.log) as Extract<
      GameAction,
      { type: 'useTrigger' }
    >;
    expect(action.ids).toHaveLength(1);
    const killed = action.ids![0];
    const facing = crewOf(s)
      .filter((c) => c.card?.type === 'personnel' && !c.stopped)
      .map((c) => c.id);
    expect(facing).toContain(killed);
    const used = run(s, action);
    expect(zoneOf(used, killed)).toBe('discard');
    expect(zoneOf(used, bot)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(BOT);
    expect(revealedPreventionOf(used)?.by).toBe(BOT);
    expect(botResolveOf(used.table, undefined, [], BOT)).toMatchObject({ preview: `Prevented and overcome (${BOT})` });
    const entry = used.log.at(-1)!;
    // The log names a card by its display name, with no version suffix: the random pick may be Data Lucasian Chair *VP.
    expect(logEntryText(entry)).toBe(
      `${BOT}: killed ${cardDisplayName(findInstanceAnywhere(s.table, killed)!.instance.card)}, then prevented and overcame the dilemma, then discarded ${BOT}`,
    );
    // The kill is the verb's event, by the player.
    expect(gameEventsOf(entry, used.table)).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'killed', byDilemma: false })]),
    );
    // No more response to the prevented dilemma.
    expect(offerOf(used, BOT)).toBeUndefined();
    // The Resolve overcomes it beneath Bilana System, and stops no one.
    let r = used;
    for (let i = 0; i < 5 && !r.table.attempt?.revealSnapshot?.resolved; i++) r = run(r, botResolveStepOf(r)!.press);
    const dilemma = s.table.dilemmaStack[0].id;
    expect(r.table.missions[2].underMission.map((c) => c.id)).toContain(dilemma);
    for (const id of facing.filter((id) => id !== killed)) expect(stoppedOf(r, id)).toBe(false);
  });

  it('kills the same personnel after an undo and a redo', () => {
    const s = dealDeception([BOT]);
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, BOT)!.target });
    expect(run(used, { type: 'undo' }, { type: 'redo' }).table).toEqual(used.table);
  });
});

describe("Bridge Officer's Test between the actions of a dilemma (#2397)", () => {
  // An invented model under the real title, as `aboutToResponses.test.ts` puts one: "Kill the first personnel, then
  // stop all of the others."
  const { models, dilemma } = dilemmaList();
  dilemma(DECEPTION.title, D, 4, 'invented', (st: PlayState) => {
    const [first] = st.unstopped();
    st.kill([first]);
    st.stop(st.unstopped());
  });
  const real = REGISTRY.get(DECEPTION.title)!;
  beforeAll(() => (REGISTRY as Map<string, unknown>).set(DECEPTION.title, models[0]));
  afterAll(() => (REGISTRY as Map<string, unknown>).set(DECEPTION.title, real));

  it('keeps the kill applied before it, then overcomes the dilemma with no stop', () => {
    const s = dealDeception([BOT]);
    // The kill comes first, with no offer; the stop of all the others then offers the interrupt.
    expect(offerOf(s, BOT)).toBeUndefined();
    const killedFirst = crewOf(s).find((c) => c.card?.type === 'personnel' && !c.stopped)!.id;
    const pressed = run(s, botResolveStepOf(s)!.press);
    expect(zoneOf(pressed, killedFirst)).toBe('discard');
    const offer = offerOf(pressed, BOT)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'stop', action: 1 });
    let r = dispatch(pressed, { type: 'useTrigger', target: offer.target });
    for (let i = 0; i < 5 && !r.table.attempt?.revealSnapshot?.resolved; i++) r = run(r, botResolveStepOf(r)!.press);
    expect(r.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(r.table.missions[2].underMission.map((c) => c.id)).toContain(s.table.dilemmaStack[0].id);
    expect(crewOf(r).filter((c) => c.card?.type === 'personnel' && c.stopped)).toEqual([]);
  });
});

describe('Relentless (#2397)', () => {
  it('is offered for the stop of an Honor Klingon, and prevents his stop alone, for another interrupt of the hand', () => {
    const s = dealDeception([RELENTLESS, 'Escape']);
    const offer = offerOf(s, RELENTLESS)!;
    expect(offer).toBeDefined();
    const martok = named(crewOf(s), MARTOK)!.id;
    const relentless = named(s.table.hand, RELENTLESS)!.id;
    const escape = named(s.table.hand, 'Escape')!.id;
    // Martok alone passes: no pick of the personnel; the interrupt to discard is Escape, never Relentless itself.
    const used = run(s, { type: 'useTrigger', target: offer.target, ids: [escape] });
    expect(zoneOf(used, escape)).toBe('discard');
    expect(zoneOf(used, relentless)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'stop', ids: [martok] })]);
    expect(run(s, { type: 'useTrigger', target: offer.target, ids: [relentless] })).toBe(s);
    let r = used;
    for (let i = 0; i < 5 && !r.table.attempt?.revealSnapshot?.resolved; i++) r = run(r, botResolveStepOf(r)!.press);
    expect(stoppedOf(r, martok)).toBe(false);
    const others = crewOf(s).filter((c) => c.card?.type === 'personnel' && c.id !== martok);
    for (const c of others) expect(stoppedOf(r, c.id)).toBe(true);
  });

  it("labels a stop whose only personnel was prevented with no leading comma: Command Decisions' stop of Martok", () => {
    const text = pileActionsText([{ kind: 'stop', op: 'stop', ids: [], prevented: ['m'] }], () => MARTOK, false, 'Bilana System');
    expect(text).toBe(`${MARTOK} not stopped (prevented)`);
  });

  it('is not offered with no other interrupt in the hand, nor with no Honor Klingon', () => {
    expect(offerOf(dealDeception([RELENTLESS]), RELENTLESS)).toBeUndefined();
    expect(offerOf(dealDeception([RELENTLESS, 'Escape'], []), RELENTLESS)).toBeUndefined();
  });
});

describe('Adapt (#2397)', () => {
  it('?fixture=bot-responses: a copy of Command Decisions lies beneath Bilana System, and Adapt is offered at the reveal', () => {
    const s = dealResponses();
    const top = s.table.dilemmaStack[0];
    expect(s.table.missions[2].underMission.some((c) => c.id !== top.id && c.card?.originalName === top.card?.originalName)).toBe(true);
    expect(offerOf(s, ADAPT)?.event).toMatchObject({ kind: 'dilemmaRevealed' });
  });

  it('prevents and overcomes the dilemma, and goes to the discard pile', () => {
    const s = dealResponses();
    const adapt = named(s.table.hand, ADAPT)!.id;
    const used = run(s, { type: 'useTrigger', target: offerOf(s, ADAPT)!.target });
    expect(zoneOf(used, adapt)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(ADAPT);
    expect(revealedPreventionOf(used)?.by).toBe(ADAPT);
  });

  it('is not offered with no copy beneath a mission, nor with no [Bor] personnel facing', () => {
    const s = dealResponses();
    const top = s.table.dilemmaStack[0];
    const noCopy = {
      ...s,
      table: {
        ...s.table,
        missions: s.table.missions.map((m) => ({
          ...m,
          underMission: m.underMission.filter((c) => c.card?.originalName !== top.card?.originalName),
        })),
      },
    };
    expect(offerOf(noCopy, ADAPT)).toBeUndefined();
    const borg = BOT_REPLACE_CREW.filter((n) => n !== 'Mardel Overseer');
    const noBorg = {
      ...s,
      table: {
        ...s.table,
        missions: s.table.missions.map((m) => ({
          ...m,
          ships: m.ships.map((sh) => ({
            ...sh,
            crew: sh.crew?.map((c) => (borg.includes(c.card?.originalName) ? { ...c, stopped: true } : c)),
          })),
        })),
      },
    };
    expect(offerOf(noBorg, ADAPT)).toBeUndefined();
  });
});

describe('?fixture=bot-responses (#2397)', () => {
  it('deals Martok at the end of the crew and the three interrupts at the end of the hand', () => {
    const s = dealResponses();
    expect(crewOf(s).at(-1)?.card?.originalName).toBe(MARTOK);
    expect(s.table.hand.slice(-3).map((c) => c.card?.originalName)).toEqual([BOT, RELENTLESS, ADAPT]);
  });
});
