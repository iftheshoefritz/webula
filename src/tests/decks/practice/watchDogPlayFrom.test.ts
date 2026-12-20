// Issue #2517 (part 2 of #2433): Watch Dog, "While your personnel is facing a dilemma, you may play interrupts on this
// event as if they were in hand." A `playFrom` permission row of the core card opens the interrupts placed on it while
// the `facingDilemma` span holds (`asIfInHandOf`); the orders, the trigger offers and the attempt abilities of an
// interrupt read that source in place of the hand, and a use plays the card from on Watch Dog to the discard pile.
// Glossary › play and place (p. 18): "If a card you place on an event comes from anywhere under a player's command, it
// remains under that player's command". Types of Cards › Interrupt (p. 5): "An interrupt is a card representing an
// important occurrence, which you destroy (place in your discard pile) after you play it."
//
// Standard Punishment, Adapt, Old Feelings and Watch Dog are real cards; the personnel, missions and other events are
// invented, but for the page's `?fixture=bot-responses`.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderCardsOf } from '../../../app/decks/practice/orders';
import { asIfInHandOf, playedFromOf } from '../../../app/decks/practice/playFrom';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { modifierRowsOf } from '../../../lib/modifiers';
import {
  BOT_INTERRUPT_PREVENTS_CREW,
  BOT_INTERRUPTS_CREW,
  BOT_REPLACE_CREW,
  BOT_RESPONSES_CREW,
  BOT_STOP_PREVENTS_CORE,
  BOT_STOP_PREVENTS_CREW,
  BOT_WATCH_DOG_CORE,
  PRACTICE_BOT_INTERRUPT_PREVENTS_TSV,
  PRACTICE_BOT_INTERRUPTS_TSV,
  PRACTICE_BOT_REPLACE_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  PRACTICE_BOT_STOP_PREVENTS_TSV,
  PRACTICE_BOT_WATCH_DOG_TSV,
  SECURITY_DRILLS_TITLE,
} from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CLAUSE = 'While your personnel is facing a dilemma, you may play interrupts on this event as if they were in hand.';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string) =>
  card(id, {
    type: 'personnel',
    name: `crewman ${id}`,
    originalName: `Crewman ${id}`,
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: '',
    icons,
  });
const interrupt = (id: string, title: string) => card(id, { type: 'interrupt', name: title.toLowerCase(), originalName: title });
const watchDog = (placedOn: CardInstance[]) =>
  card('dog', { type: 'event', name: 'watch dog', originalName: 'Watch Dog' }, placedOn.length ? { placedOn } : {});
const otherEvent = (placedOn: CardInstance[]) =>
  card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' }, placedOn.length ? { placedOn } : {});
const dilemma = (id: string, face: 'up' | 'down') =>
  card(id, { type: 'dilemma', name: `snare ${id}`, originalName: `Snare ${id}`, dilemmatype: 'p', gametext: '' }, { face });

/**
 * A planet attempt by hand at mission 0, in the facing with the top dilemma revealed (3.h); `stack: 'down'` before the
 * reveal, `stack: 'empty'` once the stack is empty (5.a); `attempt: false` with no attempt at all.
 */
function table(o: { hand?: CardInstance[]; core: CardInstance[]; stack?: 'up' | 'down' | 'empty'; attempt?: false }): TableState {
  const team = [person('p1', '[AU][Pa]')];
  return {
    ...initialTableState,
    segment: 'orders',
    hand: o.hand ?? [],
    core: o.core,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? card('m0', { type: 'mission', name: 'far rock', originalName: 'Far Rock', missiontype: 'p', quadrant: 'a', points: '35' })
          : null,
      ships: [],
      awayTeam: i === 0 ? team : [],
      underMission: [],
    })),
    dilemmaStack: o.stack === 'empty' ? [] : [dilemma('d1', o.stack === 'down' ? 'down' : 'up'), dilemma('d2', 'down')],
    ...(o.attempt === false
      ? {}
      : { attempt: { missionIndex: 0, personnel: 1, subtract: 0, draw: 2, spend: 2, phase: 'face' as const, drawn: 2 } }),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offersOf = (game: GameState, id: string) => attemptAbilitiesOf(game).filter((o) => o.id === id);
const ids = (cards: CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

describe('the definition (#2517)', () => {
  it("is a `playFrom` permission row of Watch Dog's, from the core onto the cards placed on it, opened while facing a dilemma", () => {
    const ability = cardDefinitionOf('Watch Dog')!.abilities.find((a) => a.clause === CLAUSE)!;
    expect(ability.opens).toEqual({ while: 'inChange', during: 'facingDilemma' });
    const [row] = modifierRowsOf('watch dog').filter((r) => r.changes.playFrom);
    expect([row.source, row.target, row.changes]).toEqual(['core', 'placedOn', { playFrom: 'allow' }]);
  });
});

describe('Standard Punishment on Watch Dog, an attempt ability of the hand (#2517)', () => {
  const sp = () => interrupt('sp', 'Standard Punishment');

  it('is offered while a dilemma is faced, and not before the reveal, once the stack is empty, or on another event', () => {
    expect(offersOf(initialGameState(table({ core: [watchDog([sp()])] })), 'sp').map((o) => o.targetId)).toEqual(['sp']);
    expect(offersOf(initialGameState(table({ core: [watchDog([sp()])], stack: 'down' })), 'sp')).toEqual([]);
    // 5.a: the hand's copy is offered (`attemptingInterrupts.test.ts`), but the facing span no longer holds.
    expect(offersOf(initialGameState(table({ core: [watchDog([sp()])], stack: 'empty' })), 'sp')).toEqual([]);
    expect(offersOf(initialGameState(table({ core: [otherEvent([sp()])] })), 'sp')).toEqual([]);
  });

  it("plays it from Watch Dog's placedOn to the discard pile, and the log names Watch Dog, in one undo", () => {
    const start = initialGameState(table({ core: [watchDog([sp()])] }));
    const s = send(start, { type: 'useAttemptAbility', id: 'sp', index: 0, targetId: 'sp' });
    expect(ids(s.table.core[0].placedOn)).toEqual([]);
    expect(ids(s.table.discard)).toEqual(['sp']);
    expect(s.table.hand).toEqual([]);
    expect(logEntryText(s.log.at(-1)!)).toBe(
      'Standard Punishment: played it from on Watch Dog, made Crewman p1 attributes +1 until the end of this mission attempt',
    );
    expect(ids(send(s, { type: 'undo' } as GameAction).table.core[0].placedOn)).toEqual(['sp']);
  });

  it('offers the copy of the hand first, and its use plays that copy from the hand', () => {
    const start = initialGameState(table({ hand: [interrupt('sp2', 'Standard Punishment')], core: [watchDog([sp()])] }));
    expect(attemptAbilitiesOf(start).map((o) => o.id)).toEqual(['sp2']);
    const s = send(start, { type: 'useAttemptAbility', id: 'sp2', index: 0, targetId: 'sp2' });
    expect(ids(s.table.core[0].placedOn)).toEqual(['sp']);
    expect(logEntryText(s.log.at(-1)!)).toMatch(/^Standard Punishment: played it, /);
  });
});

describe('the hand stays the hand (#2517)', () => {
  it('opens the interrupts on Watch Dog beside the hand, never into it, and only while a dilemma is faced', () => {
    const t = table({
      hand: [interrupt('h1', 'Invented Interrupt')],
      core: [watchDog([interrupt('i1', 'Old Feelings'), person('pp', '')])],
    });
    expect(asIfInHandOf(t).map((c) => [c.instance.id, c.on?.id])).toEqual([
      ['h1', undefined],
      ['i1', 'dog'],
    ]);
    expect(ids(t.hand)).toEqual(['h1']);
    expect(playedFromOf(t, 'i1')).toMatchObject({ from: 'on', hostName: 'Watch Dog' });
    expect(playedFromOf(t, 'pp')).toBeNull();
    expect(asIfInHandOf(table({ core: [watchDog([interrupt('i1', 'Old Feelings')])], stack: 'down' })).map((c) => c.instance.id)).toEqual(
      [],
    );
  });

  it("offers an interrupt's order from Watch Dog only while the span holds, so never in the orders segment's offers", () => {
    const order = (t: TableState) => orderCardsOf(t).filter((o) => o.instance.id === 'i1');
    expect(order(table({ core: [watchDog([interrupt('i1', 'Old Feelings')])] }))).toHaveLength(1);
    expect(order(table({ core: [watchDog([interrupt('i1', 'Old Feelings')])], attempt: false }))).toEqual([]);
  });
});

// The page's `?fixture=bot-responses`, with every card it adds, and the flip of the revealed Command Decisions.
const dealResponses = (): GameState => {
  const tsv = [
    PRACTICE_BOT_RESPONSES_TSV,
    PRACTICE_BOT_INTERRUPTS_TSV,
    PRACTICE_BOT_REPLACE_TSV,
    PRACTICE_BOT_INTERRUPT_PREVENTS_TSV,
    PRACTICE_BOT_STOP_PREVENTS_TSV,
    PRACTICE_BOT_WATCH_DOG_TSV,
  ].join('\n');
  const rows = extractDrawDeck(deckFromTsv(tsv, cardData));
  const crewNames = [
    ...BOT_RESPONSES_CREW,
    ...BOT_INTERRUPTS_CREW,
    ...BOT_REPLACE_CREW,
    ...BOT_INTERRUPT_PREVENTS_CREW,
    ...BOT_STOP_PREVENTS_CREW,
  ];
  const coreNames = [SECURITY_DRILLS_TITLE, ...BOT_STOP_PREVENTS_CORE, ...BOT_WATCH_DOG_CORE];
  const crew = rows.filter((r: any) => crewNames.includes(r.originalName));
  const core = rows.filter((r: any) => coreNames.includes(r.originalName));
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r) && r.originalName !== 'Acclimation Drone');
  const { table: dealt } = dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand });
  const flip = {
    kind: 'flip',
    cards: [{ name: dealt.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: dealt.turn,
    segment: dealt.segment,
  } as never;
  return { ...initialGameState(dealt), log: [flip] };
};

// Adapt moved from the hand onto Watch Dog, as a hold on `on-<id>` places it.
const adaptOnWatchDog = (s: GameState, host = 'Watch Dog'): { game: GameState; adapt: string } => {
  const adapt = s.table.hand.find((c) => c.card?.originalName === 'Adapt')!;
  const dog = s.table.core.find((c) => c.card?.originalName === host)!;
  const game = {
    ...s,
    table: {
      ...s.table,
      hand: s.table.hand.filter((c) => c.id !== adapt.id),
      core: s.table.core.map((c) => (c.id === dog.id ? { ...c, placedOn: [adapt] } : c)),
    },
  };
  return { game, adapt: adapt.id };
};

describe('Adapt on Watch Dog, a trigger row of the hand, on ?fixture=bot-responses (#2517)', () => {
  it('deals Watch Dog at the end of the core', () => {
    expect(dealResponses().table.core.at(-1)?.card?.originalName).toBe('Watch Dog');
  });

  it('is offered from on Watch Dog at the reveal, and its use plays it from there to the discard pile', () => {
    const { game, adapt } = adaptOnWatchDog(dealResponses());
    const offer = triggerWindowOf(game)?.offers.find((o) => o.name === 'Adapt');
    expect(offer?.source?.id).toBe(adapt);
    const used = gameReducer(game, { type: 'useTrigger', target: offer!.target });
    expect(findInstanceAnywhere(used.table, adapt)?.zone).toBe('discard');
    expect(used.table.core.at(-1)?.placedOn ?? []).toEqual([]);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/discarded Adapt \(played from on Watch Dog\)$/);
  });

  it('is not offered from on another event', () => {
    const { game } = adaptOnWatchDog(dealResponses(), SECURITY_DRILLS_TITLE);
    expect(triggerWindowOf(game)?.offers.find((o) => o.name === 'Adapt')).toBeUndefined();
  });
});
