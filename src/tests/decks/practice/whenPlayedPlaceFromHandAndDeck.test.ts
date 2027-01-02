import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { runPlace } from '../../../app/decks/practice/game/instructions/place';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { placedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import type { PlaceInstruction } from '../../../lib/effectSteps';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2909 (part of #2811, #2762): five "when you play" places of the shipped decks, from the hand or the top of the
// deck, aboard the played ship, beneath Ferenginar, or on top of the deck. The titles and their texts are real; every
// other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', unique: 'n', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'ferengi', ...row });
const ship = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, affiliation: 'federation', ...row });
const deckCard = (id: string) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' });
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
const FERENGINAR = card('fer', {
  type: 'mission',
  name: 'ferenginar financial hub',
  originalName: 'Ferenginar Financial Hub',
  title: 'Ferenginar',
  missiontype: 'h',
});
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`d${i}`));

function table(hand: CardInstance[], opts: { ferenginar?: boolean; drawDeck?: CardInstance[] } = {}): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: opts.drawDeck ?? deck(4),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 2 && opts.ferenginar ? FERENGINAR : planet(i),
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const play = (t: TableState, id: string, asShip = false): GameState =>
  send(initialGameState(t), {
    type: 'move',
    id,
    to: asShip ? { zone: 'shipRow', missionIndex: 1 } : { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' },
  });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) => playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const crewOf = (game: GameState, shipId: string) => ids(game.table.missions[1].ships.find((s) => s.id === shipId)?.crew ?? []);
const logOf = (game: GameState) => gameLogText(game.log);

const VOYAGER = 'U.S.S. Voyager Home Away From Home';
const BELLEROPHON = 'U.S.S. Bellerophon Conference Host';
const KOL = 'Kol';
const OBOL = 'Obol';
const GARDNER = 'William Gardner';

describe('the "when you play" places of #2909', () => {
  it.each([
    [VOYAGER, 'When you play this ship, you may place up to two [Voy] personnel from your hand aboard this ship.'],
    [BELLEROPHON, 'When you play this ship, you may place a [DS9] Diplomacy personnel from your hand aboard this ship.'],
    [KOL, 'When you play this personnel, you may place the top card of your deck beneath your {Ferenginar}.'],
    [OBOL, 'When you play this personnel, you may place a card from hand beneath your Ferenginar.'],
    [GARDNER, "When you play this personnel, place a card from hand on top of its owner's deck."],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe(VOYAGER, () => {
    const voy = (id: string) => personnel(id, `Invented Voy ${id}`, { affiliation: 'federation', icons: '[Voy]' });
    const plain = personnel('plain', 'Invented Crewman', { affiliation: 'federation' });
    const played = () => play(table([ship('voy', VOYAGER), voy('v1'), voy('v2'), voy('v3'), plain]), 'voy', true);

    it('a place from hand aboard this ship, up to two', () => {
      expect(stages(VOYAGER)).toEqual([{ step: 'atHeadquarters', may: false }]);
      expect(model(VOYAGER).steps[0]).toMatchObject({ of: { kind: 'fromHand', count: 2, upTo: true }, to: { kind: 'aboardThis' } });
    });

    it('places two [Voy] personnel of the hand aboard the played ship, and no other card', () => {
      const start = played();
      expect(send(start, { type: 'effectStep', ids: ['plain'] })).toBe(start);
      expect(send(start, { type: 'effectStep', ids: ['v1', 'v2', 'v3'] })).toBe(start);
      const done = send(start, { type: 'effectStep', ids: ['v1', 'v3'] });
      expect(crewOf(done, 'voy')).toEqual(['v1', 'v3']);
      expect(ids(done.table.hand)).toEqual(['v2', 'plain']);
      expect(pendingPlayEffectOf(done)).toBeNull();
      expect(logOf(done)).toContain('aboard U.S.S. Voyager Home Away From Home');
    });

    it('may place none', () => {
      const done = send(played(), { type: 'effectStep', ids: [] });
      expect(crewOf(done, 'voy')).toEqual([]);
      expect(ids(done.table.hand)).toEqual(['v1', 'v2', 'v3', 'plain']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });

  describe(BELLEROPHON, () => {
    const diplomat = personnel('dip', 'Invented Diplomat', { affiliation: 'federation', icons: '[DS9]', skills: 'Diplomacy' });
    const noSkill = personnel('ops', 'Invented Operator', { affiliation: 'federation', icons: '[DS9]', skills: 'Engineer' });
    const noIcon = personnel('tng', 'Invented Envoy', { affiliation: 'federation', icons: '[TNG]', skills: 'Diplomacy' });
    const played = () => play(table([ship('bel', BELLEROPHON), diplomat, noSkill, noIcon]), 'bel', true);

    it('places a [DS9] Diplomacy personnel aboard the played ship, and no other', () => {
      const start = played();
      expect(send(start, { type: 'effectStep', ids: ['ops'] })).toBe(start);
      expect(send(start, { type: 'effectStep', ids: ['tng'] })).toBe(start);
      const done = send(start, { type: 'effectStep', ids: ['dip'] });
      expect(crewOf(done, 'bel')).toEqual(['dip']);
      expect(ids(done.table.hand)).toEqual(['ops', 'tng']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('may place none', () => {
      const done = send(played(), { type: 'effectStep', ids: [] });
      expect(crewOf(done, 'bel')).toEqual([]);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });

  describe(KOL, () => {
    const kol = () => personnel('kol', KOL);

    it('a "may" place of the top card of the deck beneath Ferenginar', () => {
      expect(stages(KOL)).toEqual([{ step: 'cardsBeneath', may: true }]);
    });

    it('places the top card of the deck beneath Ferenginar', () => {
      const done = send(play(table([kol()], { ferenginar: true }), 'kol'), { type: 'effectStep' });
      expect(ids(done.table.missions[2].underMission)).toEqual(['d0']);
      expect(ids(done.table.drawDeck)).toEqual(['d1', 'd2', 'd3']);
      expect(pendingPlayEffectOf(done)).toBeNull();
      expect(logOf(done)).toContain('placed d0 beneath Ferenginar Financial Hub');
    });

    it('may decline: the Skip moves nothing', () => {
      const done = send(play(table([kol()], { ferenginar: true }), 'kol'), { type: 'effectSkip' });
      expect(done.table.missions[2].underMission).toEqual([]);
      expect(done.table.drawDeck).toHaveLength(4);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('has no effect with no Ferenginar', () => {
      const done = send(play(table([kol()]), 'kol'), { type: 'effectStep' });
      expect(done.table.missions.every((m) => m.underMission.length === 0)).toBe(true);
      expect(done.table.drawDeck).toHaveLength(4);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });

  describe(OBOL, () => {
    const obol = () => personnel('obol', OBOL);
    const other = deckCard('h1');

    it('places a card of the hand beneath Ferenginar', () => {
      const done = send(play(table([obol(), { ...other, face: 'up' }], { ferenginar: true }), 'obol'), {
        type: 'effectStep',
        ids: ['h1'],
      });
      expect(ids(done.table.missions[2].underMission)).toEqual(['h1']);
      expect(done.table.hand).toEqual([]);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('may place none', () => {
      const done = send(play(table([obol(), other], { ferenginar: true }), 'obol'), { type: 'effectStep', ids: [] });
      expect(done.table.missions[2].underMission).toEqual([]);
      expect(ids(done.table.hand)).toEqual(['h1']);
    });

    it('has no effect with no Ferenginar: the hand offers no card', () => {
      const start = play(table([obol(), other]), 'obol');
      expect(send(start, { type: 'effectStep', ids: ['h1'] })).toBe(start);
      const done = send(start, { type: 'effectStep', ids: [] });
      expect(ids(done.table.hand)).toEqual(['h1']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });

  describe(GARDNER, () => {
    const gardner = () => personnel('wg', GARDNER, { affiliation: 'starfleet' });

    it('a place from hand on top of the deck, with no "may"', () => {
      expect(stages(GARDNER)).toEqual([{ step: 'bottom', may: false }]);
    });

    it('places the picked card of the hand on top of the deck', () => {
      const start = play(table([gardner(), deckCard('h1'), deckCard('h2')]), 'wg');
      expect(send(start, { type: 'effectStep', ids: [] })).toBe(start);
      const done = send(start, { type: 'effectStep', ids: ['h2'] });
      expect(ids(done.table.drawDeck)).toEqual(['h2', 'd0', 'd1', 'd2', 'd3']);
      expect(ids(done.table.hand)).toEqual(['h1']);
      expect(pendingPlayEffectOf(done)).toBeNull();
      expect(logOf(done)).toContain('put 1 card on the top of the draw deck');
    });

    it('places none with an empty hand', () => {
      const done = send(play(table([gardner()]), 'wg'), { type: 'effectStep', ids: [] });
      expect(done.table.drawDeck).toHaveLength(4);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });
});

describe('the place pairs of #2909 on a table', () => {
  const hand = [deckCard('h1'), deckCard('h2')];
  const pick = (picked: string[], candidates: CardInstance[] = hand) => ({ ids: picked, candidates });

  it('drawDeckTop>beneathMission: the top cards beneath the titled mission; none with no such mission', () => {
    const step: PlaceInstruction = {
      kind: 'place',
      of: { kind: 'drawDeckTop', count: 2 },
      to: { kind: 'beneathMission', title: 'Ferenginar' },
    };
    const ran = runPlace(table([], { ferenginar: true }), undefined, undefined, step)!;
    expect(ids(ran.table.missions[2].underMission)).toEqual(['d0', 'd1']);
    expect(ran.record).toEqual({ step: 'cardsBeneath', cards: ['d0', 'd1'], mission: 'Ferenginar Financial Hub' });
    expect(placedEventsOf(ran.table, { steps: [ran.record] } as never)).toEqual([
      expect.objectContaining({ kind: 'placed', to: 'beneathMission', missionIndex: 2 }),
    ]);
    const none = runPlace(table([]), undefined, undefined, step)!;
    expect(none.table.drawDeck).toHaveLength(4);
    expect(none.record).toEqual({ step: 'cardsBeneath', cards: [] });
  });

  it('fromHand>beneathMission: the picked cards beneath the titled mission', () => {
    const step: PlaceInstruction = {
      kind: 'place',
      of: { kind: 'fromHand', count: 1, upTo: true, text: 'a card' },
      to: { kind: 'beneathMission', title: 'Ferenginar' },
    };
    const ran = runPlace(table(hand, { ferenginar: true }), undefined, undefined, step, pick(['h2']))!;
    expect(ids(ran.table.missions[2].underMission)).toEqual(['h2']);
    expect(runPlace(table(hand, { ferenginar: true }), undefined, undefined, step, pick(['h1', 'h2']))).toBeNull();
  });

  it('fromHand>drawDeckTop: the picked cards on top, the first picked on top, exactly the count', () => {
    const step: PlaceInstruction = { kind: 'place', of: { kind: 'fromHand', count: 2, text: 'two cards' }, to: { kind: 'drawDeckTop' } };
    const ran = runPlace(table(hand), undefined, undefined, step, pick(['h2', 'h1']))!;
    expect(ids(ran.table.drawDeck).slice(0, 3)).toEqual(['h2', 'h1', 'd0']);
    expect(ran.record).toEqual({ step: 'bottom', count: 2, top: true });
    expect(placedEventsOf(ran.table, { steps: [ran.record] } as never)).toEqual([
      { kind: 'placed', cards: [expect.objectContaining({ id: 'h2' }), expect.objectContaining({ id: 'h1' })], to: 'drawDeckTop' },
    ]);
    expect(runPlace(table(hand), undefined, undefined, step, pick(['h2']))).toBeNull();
  });

  it('fromHand>aboardThis: aboard the source ship; nothing with no such ship', () => {
    const step: PlaceInstruction = {
      kind: 'place',
      of: { kind: 'fromHand', count: 1, upTo: true, text: 'a card' },
      to: { kind: 'aboardThis' },
    };
    const t = table(hand);
    const withShip = { ...t, missions: t.missions.map((m, i) => (i === 1 ? { ...m, ships: [ship('s', 'Invented Ship')] } : m)) };
    const ran = runPlace(withShip, undefined, 's', step, pick(['h1']))!;
    expect(ids(ran.table.missions[1].ships[0].crew ?? [])).toEqual(['h1']);
    const none = runPlace(t, undefined, 's', step, pick(['h1']))!;
    expect(ids(none.table.hand)).toEqual(['h1', 'h2']);
    expect(none.record).toEqual({ step: 'atHeadquarters', cards: [] });
  });
});
