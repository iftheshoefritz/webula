import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { gainsSkillsCandidates } from '../../../app/decks/practice/game/select';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #3274: Tarquin Lonely Exile's order, "Reveal one of your personnel aboard your ship at a space mission. This
// personnel gains all the revealed personnel's skills until the end of the turn." Tarquin is his real row of the card
// data; every other card is invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TARQUIN = 'Tarquin Lonely Exile';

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
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    title: `invented ${id}`,
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, skills: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', affiliation: 'non-aligned', integrity: '5', cunning: '5', strength: '5', skills }, extra);
const ship = (id: string, crew: CardInstance[], extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'ship', affiliation: 'non-aligned' }, { crew, ...extra });
const mission = (id: string, missiontype: string) => card(id, { type: 'mission', missiontype, quadrant: 'a' });
const tarquin = (): CardInstance => {
  const found = cardData.find((r) => r.originalName === TARQUIN)!;
  return { id: 'tarquin', card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};

function table(slots: Partial<TableState['missions'][number]>[]): GameState {
  return initialGameState({
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  });
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(send, game);
const useTarquin = { type: 'useOrder', id: 'tarquin', order: 0 } as GameAction;
const levelOf = (game: GameState, skill: string) =>
  skillLevelsOnTableOf(game.table, 'tarquin').filter((s) => s.toLowerCase() === skill).length;
const SOURCE = { kind: 'commandedPersonnel', aboardShipAtSpaceMission: true } as const;

// A crew at a space mission, a crew at a planet mission, an away team, a crew at headquarters and a ship the bot commands.
const start = () =>
  table([
    {
      mission: mission('space', 's'),
      ships: [
        ship('mine', [
          person('doc', '2 Diplomacy Medical'),
          person('halted', 'Treachery', { stopped: true }),
          card('eq', { type: 'equipment' }),
        ]),
        ship('theirs', [person('foe', 'Law')], { commander: 'bot' }),
      ],
    },
    { mission: mission('planet', 'p'), awayTeam: [tarquin(), person('team', 'Law')], ships: [ship('p-ship', [person('planet', 'Law')])] },
    { mission: mission('hq', 'h'), ships: [ship('h-ship', [person('home', 'Law')])] },
  ]);

describe('Tarquin Lonely Exile (#3274)', () => {
  it('quotes the whole text of the card', () => {
    const text = cardData.find((r) => r.originalName === TARQUIN)!.gametext as string;
    const quoted = cardDefinitionOf(TARQUIN)!
      .abilities.map((a) => a.clause)
      .join(' ');
    expect(quoted.toLowerCase().replace(/[^a-z]+/g, ' ')).toBe(text.toLowerCase().replace(/[^a-z]+/g, ' '));
  });

  it('offers only the personnel aboard the ships the player commands at space missions, stopped ones too', () => {
    expect(gainsSkillsCandidates(start().table, { source: SOURCE }).map((c) => c.id)).toEqual(['doc', 'halted']);
  });

  it('gives Tarquin the picked personnel’s skills, each at its level, until the end of the turn', () => {
    const used = run(start(), useTarquin);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('modify');
    expect(send(used, { type: 'effectStep', ids: ['team'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['doc'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect((done.table.turnTimed ?? []).map((t) => [t.targetId, t.skills])).toEqual([['tarquin', ['Diplomacy', 'Diplomacy', 'Medical']]]);
    expect(levelOf(done, 'diplomacy')).toBe(2);
    expect(levelOf(done, 'medical')).toBe(1);
    expect(logEntryText(done.log.at(-1)!)).toContain('Invented doc');
    expect(run(done, { type: 'nextTurn' }).table.turnTimed ?? []).toEqual([]);
  });

  it('raises a skill Tarquin has already by its level', () => {
    const done = run(start(), useTarquin, { type: 'effectStep', ids: ['halted'] });
    expect(levelOf(start(), 'treachery')).toBe(1);
    expect(levelOf(done, 'treachery')).toBe(2);
  });

  it('can be used once each turn', () => {
    const done = run(start(), useTarquin, { type: 'effectStep', ids: ['doc'] });
    expect(availableOrdersOf(done).some((o) => o.instance.id === 'tarquin')).toBe(false);
    const next = run(done, { type: 'nextTurn' }, { type: 'advanceSegment' });
    expect(availableOrdersOf(next).some((o) => o.instance.id === 'tarquin')).toBe(true);
  });

  it('gains no skill with no candidate', () => {
    const game = table([{ mission: mission('planet', 'p'), awayTeam: [tarquin()] }]);
    const done = run(game, useTarquin, { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.turnTimed ?? []).toEqual([]);
  });
});
