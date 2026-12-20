// Issue #2499 (part A of #2474): events of the core that prevent a stop by a dilemma, on `?fixture=bot-responses`.
//
// Accumulated Knowledge: "When any number of your [SF] personnel are about to be stopped by a dilemma, you may destroy
// this event to prevent that." The owner's reading (#2474): the stop of the [SF] personnel only.
// Unyielding: "When your [Bor] personnel is about to be stopped by a dilemma, you may place a [Bor] personnel from hand
// on this event to prevent that."
// Command Decisions: "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a
// personnel to be killed."
// Telepathic Deception: "Unless you have Biology, Exobiology, and Security or Telepathy and Cunning>28, all your personnel
// are stopped and this dilemma returns to its owner's dilemma pile."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. If a
// card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { preventableSubjectsOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import {
  BOT_INTERRUPT_PREVENTS_CREW,
  BOT_INTERRUPTS_CREW,
  BOT_REPLACE_CREW,
  BOT_REPLACE_DISCARD,
  BOT_RESPONSES_CREW,
  BOT_STOP_PREVENTS_CORE,
  BOT_STOP_PREVENTS_CREW,
  PRACTICE_BOT_INTERRUPT_PREVENTS_TSV,
  PRACTICE_BOT_INTERRUPTS_TSV,
  PRACTICE_BOT_REPLACE_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  PRACTICE_BOT_STOP_PREVENTS_TSV,
  SECURITY_DRILLS_TITLE,
} from '../../../lib/practiceDeck';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const AK = 'Accumulated Knowledge';
const UNYIELDING = 'Unyielding';
const CUNNINGHAM = 'Cunningham Assigned to the Galley';
const QUEEN = 'Borg Queen Guardian of the Hive';
const REQUISITIONS = 'Requisitions Drone';
const AK_TEXT = 'When any number of your [SF] personnel are about to be stopped by a dilemma, you may destroy this event to prevent that.';
const UNYIELDING_TEXT =
  'When your [Bor] personnel is about to be stopped by a dilemma, you may place a [Bor] personnel from hand on this event to prevent that.';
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
const choose = (s: GameState, id: string): GameState => run(s, botResolveStepOf(s, [id])!.press);
const resolveAll = (s: GameState): GameState => {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved; i++) r = run(r, botResolveStepOf(r)!.press);
  return r;
};

// The page's `?fixture=bot-responses`, with every card it adds.
const dealResponses = (): GameState => {
  const tsv = [
    PRACTICE_BOT_RESPONSES_TSV,
    PRACTICE_BOT_INTERRUPTS_TSV,
    PRACTICE_BOT_REPLACE_TSV,
    PRACTICE_BOT_INTERRUPT_PREVENTS_TSV,
    PRACTICE_BOT_STOP_PREVENTS_TSV,
  ].join('\n');
  const rows = extractDrawDeck(deckFromTsv(tsv, cardData));
  const crewNames = [
    ...BOT_RESPONSES_CREW,
    ...BOT_INTERRUPTS_CREW,
    ...BOT_REPLACE_CREW,
    ...BOT_INTERRUPT_PREVENTS_CREW,
    ...BOT_STOP_PREVENTS_CREW,
  ];
  const crew = rows.filter((r: any) => crewNames.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE || BOT_STOP_PREVENTS_CORE.includes(r.originalName));
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r) && !BOT_REPLACE_DISCARD.includes(r.originalName));
  return withFlip(dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand }).table);
};

// Telepathic Deception revealed at Bilana System, `crew` at the end of the crew, `core` in the core: it stops them all.
const dealDeception = (crew: string[], core: string[]): GameState =>
  withFlip(dealRevealFixtureWithDeck(DECEPTION, true, { crew: crew.map(rowNamed), core: core.map(rowNamed), hand: [] }).table);

describe('the definitions (#2499)', () => {
  it.each([
    [AK, AK_TEXT],
    [UNYIELDING, UNYIELDING_TEXT],
  ])('%s: an optional "prevent" response of the core on a stop by a dilemma', (title, text) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title)[0]).toMatchObject({ source: 'core', may: true, steps: [], event: { kind: 'aboutTo', byDilemma: true } });
  });

  it('name their costs and what they prevent', () => {
    expect(triggerRowsOf(AK)[0]).toMatchObject({ useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }], preventsEach: true });
    expect(triggerRowsOf(UNYIELDING)[0]).toMatchObject({
      useCost: [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], affiliations: ['borg'] }] },
          to: { kind: 'onThis' },
        },
      ],
      preventsOne: true,
    });
    // The VP printing shares the title.
    expect(cardDefinitionOf('Unyielding *VP')).toBe(cardDefinitionOf(UNYIELDING));
  });
});

describe('Accumulated Knowledge (#2499)', () => {
  it('is offered from the core before the stop of a [SF] personnel, and not of another', () => {
    const s = dealResponses();
    const chosen = choose(s, named(crewOf(s), CUNNINGHAM)!.id);
    const offer = offerOf(chosen, AK)!;
    expect(offer.source?.id).toBe(named(s.table.core, AK)!.id);
    expect(triggerUseNeedsPick(offer, chosen.table)).toBe(false);
    expect(offerOf(chosen, UNYIELDING)).toBeUndefined();
    expect(offerOf(choose(s, named(crewOf(s), 'Relam')!.id), AK)).toBeUndefined();
  });

  it('destroys itself and prevents the stop', () => {
    const s = dealResponses();
    const cunningham = named(crewOf(s), CUNNINGHAM)!.id;
    const chosen = choose(s, cunningham);
    const used = dispatch(chosen, { type: 'useTrigger', target: offerOf(chosen, AK)!.target });
    expect(zoneOf(used, named(s.table.core, AK)!.id)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [cunningham] }]);
    expect(stoppedOf(resolveAll(used), cunningham)).toBe(false);
  });

  it('in a mixed group, prevents the stop of the [SF] personnel only; the others are stopped', () => {
    const s = dealDeception([CUNNINGHAM], [AK]);
    const offer = offerOf(s, AK)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'stop' });
    const cunningham = named(crewOf(s), CUNNINGHAM)!.id;
    const all = offer.event.kind === 'aboutTo' ? offer.event.cards.map((c) => c.id!) : [];
    const others = all.filter((id) => id !== cunningham);
    expect(others.length).toBeGreaterThan(0);
    expect(preventableSubjectsOf(offer, s.table)).toEqual([cunningham]);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'stop', ids: [cunningham] })]);
    const r = resolveAll(used);
    expect(stoppedOf(r, cunningham)).toBe(false);
    for (const id of others) expect(stoppedOf(r, id)).toBe(true);
    expect(zoneOf(r, named(s.table.core, AK)!.id)).toBe('discard');
  });

  it('is undone whole', () => {
    const s = dealResponses();
    const chosen = choose(s, named(crewOf(s), CUNNINGHAM)!.id);
    const used = dispatch(chosen, { type: 'useTrigger', target: offerOf(chosen, AK)!.target });
    expect(run(used, { type: 'undo' } as GameAction).table).toEqual(chosen.table);
  });
});

describe('Unyielding (#2499)', () => {
  it('is offered from the core before the stop of a [Bor] personnel, and not of another', () => {
    const s = dealResponses();
    const chosen = choose(s, named(crewOf(s), QUEEN)!.id);
    const offer = offerOf(chosen, UNYIELDING)!;
    expect(offer.source?.id).toBe(named(s.table.core, UNYIELDING)!.id);
    expect(offerOf(chosen, AK)).toBeUndefined();
    expect(offerOf(choose(s, named(crewOf(s), CUNNINGHAM)!.id), UNYIELDING)).toBeUndefined();
  });

  it('is not offered with no [Bor] personnel in hand', () => {
    const s = dealResponses();
    const drone = named(s.table.hand, REQUISITIONS)!.id;
    const short = { ...s, table: { ...s.table, hand: s.table.hand.filter((c) => c.id !== drone) } };
    expect(offerOf(choose(short, named(crewOf(short), QUEEN)!.id), UNYIELDING)).toBeUndefined();
  });

  it('places the [Bor] personnel of the hand on the event and prevents the stop', () => {
    const s = dealResponses();
    const queen = named(crewOf(s), QUEEN)!.id;
    const drone = named(s.table.hand, REQUISITIONS)!.id;
    const unyielding = named(s.table.core, UNYIELDING)!.id;
    const chosen = choose(s, queen);
    const used = dispatch(chosen, { type: 'useTrigger', target: offerOf(chosen, UNYIELDING)!.target, ids: [drone] });
    expect(named(used.table.hand, REQUISITIONS)).toBeUndefined();
    expect(named(used.table.core, UNYIELDING)!.placedOn?.map((c) => c.id)).toEqual([drone]);
    expect(zoneOf(used, unyielding)).toBe('core');
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [queen] }]);
    expect(stoppedOf(resolveAll(used), queen)).toBe(false);
    expect(run(used, { type: 'undo' } as GameAction).table).toEqual(chosen.table);
  });
});
