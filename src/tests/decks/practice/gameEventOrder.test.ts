// Issue #3256 (batch 0 of #3184): the order of the events of one log entry, frozen. A save before version 7 addressed an
// offer's event by its place in the list its entry gave (`TriggerTarget.entry` and the old numeric `TriggerTarget.event`),
// so the conversion of such a save (#3260, `savedTargetMigration.ts`) needs that order exactly. This test reads
// `legacyGameEventsOf`, the frozen copy that converts old saves, and the order of `gameEventsOf` is free. Each case covers
// an entry kind of `entryEvents`, or a mix of kinds in one entry, and asserts the exact sequence of `kind`. The cards are
// invented.
import { continuedEventsOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { legacyGameEventsOf } from '../../../app/decks/practice/savedTargetMigration';
import type { EffectStepRecord, PlayEffectRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'federation' });
const ship = (id: string, name: string, crew: CardInstance[] = []) =>
  card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, cost: '3', range: '9', affiliation: 'federation' }, { crew });
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a', span: '2' });
const dilemma = (id: string, name: string) => card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name });
const event = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name, cost: '0' });

// Slot 0, Home Base, holds the ship Courier with Ann aboard and Bea in the away team; slot 1, Far Rock, holds the
// ship Runner and the dilemma Old Trouble beneath it. The discard pile holds the killed and discarded cards.
const table = (extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: [mission('m0', 'Home Base', 'p'), mission('m1', 'Far Rock', 's')][i] ?? null,
    ships: [[ship('s0', 'Courier', [person('ann', 'Ann')])], [ship('s1', 'Runner')]][i] ?? [],
    awayTeam: i === 0 ? [person('bea', 'Bea')] : [],
    underMission: i === 1 ? [dilemma('x1', 'Old Trouble')] : [],
  })),
  discard: [person('cal', 'Cal'), event('top', 'Top Card'), event('held', 'Held Card'), event('int', 'Snap Decision')],
  ...extra,
});

const at = (attempt: Partial<NonNullable<TableState['attempt']>>): Partial<TableState> => ({
  attempt: { missionIndex: 0, phase: 'face', ...attempt } as TableState['attempt'],
});

const entry = (e: Record<string, unknown>): RecordEntry => ({ turn: 2, segment: 'orders', ...e }) as unknown as RecordEntry;
const effect = (...steps: Record<string, unknown>[]): PlayEffectRecord => ({ steps: steps as unknown as EffectStepRecord[] });
const kinds = (e: RecordEntry, t: TableState = table(), previous: RecordEntry = entry({ kind: 'segment', to: 'orders' })) =>
  legacyGameEventsOf(e, t, previous).map((ev) => ev.kind);

describe('the order of the events of one log entry (#3256)', () => {
  it('a move: a play, a ship’s move, a download with play, then the effect of its play', () => {
    const move = entry({
      kind: 'move',
      moves: [
        { from: { kind: 'hand' }, to: { kind: 'awayTeam', mission: 'Home Base' }, cards: ['Bea'], costs: [2] },
        { from: { kind: 'shipRow', mission: 'Home Base' }, to: { kind: 'shipRow', mission: 'Far Rock' }, cards: ['Runner'], range: [1] },
        { from: { kind: 'drawDeck' }, to: { kind: 'crew', ship: 'Courier' }, cards: ['Ann'], costs: [2] },
      ],
      effectOf: {
        target: { entry: 0, card: 0 },
        card: 'Bea',
        effect: effect({ step: 'download', cards: ['Ann'], shuffled: true }, { step: 'draw', count: 1 }),
      },
    });
    expect(kinds(move)).toEqual(['played', 'shipMoved', 'played', 'drew', 'downloaded', 'shuffled']);
  });

  it('a held play: its prevents hear it before it lands', () => {
    const held = table({
      hand: [person('dan', 'Dan')],
      heldPlay: { moves: [{ type: 'move', id: 'dan', to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }] },
    });
    const move = entry({
      kind: 'move',
      held: true,
      moves: [{ from: { kind: 'hand' }, to: { kind: 'awayTeam', mission: 'Home Base' }, cards: ['Dan'], costs: [2] }],
    });
    expect(kinds(move, held)).toEqual(['aboutToPlay']);
  });

  it('a draw, in its held, hand and dilemma pile forms, and the opening hand', () => {
    expect(kinds(entry({ kind: 'draw', from: 'drawDeck', to: 'hand', held: true }))).toEqual(['aboutToDrawCard']);
    expect(kinds(entry({ kind: 'draw', from: 'drawDeck', to: 'hand' }))).toEqual(['drew']);
    expect(kinds(entry({ kind: 'draw', from: 'dilemmaPile', to: 'dilemmaHand' }))).toEqual([]);
    const opening = entry({ kind: 'openingHand', count: 7, segment: undefined });
    expect(legacyGameEventsOf(opening, table()).map((e) => e.kind)).toEqual(['turnStarted', 'segmentStarted', 'drew']);
  });

  it('the next turn, and an entry that changes the segment', () => {
    expect(
      kinds(entry({ kind: 'nextTurn', segment: 'playAndDraw' }), table(), entry({ kind: 'segment', to: 'discard', segment: 'discard' })),
    ).toEqual(['segmentEnded', 'turnStarted', 'segmentStarted']);
    expect(kinds(entry({ kind: 'segment', to: 'discard', segment: 'discard' }))).toEqual(['segmentEnded', 'segmentStarted', 'turnEnding']);
    expect(
      kinds(
        entry({ kind: 'attemptStarted', mission: 'Home Base', personnel: 2, subtract: 0 }),
        table(),
        entry({ kind: 'draw', segment: 'playAndDraw' }),
      ),
    ).toEqual(['attemptStarted', 'segmentEnded', 'segmentStarted']);
  });

  it('the start of an attempt, a bot’s attempt, its draw and the move to facing', () => {
    expect(kinds(entry({ kind: 'attemptStarted', mission: 'Home Base', personnel: 2, subtract: 0 }))).toEqual(['attemptStarted']);
    expect(kinds(entry({ kind: 'botAttempt', mission: 'Home Base', personnel: 2, subtract: 0, drew: 3, stacked: 2 }))).toEqual([
      'attemptStarted',
      'dilemmasDrawn',
      'dilemmasChosen',
    ]);
    expect(kinds(entry({ kind: 'botDrew', mission: 'Home Base', draw: 3, spend: 3, drew: 3, stacked: 2 }))).toEqual([
      'dilemmasDrawn',
      'dilemmasChosen',
    ]);
    expect(kinds(entry({ kind: 'attemptPhase', mission: 'Home Base', phase: 'face' }))).toEqual(['dilemmasChosen']);
  });

  it('a completion with a kill, and a flip that reveals a dilemma with a hook’s stop', () => {
    expect(kinds(entry({ kind: 'missionCompleted', mission: 'Home Base', completed: true, effect: { killed: ['Cal'] } }))).toEqual([
      'missionCompleted',
      'killed',
    ]);
    const facing = table({ ...at({}), dilemmaStack: [dilemma('d1', 'New Trouble')] });
    const flip = entry({ kind: 'flip', cards: [{ name: 'New Trouble', face: 'up' }], hooks: [{ by: 'Old Trouble', cards: ['Bea'] }] });
    expect(kinds(flip, facing)).toEqual(['dilemmaRevealed', 'stopped']);
  });

  it('a dilemma resolved, with its ops, a nested prevent and a removal, and the events of its continuation', () => {
    const resolved = entry({
      kind: 'dilemmaResolved',
      dilemma: 'Old Trouble',
      dilemmaId: 'x1',
      went: 'goes under Far Rock',
      ops: [
        { op: 'kill', cards: ['Cal'] },
        { op: 'stop', cards: ['Bea'] },
        { op: 'remove', cards: ['Cal'] },
        { op: 'brig', cards: ['Ann'] },
        { op: 'takeCommand', cards: ['Ann'] },
      ],
      uses: [{ prevented: { op: 'kill', cards: ['Bea'], instead: 'stop' } }],
    });
    expect(kinds(resolved)).toEqual([
      'dilemmaResolved',
      'killed',
      'stopped',
      'brigged',
      'commandLost',
      'stopped',
      'removedFromGame',
      'dilemmaOvercome',
    ]);
    const continued = entry({
      kind: 'dilemmaContinued',
      target: 0,
      dilemma: 'Old Trouble',
      dilemmaId: 'x1',
      ops: [
        { op: 'stop', cards: ['Bea'] },
        { op: 'kill', cards: ['Cal'] },
      ],
    });
    expect(kinds(continued)).toEqual([]);
    expect(continuedEventsOf(table(), continued).map((e) => e.kind)).toEqual(['stopped', 'killed']);
  });

  it('an attempt that failed, after the dilemmas Attempt done overcame', () => {
    const ended = entry({
      kind: 'attemptEnded',
      mission: 'Far Rock',
      moved: ['Old Trouble'],
      failed: true,
      involved: ['Bea'],
      involvedIds: ['bea'],
      stopped: ['Bea'],
    });
    expect(kinds(ended)).toEqual(['dilemmaOvercome', 'attemptFailed', 'stopped']);
  });

  it('a stop by hand, a stop of a counter limit, and a charge correction with a stop and a discard', () => {
    expect(kinds(entry({ kind: 'stopped', cards: ['Bea'], stopped: true }))).toEqual(['stopped']);
    expect(kinds(entry({ kind: 'counterLimit', delta: 1, limit: 8, stopped: ['Bea'] }))).toEqual(['stopped']);
    const corrected = entry({
      kind: 'chargeCorrected',
      target: { entry: 0, card: 0 },
      from: 2,
      to: 1,
      used: { id: 'bea', name: 'Bea', effect: 'stop' },
      discarded: ['Top Card'],
    });
    expect(kinds(corrected)).toEqual(['stopped', 'discarded']);
  });

  it('an order with a cost kill, a cost stop, an effect, an interrupt and discards', () => {
    const order = entry({
      kind: 'orderUsed',
      id: 'int',
      card: 'Snap Decision',
      order: 0,
      played: 'discarded',
      cost: { killedPersonnel: ['Cal'], stopped: ['Bea'], discardedTop: ['Top Card'], discarded: ['Held Card'] },
      effect: effect({ step: 'draw', count: 2 }, { step: 'examineStack', count: 1 }, { step: 'unstop', cards: ['Ann'] }),
    });
    expect(kinds(order)).toEqual(['killed', 'stopped', 'drew', 'cardsExamined', 'unstopped', 'played', 'discarded', 'discarded']);
  });

  it('an effect with combat steps, and one whose unstop comes before a stop of its users', () => {
    const combat = effect(
      { step: 'combat', missionIndex: 0, involved: ['bea'], cards: ['Bea'] },
      { step: 'combatResult', missionIndex: 0, result: 'won', total: 5, opponent: 3 },
      { step: 'combatEnd', missionIndex: 0, cards: ['Bea'] },
    );
    for (const kind of ['playEffect', 'orderEffect', 'triggerEffect', 'stateEffect'])
      expect(kinds(entry({ kind, target: 0, card: 'Snap Decision', condition: '', effect: combat }))).toEqual([
        'combatBegan',
        'combatResult',
        'combatEnded',
        'stopped',
      ]);
    const unstop = effect({ step: 'unstop', cards: ['Ann'] }, { step: 'stopUsers', cards: ['Bea'] });
    expect(kinds(entry({ kind: 'orderEffect', target: 0, card: 'Snap Decision', effect: unstop }))).toEqual(['unstopped', 'stopped']);
    expect(kinds(entry({ kind: 'effectStep', event: 'Snap Decision', step: { step: 'draw', count: 1 } }))).toEqual(['drew']);
  });

  it('an attempt ability, used and applied from the hand', () => {
    const fields = {
      id: 'int',
      card: 'Snap Decision',
      ability: 0,
      target: 'Bea',
      skill: 'Honor',
      changes: {},
      examinedTop: true,
      dilemmaId: 'd1',
      examinedBottom: true,
      examinedId: 'd2',
      cost: { discardedTop: ['Top Card'], discarded: ['Held Card'], killedPersonnel: ['Cal'] },
    };
    expect(kinds(entry({ kind: 'attemptAbilityUsed', ...fields, played: 'discarded' }))).toEqual([
      'cardsExamined',
      'cardsExamined',
      'skillGained',
      'played',
      'discarded',
      'discarded',
      'killed',
    ]);
    expect(kinds(entry({ kind: 'attemptAbilityEffect', entry: 0, ...fields, played: 'discarded' }))).toEqual([
      'cardsExamined',
      'cardsExamined',
      'skillGained',
      'discarded',
      'discarded',
      'killed',
    ]);
  });

  it('a trigger with a prevent’s stop instead, an exchange and the overcome it transferred', () => {
    const used = entry({
      kind: 'triggerUsed',
      target: { entry: 0, source: 'int', row: 0, event: { kind: 'played', n: 0 } },
      card: 'Snap Decision',
      cost: { killedPersonnel: ['Cal'], played: true, discardedTop: ['Top Card'], discarded: ['Held Card'] },
      prevented: { op: 'kill', cards: ['Bea'], instead: 'stop' },
      placedDilemma: { killed: ['Cal'] },
      effect: effect(
        { step: 'exchangeDilemma', card: 'New Trouble', took: 'Old Trouble', mission: 'Far Rock' },
        { step: 'unrevealedDilemma', card: 'Old Trouble', mission: 'Far Rock', to: 'overcome' },
      ),
    });
    expect(kinds(used)).toEqual([
      'killed',
      'stopped',
      'exchanged',
      'dilemmaOvercome',
      'dilemmaOvercome',
      'killed',
      'played',
      'discarded',
      'discarded',
    ]);
  });
});
