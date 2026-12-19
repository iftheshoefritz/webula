import { initialTableState, tableReducer, CardInstance, TableState, MISSION_SLOTS, findInstanceAnywhere } from '../../../app/decks/practice/tableReducer';
import { commanderOf, ownerOf } from '../../../app/decks/practice/playRules';
import { selectedCardsOf } from '../../../app/decks/practice/game/select';
import { costCandidates } from '../../../app/decks/practice/orders';
import type { CostStep } from '../../../lib/costSteps';
import { commandedCardsOf } from '../../../app/decks/practice/game/select';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { personnel } from '../../../lib/tableView';
import { botTableFactsOfView } from '../../../lib/dilemmaBot/tableFacts';

// Issue #2449: the owner and the commander of a card. "You command each card you have in play. You do not command
// cards which are in your deck, dilemma pile, hand, or discard pile. … You remain the owner of a card for the entire
// game, even if an opponent takes command of that card" (Play and Draw Cards › Important Game Terms, p. 9). Invented
// cards.

const row = (name: string, type = 'personnel', extra: Record<string, unknown> = {}) => ({
  collectorsinfo: name,
  imagefile: name,
  type,
  name: name.toLowerCase(),
  originalName: name,
  cost: '2',
  ...extra,
});
const card = (id: string, extra: Partial<CardInstance> = {}, type = 'personnel'): CardInstance => ({
  id,
  card: row(`Invented ${id}`, type),
  face: 'up',
  ...extra,
});

// Slot 0 holds the away team, with a mission card; every other zone is given.
function table(awayTeam: CardInstance[], zones: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? { id: 'm0', face: 'up' as const, card: row('Invented Mission', 'mission') } : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...zones,
  };
}

const instance = (t: TableState, id: string) => findInstanceAnywhere(t, id)!.instance;

describe('the owner and the commander of a card (#2449)', () => {
  it('owns a card with neither field by the player everywhere, and commands it only in play', () => {
    const t = table([card('team')], {
      drawDeck: [card('deck')],
      hand: [card('hand')],
      discard: [card('discard')],
      dilemmaPile: [card('pile', {}, 'dilemma')],
      brig: [card('brig')],
      core: [card('event', { placedOn: [card('notInPlay', { notInPlay: true }), card('placed')] }, 'event')],
    });
    for (const id of ['team', 'deck', 'hand', 'discard', 'pile', 'brig', 'event', 'notInPlay', 'placed']) expect([id, ownerOf(instance(t, id))]).toEqual([id, 'player']);
    for (const id of ['team', 'event', 'placed']) expect([id, commanderOf(t, id)]).toEqual([id, 'player']);
    for (const id of ['deck', 'hand', 'discard', 'pile', 'brig', 'notInPlay']) expect([id, commanderOf(t, id)]).toEqual([id, null]);
  });

  it('commands a card in play by its commander, or else by its owner', () => {
    const t = table([card('taken', { commander: 'bot' }), card('botOwned', { owner: 'bot' }), card('mine', { owner: 'bot', commander: 'player' })]);
    expect(commanderOf(t, 'taken')).toBe('bot');
    expect(commanderOf(t, 'botOwned')).toBe('bot');
    expect(commanderOf(t, 'mine')).toBe('player');
  });

  it('clears the commander, and keeps the owner, on a move to the discard pile', () => {
    const t = tableReducer(table([card('c', { owner: 'bot', commander: 'player' })]), { type: 'move', id: 'c', to: 'discard' });
    expect(instance(t, 'c').owner).toBe('bot');
    expect('commander' in instance(t, 'c')).toBe(false);
    expect(commanderOf(t, 'c')).toBeNull();
  });

  it('clears the commander in the brig, so a card back in play is its owner\'s again', () => {
    const brigged = tableReducer(table([card('c', { commander: 'bot' })]), { type: 'move', id: 'c', to: 'brig' });
    expect('commander' in instance(brigged, 'c')).toBe(false);
    expect(commanderOf(brigged, 'c')).toBeNull();
    const back = tableReducer(brigged, { type: 'move', id: 'c', to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
    expect(commanderOf(back, 'c')).toBe('player');
  });

  it('clears a commander outside play after any action, not only a move', () => {
    const stale = table([], { hand: [card('h', { owner: 'bot', commander: 'player' })] });
    const t = tableReducer(stale, { type: 'restore', state: stale });
    expect(instance(t, 'h')).toEqual(card('h', { owner: 'bot' }));
  });

  it('allocates nothing when no card outside play has a commander', () => {
    const t = table([card('team', { commander: 'bot' })], { hand: [card('h', { owner: 'bot' })] });
    expect(tableReducer(t, { type: 'restore', state: t })).toBe(t);
  });
});

describe('a personnel you command but do not own (#2449)', () => {
  const t = table([card('borrowed', { owner: 'bot', commander: 'player' }), card('mine'), card('taken', { owner: 'bot' }), card('gear', { owner: 'bot', commander: 'player' }, 'equipment')], {
    discard: [card('gone', { owner: 'bot' })],
  });

  it('selects the cards the player commands and the bot owns', () => {
    expect(selectedCardsOf({ kind: 'commandedNotOwned' }, undefined, t)).toEqual(['borrowed', 'gear']);
  });

  it('gives the same candidates to a place cost, through its test', () => {
    const step: CostStep = {
      kind: 'place',
      of: { kind: 'commandedNotOwned', test: [{ types: ['personnel'] }], text: 'a personnel you command but do not own' },
      to: { kind: 'onThis' },
    };
    expect(costCandidates(t, step, 'source').map((c) => c.id)).toEqual(['borrowed']);
  });
});

// Issue #2450: the bot's commanded cards, where Space Seed puts the personnel it takes command of. The sweep of
// `pruneOutOfPlay` keeps the bot's command there, and a card that leaves the zone loses it.
describe('the bot\'s commanded cards (#2450)', () => {
  const taken = () => table([card('team')], { botCommanded: [card('seed', { commander: 'bot', keptAffiliation: 'Federation' })] });

  it('keeps the bot\'s command through a further action, and clears the kept affiliation', () => {
    const t = tableReducer(taken(), { type: 'restore', state: taken() });
    expect(instance(t, 'seed')).toEqual(card('seed', { commander: 'bot' }));
    expect(commanderOf(t, 'seed')).toBe('bot');
    expect(ownerOf(instance(t, 'seed'))).toBe('player');
  });

  it('clears the commander, and keeps the owner, on a move to the discard pile', () => {
    const t = tableReducer(taken(), { type: 'move', id: 'seed', to: 'discard' });
    expect(t.botCommanded).toEqual([]);
    expect('commander' in instance(t, 'seed')).toBe(false);
    expect(ownerOf(instance(t, 'seed'))).toBe('player');
    expect(commanderOf(t, 'seed')).toBeNull();
  });

  it('leaves a personnel there out of "you command", the personnel selector and the bot\'s table facts', () => {
    const t = taken();
    expect(commandedCardsOf(t).map((c) => c.id)).toEqual(['team']);
    const view = tableViewOf(t);
    expect(personnel(view, { unstopped: false }).map((c) => c.id)).toEqual(['team']);
    expect(botTableFactsOfView(view, () => []).commanded).toHaveLength(1);
  });
});
