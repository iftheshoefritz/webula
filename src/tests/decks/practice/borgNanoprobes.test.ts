// Issue #2458: Borg Nanoprobes prevents a loss of command.
//
// Borg Nanoprobes (0VP297): "When you are about to lose command of a personnel present, you may destroy this equipment
// and stop that personnel to prevent that." "When your card is stopped, you do not "lose command" of that card."
// (Glossary › stopped, p. 19) "If a card is on a planet, it is present with any other personnel and equipment on the
// same planet. If a card is aboard a ship, it is present with any other personnel and equipment aboard the same ship."
// (Other Important Rules › Present, p. 13)
import { BOT_REVEAL_FIXTURES } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { aboutToEventOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, preventableSubjectsOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { presentWithEquipment, stoppableFacingDilemma } from '../../../lib/triggers/titles/aboutTo';
import type { TableView, ViewMission, ViewTableCard } from '../../../lib/tableView';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const NANOPROBES = 'Borg Nanoprobes';
const NANOPROBES_TEXT =
  'When you are about to lose command of a personnel present, you may destroy this equipment and stop that personnel to prevent that.';
const FIXTURE = 'bot-space-seed-nanoprobes';
// "While this personnel is facing a dilemma, he cannot be stopped."
const LORE = 'Lore The One';

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const offerOf = (s: GameState): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === NANOPROBES);
const use = (s: GameState, offer: TriggerOffer, subject?: string) =>
  run(s, withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target, ids: [], ...(subject ? { subject } : {}) }, s.log));
const skip = (s: GameState, offer: TriggerOffer) => run(s, { type: 'skipTrigger', target: offer.target });
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = run(game, botResolveStepOf(game)!.press);
  return game;
};
const placeOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const taken = (s: GameState): string[] => {
  const e = aboutToEventOf(s.table);
  return e?.kind === 'aboutTo' && e.op === 'takeCommand' ? e.cards.map((c) => c.id!) : [];
};
const eventsOf = (s: GameState) => s.log.flatMap((entry, i) => gameEventsOf(entry, s.table, s.log[i - 1]));

// Space Seed revealed at Moab IV, with Borg Nanoprobes from the hand in its away team. The log holds the flip. Its
// first action selects the two, so one press of Resolve leaves the take pending.
const revealed = (): GameState => {
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { hand: [rowNamed(NANOPROBES)] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
};
const deal = (): GameState => {
  const s = revealed();
  return run(s, botResolveStepOf(s)!.press);
};
const nanoprobesOf = (t: TableState): CardInstance =>
  t.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])]).find((c) => c.card?.originalName === NANOPROBES)!;

// The same table with the Nanoprobes moved out of Moab IV's away team by `place`.
const withNanoprobesAt = (s: GameState, place: (t: TableState, nano: CardInstance) => TableState): GameState => {
  const nano = nanoprobesOf(s.table);
  const missions = s.table.missions.map((m) => ({ ...m, awayTeam: m.awayTeam.filter((c) => c.id !== nano.id) }));
  return { ...s, table: place({ ...s.table, missions }, nano) };
};

describe('the definition (#2458)', () => {
  it('is an optional "prevent" response of the table on a take of command, whose cost destroys it and stops one', () => {
    const ability = cardDefinitionOf(NANOPROBES)!.abilities.find((a) => a.clause === NANOPROBES_TEXT)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(NANOPROBES).find((r) => r.text === NANOPROBES_TEXT)).toMatchObject({
      source: 'table',
      may: true,
      steps: [],
      useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      preventsOne: true,
      instead: 'stop',
      insteadIsCost: true,
      event: { kind: 'aboutTo', byDilemma: true },
    });
  });

  it('?fixture=bot-space-seed-nanoprobes puts it in the away team of Space Seed at Moab IV', () => {
    expect(BOT_REVEAL_FIXTURES[FIXTURE]).toMatchObject({ title: 'Space Seed', awayTeamSlot: 0, joinsAwayTeam: NANOPROBES });
    const s = revealed();
    expect(s.table.attempt?.missionIndex).toBe(0);
    expect(s.table.missions[0].awayTeam.some((c) => c.card?.originalName === NANOPROBES)).toBe(true);
  });
});

describe('Borg Nanoprobes (#2458)', () => {
  it('is offered on the take of command of personnel present with it, for each of them', () => {
    const s = deal();
    // The press stops at the offer: the take is still pending.
    expect(botResolveStepOf(revealed())?.stops).toBe(true);
    expect(s.table.attempt?.revealSnapshot?.resolved).toBeFalsy();
    expect(s.table.botCommanded ?? []).toEqual([]);
    const offer = offerOf(s)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'takeCommand' });
    const ids = taken(s);
    expect(ids).toHaveLength(2);
    expect(preventableSubjectsOf(offer, s.table)).toEqual(ids);
  });

  it('destroys itself and stops the personnel it names, who stays in the away team; the bot takes the other', () => {
    const s = deal();
    const [kept, other] = taken(s);
    const nano = nanoprobesOf(s.table).id;
    const used = use(s, offerOf(s)!, kept);
    expect(placeOf(used, nano)).toBe('discard');
    const keptCard = used.table.missions[0].awayTeam.find((c) => c.id === kept);
    expect(keptCard?.stopped).toBe(true);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([
      expect.objectContaining({ op: 'takeCommand', ids: [kept], instead: 'stop' }),
    ]);
    // The log reads the stop as the cost, with no "instead".
    const text = logEntryText(used.log[used.log.length - 1]);
    expect(text).toContain('destroyed it');
    expect(text).toMatch(/stopped .*prevented .* from being taken command of by the bot/);
    expect(text).not.toContain('instead');
    // No second offer from the destroyed Nanoprobes.
    expect(offerOf(used)).toBeUndefined();

    const done = pressAll(used);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(done.table.missions[0].awayTeam.find((c) => c.id === kept)?.stopped).toBe(true);
    expect((done.table.botCommanded ?? []).map((c) => c.id)).toEqual([other]);
    // One take of command in the log, of the other.
    const e = aboutToEventOf(s.table);
    const nameOf = (id: string) => (e?.kind === 'aboutTo' ? e.cards.find((c) => c.id === id)!.name : '');
    const resolved = logEntryText(done.log[done.log.length - 1]);
    expect(resolved.match(/; taken command of by the bot/g)).toHaveLength(1);
    expect(resolved).toContain(`; taken command of by the bot ${nameOf(other)}`);

    const events = eventsOf(done);
    const lost = events.filter((e) => e.kind === 'commandLost');
    expect(lost).toHaveLength(1);
    expect(lost[0].kind === 'commandLost' && lost[0].cards.map((c) => c.id)).toEqual([other]);
    // The player's stop, by name: the event finds its card by name, and the fixture deals a second copy of each
    // personnel.
    const stopped = events.filter((e) => e.kind === 'stopped' && !e.byDilemma);
    expect(stopped.flatMap((e) => (e.kind === 'stopped' ? e.cards.map((c) => c.name) : []))).toEqual([nameOf(kept)]);
  });

  it('leaves the take of both when skipped, and stays in the away team', () => {
    const s = deal();
    const ids = taken(s);
    const nano = nanoprobesOf(s.table).id;
    const done = pressAll(skip(s, offerOf(s)!));
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect((done.table.botCommanded ?? []).map((c) => c.id).sort()).toEqual([...ids].sort());
    expect(done.table.missions[0].awayTeam.some((c) => c.id === nano)).toBe(true);
  });

  it('is not offered from another mission', () => {
    const s = withNanoprobesAt(deal(), (t, nano) => ({
      ...t,
      missions: t.missions.map((m, i) => (i === 1 ? { ...m, awayTeam: [...m.awayTeam, nano] } : m)),
    }));
    expect(taken(s)).toHaveLength(2);
    expect(offerOf(s)).toBeUndefined();
  });

  it('is not offered from aboard a ship at the mission of the away team it takes from', () => {
    const s = withNanoprobesAt(deal(), (t, nano) => {
      const ship = t.missions[2].ships[0];
      return {
        ...t,
        missions: t.missions.map((m, i) =>
          i === 0 ? { ...m, ships: [{ ...ship, crew: [nano] }] } : i === 2 ? { ...m, ships: m.ships.slice(1) } : m,
        ),
      };
    });
    expect(nanoprobesOf(s.table).id).toBeDefined();
    expect(taken(s)).toHaveLength(2);
    expect(offerOf(s)).toBeUndefined();
  });

  it('does not name a personnel who cannot be stopped, and is not offered when neither can be', () => {
    const s = deal();
    const [lore, other] = taken(s);
    const asLore = (ids: string[]) => ({
      ...s,
      table: {
        ...s.table,
        missions: s.table.missions.map((m) => ({
          ...m,
          // Lore's title alone, so the take's "unless" reads the same skills.
          awayTeam: m.awayTeam.map((c) => (ids.includes(c.id) ? { ...c, card: { ...c.card, name: LORE, originalName: LORE } } : c)),
        })),
      },
    });
    const one = asLore([lore]);
    expect(preventableSubjectsOf(offerOf(one)!, one.table)).toEqual([other]);
    expect(offerOf(asLore([lore, other]))).toBeUndefined();
  });
});

describe('presentWithEquipment (#2458)', () => {
  const card = (id: string, missionIndex: number, extra: Partial<ViewTableCard> = {}): ViewTableCard =>
    ({
      id,
      title: id,
      type: 'personnel',
      cost: 0,
      row: {},
      placedOn: [],
      unique: false,
      stopped: false,
      missionIndex,
      ...extra,
    }) as ViewTableCard;
  const viewOf = (missions: Array<{ awayTeam: ViewTableCard[]; crew?: ViewTableCard[] }>): TableView =>
    ({
      missions: missions.map(
        (m, i) =>
          ({
            index: i,
            awayTeam: m.awayTeam,
            ships: m.crew ? [{ ...card(`ship-${i}`, i, { type: 'ship' }), crew: m.crew }] : [],
          }) as unknown as ViewMission,
      ),
    }) as unknown as TableView;
  const nano = (missionIndex: number, shipId?: string) =>
    card('nano', missionIndex, { type: 'equipment', ...(shipId ? { shipId } : {}) }) as ViewTableCard;
  const source = { id: 'nano' } as never;

  it('is true in one away team', () => {
    expect(presentWithEquipment(viewOf([{ awayTeam: [nano(0), card('p', 0)] }]), source, 'p')).toBe(true);
  });

  it('is false at another mission', () => {
    expect(presentWithEquipment(viewOf([{ awayTeam: [nano(0)] }, { awayTeam: [card('p', 1)] }]), source, 'p')).toBe(false);
  });

  it('is false aboard a ship at the same mission', () => {
    expect(presentWithEquipment(viewOf([{ awayTeam: [card('p', 0)], crew: [nano(0, 'ship-0')] }]), source, 'p')).toBe(false);
  });

  it('is false for a stopped personnel', () => {
    expect(presentWithEquipment(viewOf([{ awayTeam: [nano(0), card('p', 0, { stopped: true })] }]), source, 'p')).toBe(false);
  });

  it('reads a personnel who cannot be stopped as not stoppable', () => {
    const view = viewOf([{ awayTeam: [card('p', 0), card('lore', 0, { title: LORE, row: { originalName: LORE } })] }]);
    expect(stoppableFacingDilemma(view, 'p')).toBe(true);
    expect(stoppableFacingDilemma(view, 'lore')).toBe(false);
  });
});
