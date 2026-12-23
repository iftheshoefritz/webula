import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { isEffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { forbiddenBy } from '../../../lib/modifiers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2623 (part 16b of #2361): interrupts whose Order acts on the player's own table. An interrupt's order is used
// from the hand, and its use plays it (Rulebook v4, 2. Execute Orders, p. 10). A place is no play and no move (Glossary ›
// play and place, p. 18). The interrupts are the real cards; every other card is invented.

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
const equipment = (id: string) => named('equipment')(id, `Invented Gear ${id}`);
const ship = (id: string, crew: CardInstance[] = [], extra: Partial<CardInstance> = {}) =>
  named('ship')(id, `Invented Ship ${id}`, { range: '7', weapons: '6', shields: '6', affiliation: 'federation' }, { crew, ...extra });
const person = (id: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
  named('personnel')(
    id,
    `Invented ${id}`,
    { affiliation: 'federation', integrity: '5', cunning: '5', strength: '5', skills: '', ...row },
    extra,
  );
const jemHadar = (id: string) => person(id, { affiliation: 'dominion', species: "Jem'Hadar" });
const mission = (id: string, name: string, missiontype: string, span = '3') =>
  named('mission')(id, name, { missiontype, quadrant: 'a', span });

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
const useOf = (id: string, order = 0) => ({ type: 'useOrder', id, order }) as GameAction;
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const crewOf = (game: GameState, shipId: string) =>
  ids(game.table.missions.flatMap((s) => s.ships).find((s) => s.id === shipId)?.crew ?? []);
const offered = (game: GameState, id: string, order = 0) =>
  availableOrdersOf(game).some((o) => o.instance.id === id && o.model.index === order);
const holds = (game: GameState, id: string, order = 0) => {
  const offer = availableOrdersOf(game).find((o) => o.instance.id === id && o.model.index === order)!;
  return offer.model.condition!.kind === 'table' && offer.model.condition!.holds(tableViewOf(game.table));
};
const lastText = (game: GameState) => logEntryText(game.log.at(-1)!);

it('quotes the whole text of each card', () => {
  for (const title of ['Invasive Transporters', 'Dimensional Shifting', 'Enduring Love', 'Emergency Repairs']) {
    const text = cardData.find((r) => r.originalName === title)!.gametext as string;
    const quoted = cardDefinitionOf(title)!
      .abilities.map((a) => a.clause)
      .join(' ');
    expect(quoted.toLowerCase().replace(/[^a-z{}[\]]+/g, ' ')).toBe(text.toLowerCase().replace(/[^a-z{}[\]]+/g, ' '));
  }
});

describe('Invasive Transporters (#2623)', () => {
  const start = () =>
    table({ hand: [interrupt('it', 'Invasive Transporters')], drawDeck: [person('d1'), person('d2')] }, [
      {
        mission: mission('m0', 'Invented Planet', 'p'),
        awayTeam: [jemHadar('j1'), person('human'), equipment('gear')],
        ships: [ship('a', [jemHadar('j2'), person('pilot')]), ship('b')],
      },
      { mission: mission('m1', 'Invented Space', 's'), awayTeam: [jemHadar('far')], ships: [] },
    ]);

  it('places the picked Jem’Hadar and equipment at one mission aboard the picked ship there, and the interrupt on the bottom of the deck', () => {
    const game = start();
    const used = run(game, useOf('it'));
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    // A personnel that is no Jem'Hadar, one at another mission, and a ship elsewhere are refused.
    expect(send(used, { type: 'effectStep', ids: ['human'], missionIndex: 0, shipId: 'b' })).toBe(used);
    expect(send(used, { type: 'effectStep', ids: ['far'], missionIndex: 0, shipId: 'b' })).toBe(used);
    expect(send(used, { type: 'effectStep', ids: ['j1'], missionIndex: 1, shipId: 'b' })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['j1', 'gear', 'j2'], missionIndex: 0, shipId: 'b' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(crewOf(done, 'b')).toEqual(['j1', 'gear', 'j2']);
    expect(crewOf(done, 'a')).toEqual(['pilot']);
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['human']);
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'd2', 'it']);
    expect(ids(done.table.discard)).toEqual([]);
    expect(logEntryText(done.log[0])).toContain(
      'placed Invented j1, Invented Gear gear and Invented j2 from play aboard Invented Ship b at Invented Planet',
    );
    expect(run(done, { type: 'undo' }).table).toEqual(game.table);
  });

  it('places none with no ship at a mission with a Jem’Hadar or equipment there', () => {
    const game = table({ hand: [interrupt('it', 'Invasive Transporters')] }, [
      { mission: mission('m0', 'Invented Planet', 'p'), awayTeam: [person('human')], ships: [ship('a')] },
    ]);
    const done = run(game, useOf('it'), { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(crewOf(done, 'a')).toEqual([]);
    expect(ids(done.table.drawDeck)).toEqual(['it']);
  });
});

describe('Dimensional Shifting (#2623)', () => {
  it('discards a random card from hand first, then places any personnel and equipment at one mission aboard a ship there', () => {
    const game = table({ hand: [interrupt('ds', 'Dimensional Shifting'), person('only')] }, [
      {
        mission: mission('m0', 'Invented Planet', 'p'),
        awayTeam: [person('human'), equipment('gear')],
        ships: [ship('a', [person('pilot')]), ship('b')],
      },
    ]);
    const used = run(game, useOf('ds'));
    expect(ids(used.table.hand)).toEqual([]);
    expect(ids(used.table.discard)).toEqual(['only']);
    const done = run(used, { type: 'effectStep', ids: ['human', 'pilot', 'gear'], missionIndex: 0, shipId: 'b' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(crewOf(done, 'b')).toEqual(['human', 'pilot', 'gear']);
    expect(ids(done.table.discard)).toEqual(['only', 'ds']);
  });

  it('cannot be used with no other card in hand to discard', () => {
    const game = table({ hand: [interrupt('ds', 'Dimensional Shifting')] }, [
      { mission: mission('m0', 'Invented Planet', 'p'), awayTeam: [person('human')], ships: [ship('b')] },
    ]);
    expect(send(game, useOf('ds'))).toBe(game);
  });
});

describe('Enduring Love (#2623)', () => {
  const tos = (id: string, cost = '4') => person(id, { icons: '[TOS]', cost });
  const start = (ships: CardInstance[], team = [tos('t1'), tos('t2'), tos('t3')], type = 's') =>
    table({ hand: [interrupt('el', 'Enduring Love')] }, [
      { mission: mission('hq', 'Invented Base', 'h'), awayTeam: team },
      { mission: mission('m1', 'Invented Space', type), ships },
    ]);

  it('shows its requirement met only with three [TOS] personnel of cost 4 or more, and warns on a play without it', () => {
    expect(holds(start([]), 'el')).toBe(true);
    expect(holds(start([], [tos('t1'), tos('t2'), tos('t3', '3')]), 'el')).toBe(false);
    expect(holds(start([], [tos('t1'), tos('t2')]), 'el')).toBe(false);
    const view = (game: GameState) => forbiddenBy(tableViewOf(game.table), game.table.hand[0].card, 'played', 'play');
    expect(view(start([]))).toEqual([]);
    expect(view(start([], [tos('t1')])).length).toBe(1);
  });

  it('places a stopped ship at a space mission, with its crew, at the headquarters mission', () => {
    const game = start([ship('stopped', [person('crew')], { stopped: true }), ship('staffed', [person('other')])]);
    const used = run(game, useOf('el'));
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    // A staffed ship that is not stopped is no candidate.
    expect(send(used, { type: 'effectStep', shipId: 'staffed', missionIndex: 0 })).toBe(used);
    // The headquarters is the one place to go.
    expect(send(used, { type: 'effectStep', shipId: 'stopped', missionIndex: 1 })).toBe(used);
    const done = run(used, { type: 'effectStep', shipId: 'stopped', missionIndex: 0 });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.missions[0].ships)).toEqual(['stopped']);
    expect(crewOf(done, 'stopped')).toEqual(['crew']);
    expect(ids(done.table.missions[1].ships)).toEqual(['staffed']);
    expect(lastText(done)).toContain('placed Invented Ship stopped at Invented Base');
  });

  it('places a ship with no personnel aboard, and takes no ship at a planet mission', () => {
    const empty = run(start([ship('empty', [equipment('gear')])]), useOf('el'), { type: 'effectStep', shipId: 'empty', missionIndex: 0 });
    expect(ids(empty.table.missions[0].ships)).toEqual(['empty']);
    const planet = run(start([ship('empty')], undefined, 'p'), useOf('el'));
    expect(send(planet, { type: 'effectStep', shipId: 'empty', missionIndex: 0 })).toBe(planet);
  });
});

describe('Emergency Repairs (#2623)', () => {
  const damage = card('dmg', {
    type: 'event',
    name: 'invented damage',
    originalName: 'Invented Damage',
    gametext: 'Damage - This ship is Range -2.',
  });
  const start = (span = '4') =>
    table({ hand: [interrupt('er1', 'Emergency Repairs'), interrupt('er2', 'Emergency Repairs')] }, [
      { mission: mission('m0', 'Invented Far', 's', span), ships: [ship('far', [], { placedOn: [damage] })] },
      { mission: mission('m1', 'Invented Near', 's', '2'), ships: [ship('near', [], { placedOn: [{ ...damage, id: 'dmg2' }] })] },
    ]);

  it('offers its two modelled orders, the first one unmodelled, with its requirement', () => {
    const game = start();
    expect([offered(game, 'er1', 0), offered(game, 'er1', 1), offered(game, 'er1', 2)]).toEqual([false, true, true]);
    expect(holds(game, 'er1', 1)).toBe(true);
    expect(holds(start('3'), 'er1', 1)).toBe(false);
  });

  it('shows its requirement as met, or not, on the use too', () => {
    expect(pendingOrderOf(run(start(), useOf('er1', 1)))?.condition?.status).toBe('met');
    expect(pendingOrderOf(run(start('3'), useOf('er1', 1)))?.condition?.status).toBe('notMet');
  });

  it('removes a Damage card on the picked ship at a span 4 mission from the game', () => {
    const used = run(start(), useOf('er1', 1));
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('removeDamage');
    expect(send(used, { type: 'effectStep', ids: ['dmg2'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['dmg'] });
    expect(pendingOrderOf(done)).toBeNull();
    const removed = done.table.discard.find((c) => c.id === 'dmg');
    expect(removed?.removedFromGame).toBe(true);
    expect(done.table.missions[1].ships[0].placedOn?.map((c) => c.id)).toEqual(['dmg2']);
    expect(lastText(done)).toContain('removed Invented Damage from Invented Ship far from the game');
  });

  it('with no Damage card on a ship at a span 4 mission, removes none and names where it looked', () => {
    const done = run(start('3'), useOf('er1', 1), { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.missions[0].ships[0].placedOn?.map((c) => c.id)).toEqual(['dmg']);
    expect(lastText(done)).toContain('removed no Damage card from your ship at a mission with span 4 or more');
    expect(isEffectStepRecord({ step: 'removeDamage', from: 'your ship' })).toBe(true);
    expect(isEffectStepRecord({ step: 'removeDamage', from: '' })).toBe(false);
  });

  it('makes the picked ship at a span 4 mission Range +4 until the next turn', () => {
    const used = run(start(), useOf('er2', 2));
    expect(send(used, { type: 'effectStep', ids: ['near'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['far'] });
    const far = done.table.missions[0].ships[0];
    expect(shipRangeOnTable(done.table, far)).toBe(11);
    expect(run(done, { type: 'nextTurn' }).table.turnTimed ?? []).toEqual([]);
  });
});
