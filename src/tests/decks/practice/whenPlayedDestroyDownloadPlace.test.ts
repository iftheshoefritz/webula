import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2873 (part of #2786, #2761): three "when you play" effects of the shipped decks, a destroy, a download to two
// places and a place from hand. The titles and their texts are real, and so are the headquarters missions; every other
// card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', unique: 'n', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'non-aligned', ...row });
const deckCard = (id: string) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' });
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
const hq = (id: string, originalName: string) =>
  card(id, { type: 'mission', name: originalName.toLowerCase(), originalName, title: originalName.split(' ')[0], missiontype: 'h' });
const BAJOR = hq('bajor', 'Bajor Gift of the Prophets');
const EARTH = hq('earth', 'Earth Cradle of the Federation');
// Earth Home of Starfleet Command admits [Fed][DS9] cards (`printedHeadquartersRule`).
const STARFLEET = hq('starfleet', 'Earth Home of Starfleet Command');
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`d${i}`));

function table(
  hand: CardInstance[],
  opts: { hq?: CardInstance; core?: CardInstance[]; drawDeck?: CardInstance[]; awayTeam?: CardInstance[] } = {},
): TableState {
  return {
    ...initialTableState,
    hand,
    core: opts.core ?? [],
    drawDeck: opts.drawDeck ?? deck(6),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 && opts.hq ? opts.hq : planet(i),
      ships: [],
      awayTeam: i === 1 ? (opts.awayTeam ?? []) : [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const play = (t: TableState, id: string, ship = false): GameState =>
  send(initialGameState(t), {
    type: 'move',
    id,
    to: ship ? { zone: 'shipRow', missionIndex: 1 } : { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' },
  });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) => playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const conditionOf = (game: GameState) => pendingPlayEffectOf(game)?.condition?.status;
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const KIRA = 'Kira Nerys Defiant Leader';
const KHAN = 'Khan Noonien Singh Superior Sleeper';
const ENTERPRISE = 'U.S.S. Enterprise-D Humanitarian Envoy';

describe('the "when you play" effects of #2873', () => {
  it.each([
    [KIRA, 'When you play this personnel, if you command [HQ] {Bajor}, you may destroy an event.'],
    [
      KHAN,
      'When you play this personnel, if each of your missions is a planet mission, you may download two cards, then place one of those cards in your discard pile.',
    ],
    [
      ENTERPRISE,
      'When you play this ship, if you command three [Baj] personnel, each player may place a personnel from hand on a headquarters mission where he or she could be played. (Yours must be a [Fed][DS9] personnel.)',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe(KIRA, () => {
    const kira = () => personnel('kira', KIRA, { affiliation: 'bajoran' });
    const EVENT = card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' });
    const played = (hqMission = BAJOR) => play(table([kira()], { hq: hqMission, core: [EVENT] }), 'kira');

    it('a "may" destroy of an event, so the panel offers Skip', () => {
      expect(stages(KIRA)).toEqual([{ step: 'destroy', may: true }]);
    });

    it('holds only while the player commands [HQ] Bajor', () => {
      expect(conditionOf(played())).toBe('met');
      expect(conditionOf(played(EARTH))).toBe('notMet');
      expect(conditionOf(play(table([kira()]), 'kira'))).toBe('notMet');
    });

    it('destroys the picked event', () => {
      const done = send(played(), { type: 'effectStep', ids: ['ev'] });
      expect(done.table.core).toEqual([]);
      expect(ids(done.table.discard)).toEqual(['ev']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('may destroy none: the Skip', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(ids(skipped.table.core)).toEqual(['ev']);
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });
  });

  describe(KHAN, () => {
    const khan = () => personnel('khan', KHAN);

    it('a "may" download of two cards, each to its route, then the shuffle', () => {
      expect(stages(KHAN)).toEqual([{ step: 'download', may: true }]);
      const [download] = model(KHAN).steps;
      expect(download).toMatchObject({ kind: 'download', upTo: 2, to: { kind: 'each' } });
      expect(model(KHAN).steps.map((s) => s.kind)).toEqual(['download', 'shuffle']);
    });

    it('holds only while each mission is a planet mission; a headquarters mission fails it', () => {
      expect(conditionOf(play(table([khan()]), 'khan'))).toBe('met');
      expect(conditionOf(play(table([khan()], { hq: EARTH }), 'khan'))).toBe('notMet');
    });

    it('places the first card picked in the discard pile and the second in the hand', () => {
      const done = send(play(table([khan()]), 'khan'), { type: 'effectStep', ids: ['d3', 'd1'] });
      expect(ids(done.table.discard)).toEqual(['d3']);
      expect(ids(done.table.hand)).toEqual(['d1']);
      expect(done.table.drawDeck).toHaveLength(4);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });

  describe(ENTERPRISE, () => {
    const ship = () => card('ent', { type: 'ship', name: ENTERPRISE.toLowerCase(), originalName: ENTERPRISE, affiliation: 'federation' });
    const bajoran = (id: string) => personnel(id, `Invented Bajoran ${id}`, { affiliation: 'bajoran' });
    const fedDs9 = personnel('fed', 'Invented Ensign', { affiliation: 'federation', icons: '[DS9]' });
    const plainFed = personnel('plain', 'Invented Crewman', { affiliation: 'federation' });
    const bajorans = [bajoran('b1'), bajoran('b2'), bajoran('b3')];
    const played = (awayTeam = bajorans) => play(table([ship(), fedDs9, plainFed], { hq: STARFLEET, awayTeam }), 'ent', true);

    it('a place from hand at a headquarters mission', () => {
      expect(stages(ENTERPRISE)).toEqual([{ step: 'atHeadquarters', may: false }]);
    });

    it('holds only while the player commands three [Baj] personnel', () => {
      expect(conditionOf(played())).toBe('met');
      expect(conditionOf(played(bajorans.slice(0, 2)))).toBe('notMet');
    });

    it('places a [Fed][DS9] personnel of the hand at the headquarters mission, and no other', () => {
      const start = played();
      expect(send(start, { type: 'effectStep', ids: ['plain'] })).toBe(start);
      const done = send(start, { type: 'effectStep', ids: ['fed'] });
      expect(ids(done.table.missions[0].awayTeam)).toEqual(['fed']);
      expect(ids(done.table.hand)).toEqual(['plain']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('may place none', () => {
      const done = send(played(), { type: 'effectStep', ids: [] });
      expect(ids(done.table.hand)).toEqual(['fed', 'plain']);
      expect(done.table.missions[0].awayTeam).toEqual([]);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });
});
