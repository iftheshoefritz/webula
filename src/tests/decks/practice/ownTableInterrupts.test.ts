import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { commanderOf } from '../../../app/decks/practice/playRules';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2605 (part 16a of #2361): interrupts whose Order acts on the player's own table. An interrupt's order is used
// from the hand, and its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Your captive" is a personnel in the
// player's brig (Other Important Rules › Brig and Captives, p. 14). The interrupts are the real cards; the others are
// invented, but for the names a text gives.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    keywords: '',
    icons: '',
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const named =
  (type: string) =>
  (id: string, name: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
    card(id, { type, name: name.toLowerCase(), originalName: name, title: name.toLowerCase(), ...row }, extra);
const interrupt = named('interrupt');
const event = named('event');
const ship = named('ship');
const person = (id: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
  named('personnel')(
    id,
    `Invented ${id}`,
    { affiliation: 'federation', integrity: '5', cunning: '5', strength: '5', skills: '', ...row },
    extra,
  );
const mission = (id: string, name: string, missiontype: string) => named('mission')(id, name, { missiontype, quadrant: 'a' });

function table(over: Partial<TableState>, slots: Partial<TableState['missions'][number]>[]): GameState {
  return initialGameState({
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...over,
  });
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(send, game);
const useOf = (id: string, extra: object = {}) => ({ type: 'useOrder', id, order: 0, ...extra }) as GameAction;
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const statusOf = (game: GameState) => pendingOrderOf(game)?.condition?.status;
const lastText = (game: GameState) => logEntryText(game.log.at(-1)!);

it('quotes the whole text of each card', () => {
  for (const title of ['Ruling Council', 'Torture', 'Condition Captive', 'Forcing Their Way']) {
    const text = cardData.find((r) => r.originalName === title)!.gametext as string;
    const quoted = cardDefinitionOf(title)!
      .abilities.map((a) => a.clause)
      .join(' ');
    expect(quoted.toLowerCase().replace(/[^a-z{}[\]]+/g, ' ')).toBe(text.toLowerCase().replace(/[^a-z{}[\]]+/g, ' '));
  }
});

describe('Ruling Council (#2605)', () => {
  const tn = (id: string, stopped = false, keywords = '') => person(id, { icons: '[TN]', keywords }, { stopped });
  const start = (team: CardInstance[], hq = 'Mouth of the Wormhole') =>
    table({ hand: [interrupt('rc', 'Ruling Council')] }, [
      { mission: mission('hq', hq, 'h') },
      { mission: mission('m1', 'Invented Planet', 'p'), awayTeam: team },
    ]);
  const three = () => [tn('a'), tn('b'), tn('c')];

  it('unstops each stopped [TN] personnel, a Dissident too, and no other', () => {
    const game = start([...three(), tn('x', true), tn('dis', true, 'Dissident.'), person('fed', {}, { stopped: true })]);
    const used = run(game, useOf('rc'), { type: 'effectStep' });
    expect(ids(used.table.missions[1].awayTeam.filter((c) => c.stopped))).toEqual(['fed']);
    expect(ids(used.table.discard)).toEqual(['rc']);
    expect(run(used, { type: 'undo' }).table).toBe(game.table);
  });

  it('shows its requirement met only with Mouth of the Wormhole and three unstopped non-Dissident [TN] personnel', () => {
    const order = (game: GameState) => {
      const offer = availableOrdersOf(game).find((o) => o.instance.id === 'rc')!;
      return offer.model.condition!.kind === 'table' && offer.model.condition!.holds(tableViewOf(game.table));
    };
    expect(order(start(three()))).toBe(true);
    expect(order(start(three(), 'Invented Base'))).toBe(false);
    expect(order(start([tn('a'), tn('b'), tn('c', false, 'Dissident.')]))).toBe(false);
    expect(order(start([tn('a'), tn('b'), tn('c', true)]))).toBe(false);
  });
});

describe('Torture (#2605)', () => {
  const start = (brig = [person('cap', { skills: '2 Diplomacy, Medical' }), person('other', { skills: 'Law' })]) =>
    table({ hand: [interrupt('t1', 'Torture'), interrupt('t2', 'Torture')], brig }, [
      {
        mission: mission('m0', 'Invented Planet', 'p'),
        awayTeam: [person('spy', { skills: 'Intelligence' }), person('plain', { skills: 'Officer' })],
        ships: [
          ship(
            'sh',
            'Invented Ship',
            {},
            { crew: [person('agent', { skills: '2 Intelligence' }), person('halted', { skills: 'Intelligence' }, { stopped: true })] },
          ),
        ],
      },
    ]);

  it('gives each unstopped Intelligence personnel the skills of the captive the player picks, until the next turn', () => {
    const used = run(start(), useOf('t1'));
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('modify');
    expect(send(used, { type: 'effectStep', ids: [] })).toBe(used);
    expect(send(used, { type: 'effectStep', ids: ['spy'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['cap'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect((done.table.turnTimed ?? []).map((t) => [t.targetId, t.skills])).toEqual([
      ['spy', ['Diplomacy', 'Diplomacy', 'Medical']],
      ['agent', ['Diplomacy', 'Diplomacy', 'Medical']],
    ]);
    expect(ids(done.table.brig)).toEqual(['cap', 'other']);
    expect(lastText(done)).toContain('Invented cap');
    expect(run(done, { type: 'nextTurn' }).table.turnTimed ?? []).toEqual([]);
  });

  it('is one copy each turn', () => {
    const done = run(start(), useOf('t1'), { type: 'effectStep', ids: ['cap'] });
    expect(send(done, useOf('t2'))).toBe(done);
    const next = run(done, { type: 'nextTurn' }, { type: 'advanceSegment' });
    expect(availableOrdersOf(next).some((o) => o.instance.id === 't2')).toBe(true);
  });

  it('gives no skill with no captive', () => {
    const done = run(start([]), useOf('t1'), { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.turnTimed ?? []).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['t1']);
  });
});

describe('Condition Captive (#2605)', () => {
  const start = (hqType = 'h') =>
    table({ hand: [interrupt('cc', 'Condition Captive')], brig: [person('mine'), person('theirs', {}, { owner: 'bot' })] }, [
      { mission: mission('hq', 'Invented Base', hqType) },
    ]);

  it("places the captive on the headquarters mission, where the player commands it, the bot's own card too", () => {
    const used = run(start(), useOf('cc'));
    const done = run(used, { type: 'effectStep', ids: ['theirs'] });
    expect(ids(done.table.brig)).toEqual(['mine']);
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['theirs']);
    expect(commanderOf(done.table, 'theirs')).toBe('player');
    expect(done.table.missions[0].awayTeam[0].owner).toBe('bot');
    expect(ids(done.table.discard)).toEqual(['cc']);
    expect(lastText(done)).toContain('placed Invented theirs from the brig at Invented Base');
  });

  it('moves no card with no headquarters mission', () => {
    const used = run(start('p'), useOf('cc'));
    const done = pendingOrderOf(used) ? run(used, { type: 'effectStep', ids: [] }) : used;
    expect(ids(done.table.brig)).toEqual(['mine', 'theirs']);
    expect(done.table.missions[0].awayTeam).toEqual([]);
  });
});

describe('Forcing Their Way (#2605)', () => {
  const start = (ships: string[]) =>
    table(
      {
        hand: [
          interrupt('fw', 'Forcing Their Way'),
          event('nuc', 'Invented Plan', { keywords: 'Nucleogenic.' }),
          event('ev', 'Invented Event'),
          person('traitor', { icons: '[Voy]', skills: 'Treachery' }),
          person('honest', { icons: '[Voy]', skills: 'Honor' }),
          person('foreign', { skills: 'Treachery' }),
        ],
      },
      [{ mission: mission('m0', 'Invented Space', 's'), ships: ships.map((n, i) => ship(`s${i}`, n, {}, { crew: [] })) }],
    );

  it('discards a Nucleogenic card and places a [Voy] Treachery personnel aboard U.S.S. Equinox', () => {
    const game = start(['Invented Ship', 'U.S.S. Equinox']);
    expect(send(game, useOf('fw', { ids: ['ev'] }))).toBe(game);
    const used = run(game, useOf('fw', { ids: ['nuc'] }));
    expect(statusOf(used)).toBe('met');
    expect(send(used, { type: 'effectStep', ids: ['honest'] })).toBe(used);
    expect(send(used, { type: 'effectStep', ids: ['foreign'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['traitor'] });
    expect(ids(done.table.missions[0].ships[1].crew ?? [])).toEqual(['traitor']);
    expect(ids(done.table.missions[0].ships[0].crew ?? [])).toEqual([]);
    expect(ids(done.table.discard).sort()).toEqual(['fw', 'nuc']);
    expect(lastText(done)).toContain('U.S.S. Equinox');
  });

  it('shows its requirement as not met while the player commands a U.S.S. Voyager', () => {
    expect(statusOf(run(start(['U.S.S. Equinox', 'U.S.S. Voyager']), useOf('fw', { ids: ['nuc'] })))).toBe('notMet');
  });

  it('places nothing with no Equinox, and does not refund the discard', () => {
    const done = run(start(['Invented Ship']), useOf('fw', { ids: ['nuc'] }), { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.hand)).toEqual(['ev', 'traitor', 'honest', 'foreign']);
  });
});
