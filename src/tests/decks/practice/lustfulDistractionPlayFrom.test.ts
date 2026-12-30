// Issue #2518 (part 3 of #2433): Lustful Distraction, "While you have no cards in hand, you may play this interrupt from
// on your {Watch Dog}." A `playFrom` permission row of `placedOnCore` opens the card itself while it stands on a core
// card titled Watch Dog and the hand is empty (`asIfInHandOf`); its order is then offered from there, and its use plays
// it from on Watch Dog to the discard pile. "You may execute only one order at a time. This includes playing
// interrupts" (Rulebook v4, 2. Execute Orders, p. 10). Its prevent clause is an opponent's (#1758, #2440), not modelled.
//
// Lustful Distraction and Watch Dog are real cards; the personnel, mission and other events are invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { handPlayableOf } from '../../../app/decks/practice/handPlayable';
import { asIfInHandOf } from '../../../app/decks/practice/playFrom';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import {
  createCardInstances,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { cardDefinitionOf } from '../../../lib/cards';
import { modifierRowsOf } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

const CLAUSE = 'While you have no cards in hand, you may play this interrupt from on your {Watch Dog}.';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const ausf = (id: string) =>
  card(id, {
    type: 'personnel',
    name: `invented terran ${id}`,
    originalName: `Invented Terran ${id}`,
    affiliation: 'starfleet',
    icons: '[AU]',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const interrupt = (id: string, title: string) => card(id, { type: 'interrupt', name: title.toLowerCase(), originalName: title });
const event = (id: string, title: string, placedOn: CardInstance[] = []) =>
  card(id, { type: 'event', name: title.toLowerCase(), originalName: title }, placedOn.length ? { placedOn } : {});
const lustful = () => interrupt('ld', 'Lustful Distraction');

function table(o: { hand?: CardInstance[]; core: CardInstance[] }): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: o.hand ?? [],
    core: o.core,
    drawDeck: [ausf('d1')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'P', quadrant: 'A' })
          : null,
      ships: [],
      awayTeam: i === 0 ? [ausf('t1'), ausf('t2')] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (state: GameState) => availableOrdersOf(state).map((o) => [o.instance.id, o.model.index]);
const ids = (cards: readonly CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

describe('the definition (#2518)', () => {
  it('is a `playFrom` permission row of the card itself, placed on a core card titled Watch Dog, while the hand is empty', () => {
    const ability = cardDefinitionOf('Lustful Distraction')!.abilities.find((a) => a.clause === CLAUSE)!;
    expect(ability.opens).toEqual({ while: 'inChange' });
    const [row] = modifierRowsOf('lustful distraction').filter((r) => r.changes.playFrom);
    expect([row.source, row.target, row.changes, row.onTitle]).toEqual(['placedOnCore', 'self', { playFrom: 'allow' }, 'Watch Dog']);
  });
});

describe(`Lustful Distraction on Watch Dog: "${CLAUSE}"`, () => {
  const dog = (placedOn: CardInstance[]) => event('dog', 'Watch Dog', placedOn);
  const target = () => event('ce', 'Invented Core Event');

  it('is playable now where it stands, while its order is offered (#2998)', () => {
    const s = initialGameState(table({ core: [dog([lustful()]), target()] }));
    const playable = handPlayableOf({
      table: s.table,
      log: s.log,
      resolveEvents: true,
      checkRules: false,
      orderPlayableIds: new Set(availableOrdersOf(s).map((o) => o.instance.id)),
      abilityOffers: [],
      triggerWindow: null,
    });
    expect([...playable]).toEqual([['ld', { playable: true }]]);
  });

  it('offers its order from on Watch Dog while the hand is empty, outside any dilemma', () => {
    const s = initialGameState(table({ core: [dog([lustful()]), target()] }));
    expect(asIfInHandOf(s.table).map((c) => [c.instance.id, c.on?.id])).toEqual([['ld', 'dog']]);
    expect(offered(s)).toContainEqual(['ld', 0]);
  });

  it('is not offered from on Watch Dog with a card in hand', () => {
    const s = initialGameState(table({ hand: [ausf('h1')], core: [dog([lustful()]), target()] }));
    expect(asIfInHandOf(s.table).map((c) => c.instance.id)).toEqual(['h1']);
    expect(offered(s).filter(([id]) => id === 'ld')).toEqual([]);
  });

  it('is not offered from on another event, nor is another interrupt on Watch Dog opened by it', () => {
    const other = initialGameState(table({ core: [event('ev', 'Invented Event', [lustful()]), target()] }));
    expect(offered(other).filter(([id]) => id === 'ld')).toEqual([]);
    const s = initialGameState(table({ core: [dog([interrupt('x', 'Invented Interrupt')]), target()] }));
    expect(asIfInHandOf(s.table)).toEqual([]);
  });

  it('plays it from on Watch Dog: the stop cost, then the steps, and the log names Watch Dog, in one undo', () => {
    const s = initialGameState(table({ core: [dog([lustful()]), target()] }));
    const used = run(s, { type: 'useOrder', id: 'ld', order: 0, picks: [['t1'], ['t2']] });
    expect(used.table.missions[0].awayTeam.map((c) => !!c.stopped)).toEqual([true, true]);
    expect(ids(used.table.core[0].placedOn)).toEqual([]);
    // In the resolving zone while its order runs (#2595).
    expect(ids(used.table.resolving)).toEqual(['ld']);
    expect(used.table.hand).toEqual([]);
    const done = run(used, { type: 'effectStep', ids: ['ce'], order: ['ce', 'd1'] });
    expect(ids(done.table.core)).toEqual(['dog']);
    expect(ids(done.table.drawDeck)).toEqual(['ce', 'd1']);
    expect(logEntryText(done.log.at(-1)!)).toBe(
      "Used Lustful Distraction's order: stopped Invented Terran t1, stopped Invented Terran t2, placed Invented Core Event from play into the draw deck, shuffled the draw deck, discarded Lustful Distraction (played from on Watch Dog)",
    );
    expect(ids(run(done, { type: 'undo' } as GameAction).table.core[0].placedOn)).toEqual(['ld']);
  });
});

// `?fixture=watch-dog`, dealt as `useDeckLoad` deals a piles fixture: its extras leave the piles deal and go to their
// places, the card placed on Watch Dog last, and the deal's hand goes to the draw deck.
describe('`?fixture=watch-dog`', () => {
  const fixture = practiceFixtureOf('watch-dog')!;
  const deck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const extraKeys = new Set([...extras.crew, ...extras.core, ...extras.placedOnCore!].map((r: any) => r.collectorsinfo));
  const cards = extractDrawDeck(deck).filter((r: any) => !extraKeys.has(r.collectorsinfo));
  const core = createCardInstances(extras.core);
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraCrew: createCardInstances(extras.crew),
    extraCore: [...core.slice(0, -1), { ...core[core.length - 1], placedOn: createCardInstances(extras.placedOnCore!, 'up') }],
    noHand: extras.noHand,
  });

  it('deals no hand, and Lustful Distraction on Watch Dog at the end of the core, whose order it offers', () => {
    expect(dealt.hand).toEqual([]);
    const dog = dealt.core.at(-1)!;
    expect([dog.card.originalName, dog.placedOn?.map((c) => [c.card.originalName, c.face])]).toEqual([
      'Watch Dog',
      [['Lustful Distraction', 'up']],
    ]);
    const s = initialGameState({ ...dealt, segment: 'orders' });
    expect(offered(s)).toContainEqual([dog.placedOn![0].id, 0]);
  });

  // [SF] is the Starfleet affiliation of the card data, not one of its icons: the crew's two [AU] Starfleet personnel
  // pay the stop cost.
  it('pays the stop cost with the two [AU][SF] personnel of the crew', () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const crew = dealt.missions[2].ships[0].crew!.slice(-2);
    expect(crew.map((c) => [c.card.originalName, c.card.affiliation])).toEqual([
      ['Logan Black', 'starfleet'],
      ['Travis Mayweather Opportunistic Sergeant', 'starfleet'],
    ]);
    const ld = dealt.core.at(-1)!.placedOn![0].id;
    const used = run(s, { type: 'useOrder', id: ld, order: 0, picks: [[crew[0].id], [crew[1].id]] });
    expect(used.table.missions[2].ships[0].crew!.slice(-2).map((c) => !!c.stopped)).toEqual([true, true]);
    // In the resolving zone while its order runs (#2595).
    expect(ids(used.table.resolving)).toEqual([ld]);
  });
});
