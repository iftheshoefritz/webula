// Issue #2618 (batch 11b of #2361): the two interrupts of the hand that need {U.S.S. Equinox}, used while a dilemma is
// faced. Left with No Choice kills a personnel aboard that ship for each of its abilities, and Triquadric Algorithms
// examines the bottom card of the dilemma stack: "that card is shown only to that player" (Glossary › examine, p. 17).
// The interrupts are the real cards, on the table of `?fixture=bot-resolve-becalmed` with U.S.S. Equinox attempting.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { examinableBottomDilemmaOf } from '../../../app/decks/practice/game/examine';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { attemptAbilityUsesOf } from '../../../app/decks/practice/game/record/facts';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { facedDilemmaOf, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const LEFT = 'Left with No Choice';
const TRIQUADRIC = 'Triquadric Algorithms';
const EQUINOX = 'U.S.S. Equinox Determined To Get Home';
// Three [Voy] Treachery personnel, and a fourth.
const VOY = ["B'Elanna Torres Straightforward Engineer", 'Joe Carey Next In Line', 'Kenneth Dalby Insubordinate Crewman'];
const FOURTH = 'Marquay';
const NUCLEOGENIC = 'Interspatial Fissures';

const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const rowsOf = (names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const gametextOf = (title: string) => rowOf(title).gametext.toLowerCase();
const nameOf = (c?: CardInstance) => c?.card?.originalName;
const isVoy = (c: CardInstance) =>
  String(c.card?.icons ?? '')
    .toLowerCase()
    .includes('[voy]');

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const shipOf = (t: TableState) => t.missions[t.attempt!.missionIndex].ships.find((sh) => sh.id === t.attempt!.shipId)!;

interface Deal {
  hand: string[];
  crew?: string[];
  ship?: string;
  discard?: string[];
  edit?: (t: TableState) => TableState;
}
// The attempting ship becomes `ship`, `discard` lies in the discard pile, and the resolve is pressed: Becalmed is faced.
const facing = ({ hand, crew = VOY, ship = EQUINOX, discard = [], edit = (t) => t }: Deal): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { hand: rowsOf(hand), crew: rowsOf(crew) });
  const at = table.attempt!;
  const dealt: TableState = {
    ...table,
    discard: discard.map((name, i) => ({ id: `d${i}`, card: rowOf(name), face: 'up' as const })),
    missions: table.missions.map((m, i) =>
      i === at.missionIndex ? { ...m, ships: m.ships.map((s) => (s.id === at.shipId ? { ...s, card: rowOf(ship) } : s)) } : m,
    ),
  };
  const s = initialGameState(edit(dealt));
  return run(s, botResolveStepOf(s)!.press);
};
const inHand = (s: GameState, name: string) => s.table.hand.find((c) => nameOf(c) === name)!.id;
const nonVoy = (s: GameState) => shipOf(s.table).crew!.filter((c) => c.card?.type === 'personnel' && !isVoy(c));

describe('the definitions (#2618)', () => {
  it.each([LEFT, TRIQUADRIC])('%s quotes its card text, with a play requirement', (title) => {
    const quoted = cardDefinitionOf(title)!.abilities.map((a) => a.clause.toLowerCase());
    for (const part of quoted) expect(gametextOf(title)).toContain(part.replace(/^order - /, ''));
    expect(MODIFIER_ROWS.filter((r) => r.title === title).map((r) => r.changes.play)).toEqual(['forbid']);
  });

  it('pays the same kill for either ability of Left with No Choice', () => {
    const kill = [{ kind: 'kill', of: { kind: 'yourPersonnelAboard', shipTitled: 'U.S.S. Equinox' } }];
    expect(triggerRowsOf(LEFT)[0]).toMatchObject({ source: 'hand', may: true, useCost: kill, event: { kind: 'facingDilemma' } });
  });

  it('accepts the hand row of Triquadric Algorithms, whose only step is an examine', () => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === TRIQUADRIC)!;
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand', targetPresentWith: [{ count: 3 }] });
  });
});

describe('Left with No Choice (#2618), while a dilemma is faced', () => {
  const offers = (s: GameState) => pendingTriggersOf(s).filter((o) => o.name === LEFT);
  const s = facing({ hand: [LEFT], discard: [NUCLEOGENIC, 'Surprise Audit'] });

  it('kills the picked non-[Voy] personnel and takes the Nucleogenic card into the hand', () => {
    expect(offers(s)).toHaveLength(1);
    const victim = nonVoy(s)[0];
    const used = run(s, { type: 'useTrigger', target: offers(s)[0].target, ids: [victim.id] });
    expect(used).not.toBe(s);
    expect(shipOf(used.table).crew!.map((c) => c.id)).not.toContain(victim.id);
    expect(used.table.discard.map((c) => c.id)).toContain(victim.id);
    expect(gameEventsOf(used.log.at(-1)!, used.table)).toContainEqual(
      expect.objectContaining({ kind: 'killed', cards: [expect.objectContaining({ id: victim.id })] }),
    );
    expect(logEntryText(used.log.at(-1)!)).toContain(`killed ${nameOf(victim)}`);
    // Only the Nucleogenic card can be taken.
    expect(run(used, { type: 'effectStep', ids: ['d1'] } as GameAction)).toBe(used);
    const taken = run(used, { type: 'effectStep', ids: ['d0'] } as GameAction);
    expect(taken.table.hand.map((c) => c.id)).toContain('d0');
    expect(taken.table.discard.map(nameOf)).toContain(LEFT);
    expect(logEntryText(taken.log.at(-1)!)).toContain(LEFT);
  });

  it('asks the page for the personnel to kill among those of the cost', () => {
    const [offer] = offers(s);
    const onUse = jest.fn();
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), onUse)!;
    expect(step).toMatchObject({ task: 'Kill your non-[Voy] personnel aboard your {U.S.S. Equinox}', action: 'Kill', count: 1 });
    expect(step.cards.map((c) => c.id)).toEqual(nonVoy(s).map((c) => c.id));
    step.onPay([step.cards[0].id]);
    expect(onUse).toHaveBeenCalledWith({ type: 'useTrigger', target: offer.target, ids: [step.cards[0].id] });
  });

  it('refuses a [Voy] personnel, and no pick, for the kill', () => {
    const voy = shipOf(s.table).crew!.find(isVoy)!;
    expect(run(s, { type: 'useTrigger', target: offers(s)[0].target, ids: [voy.id] })).toBe(s);
    expect(run(s, { type: 'useTrigger', target: offers(s)[0].target })).toBe(s);
  });

  // The crew of the fixture holds one [Voy] Treachery personnel of its own.
  const noTraitor = (t: TableState): TableState => ({
    ...t,
    missions: t.missions.map((m) => ({ ...m, ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.filter((c) => !isVoy(c)) })) })),
  });

  it('is not offered aboard another ship, or with no [Voy] Treachery personnel facing the dilemma', () => {
    expect(offers(facing({ hand: [LEFT], discard: [NUCLEOGENIC], ship: 'U.S.S. Enterprise-D Federation Flagship' }))).toEqual([]);
    expect(offers(facing({ hand: [LEFT], discard: [NUCLEOGENIC], edit: noTraitor }))).toEqual([]);
  });

  it('is not offered with no non-[Voy] personnel aboard', () => {
    const edit = (t: TableState): TableState => ({
      ...t,
      missions: t.missions.map((m) => ({ ...m, ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.filter(isVoy) })) })),
    });
    expect(offers(facing({ hand: [LEFT], discard: [NUCLEOGENIC], edit }))).toEqual([]);
  });
});

describe("Left with No Choice's order (#2618)", () => {
  const orders = (ship = EQUINOX): GameState => {
    const s = facing({ hand: [LEFT], ship, discard: [FOURTH, 'Leeta Rebel Supporter'] });
    return initialGameState({ ...s.table, attempt: undefined, dilemmaStack: [], segment: 'orders' } as TableState);
  };
  const offered = (s: GameState) => availableOrdersOf(s).filter((o) => o.instance.id === inHand(s, LEFT));

  it('kills, then places a [Voy] Treachery personnel of the discard pile on top of the draw deck', () => {
    const s = orders();
    expect(offered(s)).toHaveLength(1);
    const victim = s.table.missions
      .flatMap((m) => m.ships)
      .flatMap((sh) => sh.crew ?? [])
      .find((c) => c.card?.type === 'personnel' && !isVoy(c))!;
    const used = run(s, { type: 'useOrder', id: inHand(s, LEFT), order: 0, ids: [victim.id] });
    expect(used.table.discard.map((c) => c.id)).toContain(victim.id);
    const entry = used.log.find((e) => e.kind === 'orderUsed')!;
    expect(gameEventsOf(entry, used.table)).toContainEqual(expect.objectContaining({ kind: 'killed' }));
    expect(logEntryText(entry)).toContain(`killed ${nameOf(victim)}`);
    expect(run(used, { type: 'effectStep', ids: ['d1'] } as GameAction)).toBe(used);
    const placed = run(used, { type: 'effectStep', ids: ['d0'] } as GameAction);
    expect(placed.table.drawDeck[0].id).toBe('d0');
    expect(placed.table.discard.map((c) => c.id)).not.toContain('d0');
  });

  it('is not offered with nobody aboard U.S.S. Equinox to kill', () => {
    expect(offered(orders('U.S.S. Enterprise-D Federation Flagship'))).toEqual([]);
  });
});

describe('Triquadric Algorithms (#2618)', () => {
  const FODDER = 'Surprise Audit';
  // A face-down card at the bottom of the stack, below the faced one.
  const withBottom = (t: TableState): TableState => ({
    ...t,
    dilemmaStack: [...t.dilemmaStack, { id: 'bottom', card: rowOf('Alien Abduction'), face: 'down' }],
  });
  const offers = (s: GameState) => attemptAbilitiesOf(s).filter((o) => o.name === TRIQUADRIC);
  const crew = [...VOY, FOURTH];
  const s = facing({ hand: [TRIQUADRIC, FODDER], crew, edit: withBottom });
  const id = inHand(s, TRIQUADRIC);

  it('discards the picked card and examines the bottom card, which the log never names', () => {
    expect(offers(s)).toHaveLength(1);
    expect(examinableBottomDilemmaOf(s.table)?.id).toBe('bottom');
    const fodder = inHand(s, FODDER);
    const used = run(s, { type: 'useAttemptAbility', id, index: 0, picks: [[fodder]] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([fodder, id]));
    expect(used.table.dilemmaStack).toEqual(s.table.dilemmaStack);
    // The use nests in the entry of the dilemma it was made during.
    const entry = used.log.at(-1)!;
    expect(attemptAbilityUsesOf(entry)).toEqual([expect.objectContaining({ examinedBottom: true, examinedId: 'bottom' })]);
    expect(logEntryText(entry)).toContain('examined the bottom card of the dilemma stack');
    expect(logEntryText(entry)).not.toContain('Alien Abduction');
    expect(JSON.stringify(entry)).not.toContain('Alien Abduction');
    expect(run(used, { type: 'undo' }).table.hand.map((c) => c.id)).toEqual(expect.arrayContaining([fodder, id]));
  });

  it('refuses a use that picks no card, or this interrupt, to discard', () => {
    expect(run(s, { type: 'useAttemptAbility', id, index: 0 })).toBe(s);
    expect(run(s, { type: 'useAttemptAbility', id, index: 0, picks: [[id]] })).toBe(s);
  });

  it('counts three [Voy] Treachery personnel besides the one that faces the dilemma, not two', () => {
    const only = (names: string[]) => (t: TableState) =>
      withBottom({
        ...t,
        missions: t.missions.map((m) => ({
          ...m,
          ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.filter((c) => names.includes(nameOf(c) ?? '')) })),
        })),
      });
    const deal = (names: string[]) => facing({ hand: [TRIQUADRIC, FODDER], crew, edit: only(names) });
    expect(offers(deal(crew))).toHaveLength(1);
    expect(offers(deal(VOY))).toEqual([]);
  });

  it('is not offered with no other card in the hand, no U.S.S. Equinox, or no face-down card below the faced one', () => {
    const alone = (t: TableState) => withBottom({ ...t, hand: t.hand.filter((c) => nameOf(c) === TRIQUADRIC) });
    expect(offers(facing({ hand: [TRIQUADRIC], crew, edit: alone }))).toEqual([]);
    expect(offers(facing({ hand: [TRIQUADRIC, FODDER], crew, edit: withBottom, ship: 'U.S.S. Enterprise-D Federation Flagship' }))).toEqual(
      [],
    );
    const last = facing({
      hand: [TRIQUADRIC, FODDER],
      crew,
      edit: (t) => ({ ...t, dilemmaStack: t.dilemmaStack.filter((c) => c.id === facedDilemmaOf(t)?.id) }),
    });
    expect(offers(last)).toEqual([]);
  });
});
