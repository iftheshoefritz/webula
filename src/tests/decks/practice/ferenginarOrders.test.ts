// Issue #3042 (18a-1 of #2834): three orders on the cards beneath Ferenginar. Ishka Moogie, Zek The Grand Nagus, Nog
// Drill Instructor and Ferenginar Financial Hub are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { isEffectStepRecord, type PlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { exchangedEventsOf, placedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ISHKA = 'Ishka Moogie';
const ZEK = 'Zek The Grand Nagus';
const NOG = 'Nog Drill Instructor';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    cost: '1',
    gametext: '',
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, affiliation: string): CardInstance =>
  card(id, { type: 'personnel', affiliation, species: 'Human', skills: 'Physics', integrity: '5', cunning: '5', strength: '5' });
const equipment = (id: string) => card(id, { type: 'equipment' });
const event = (id: string) => card(id, { type: 'event' });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};

// The orders segment: `awayTeam` at Ferenginar Financial Hub (slot 0), a headquarters mission, with `beneath` beneath
// it, unless `noFerenginar`.
function table(awayTeam: CardInstance[], beneath: CardInstance[], over: Partial<TableState> = {}, noFerenginar = false): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0 && !noFerenginar
          ? real('Ferenginar Financial Hub', 'ferenginar')
          : card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: i === 0 ? beneath : [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState, id: string) => availableOrdersOf(s).some((o) => o.instance.id === id);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastSteps = (s: GameState): PlayEffectRecord | undefined => {
  const entry = s.log[s.log.length - 1];
  const effect = entry && 'effect' in entry ? entry.effect : undefined;
  return effect && 'steps' in effect ? effect : undefined;
};
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.orderStep;

describe('Ishka Moogie (#3042)', () => {
  it('quotes the Order', () => {
    expect(orderModelsOf(ISHKA).map((m) => m.text)).toEqual([
      'Examine the top card of your deck and exchange it with a card beneath your {Ferenginar}.',
    ]);
  });

  it('shows the top card with the cards beneath Ferenginar, and exchanges it with the one the player picks', () => {
    const s = initialGameState(
      table([real(ISHKA, 'ishka')], [event('under-1'), equipment('under-2')], { drawDeck: [event('top'), event('next')] }),
    );
    expect(offered(s, 'ishka')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'ishka', order: 0 });
    const step = panelOf(used);
    expect(step).toMatchObject({
      step: 'orderCost',
      task: 'Exchange the top card of your deck with a card beneath your Ferenginar',
      count: 2,
    });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(ids(step.cards)).toEqual(['top', 'under-1', 'under-2']);
    expect(step.accepts?.(['top', 'under-2'])).toBe(true);
    expect(step.accepts?.(['under-1', 'under-2'])).toBe(false);
    expect(step.accepts?.([])).toBe(false);
    // A card that is not beneath Ferenginar is refused, and so is no pick.
    expect(run(used, { type: 'effectStep', ids: ['next'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['under-2'] });
    expect(ids(done.table.drawDeck)).toEqual(['under-2', 'next']);
    expect(ids(done.table.missions[0].underMission)).toEqual(['under-1', 'top']);
    expect(gameLogText(done.log)).toMatch(
      /exchanged top from the top of the draw deck with under-2 from beneath Ferenginar Financial Hub; under-2 goes on top of the draw deck/,
    );
    const effect = lastSteps(done);
    expect(effect?.steps.every((r) => isEffectStepRecord(r))).toBe(true);
    expect(exchangedEventsOf(done.table, effect)).toEqual([
      {
        kind: 'exchanged',
        original: [{ id: 'top', name: 'top' }],
        replacement: [{ id: 'under-2', name: 'under-2' }],
        originalPlace: 'drawDeckTop',
        replacementPlace: 'beneathMission',
      },
    ]);
  });

  it('has no effect with nothing beneath Ferenginar', () => {
    const s = initialGameState(table([real(ISHKA, 'ishka')], [], { drawDeck: [event('top')] }));
    const used = run(s, { type: 'useOrder', id: 'ishka', order: 0 });
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', count: 0, noPick: true });
    expect(run(used, { type: 'effectStep', ids: ['top'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(ids(done.table.drawDeck)).toEqual(['top']);
    expect(gameLogText(done.log)).toMatch(/exchanged no card/);
  });
});

describe('Zek The Grand Nagus (#3042)', () => {
  const zekTable = (top: CardInstance, noFerenginar = false) =>
    initialGameState(table([real(ZEK, 'zek')], [event('under')], { drawDeck: [top, event('next')] }, noFerenginar));

  it('quotes the Order', () => {
    expect(orderModelsOf(ZEK).map((m) => m.text)).toEqual([
      'Stop this card to reveal the top card of your deck. If it is a [Fer] personnel, draw it; otherwise, place it beneath your {Ferenginar}.',
    ]);
  });

  it('stops him, reveals the top card, and draws it when it is a [Fer] personnel', () => {
    const s = zekTable(person('ferengi', 'Ferengi'));
    expect(offered(s, 'zek')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'zek', order: 0 });
    expect(used.table.missions[0].awayTeam[0].stopped).toBe(true);
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', task: 'Reveal the top card of your deck', action: 'Reveal' });
    const done = run(used, { type: 'effectStep' });
    expect(ids(done.table.hand)).toEqual(['ferengi']);
    expect(ids(done.table.drawDeck)).toEqual(['next']);
    expect(ids(done.table.missions[0].underMission)).toEqual(['under']);
    expect(gameLogText(done.log)).not.toMatch(/beneath/);
  });

  it('otherwise places it beneath Ferenginar: a personnel of another affiliation, or a card of another type', () => {
    for (const top of [person('human', 'Federation'), event('top-event')]) {
      const done = run(zekTable(top), { type: 'useOrder', id: 'zek', order: 0 }, { type: 'effectStep' });
      expect(done.table.hand).toEqual([]);
      expect(ids(done.table.drawDeck)).toEqual(['next']);
      expect(ids(done.table.missions[0].underMission)).toEqual(['under', top.id]);
      expect(gameLogText(done.log)).toMatch(new RegExp(`placed ${top.id} beneath Ferenginar Financial Hub`));
      const effect = lastSteps(done);
      expect(effect?.steps.every((r) => isEffectStepRecord(r))).toBe(true);
      expect(placedEventsOf(done.table, effect)).toEqual([
        { kind: 'placed', cards: [{ id: top.id, name: top.id }], to: 'beneathMission', missionIndex: 0 },
      ]);
    }
  });

  it('leaves it on top of the deck with no Ferenginar', () => {
    const done = run(zekTable(event('top-event'), true), { type: 'useOrder', id: 'zek', order: 0 }, { type: 'effectStep' });
    expect(ids(done.table.drawDeck)).toEqual(['top-event', 'next']);
    expect(done.table.hand).toEqual([]);
  });
});

describe('Nog Drill Instructor (#3042)', () => {
  const captives = [person('captive-0', 'Klingon'), person('captive-1', 'Romulan')];
  const nogTable = (beneath: CardInstance[]) => initialGameState(table([real(NOG, 'nog')], beneath, { brig: captives }));

  it('quotes the Order', () => {
    expect(orderModelsOf(NOG).map((m) => m.text)).toEqual([
      'Discard an equipment from beneath your {Ferenginar} to place a captive you command at your headquarters mission. You may do this only once each turn.',
    ]);
  });

  it('is offered only while an equipment is beneath Ferenginar', () => {
    expect(offered(nogTable([event('under')]), 'nog')).toBe(false);
    expect(offered(nogTable([event('under'), equipment('gear')]), 'nog')).toBe(true);
  });

  it('discards the equipment, then places the captive the player picks at the headquarters mission, once each turn', () => {
    const s = nogTable([event('under'), equipment('gear')]);
    // The event beneath Ferenginar does not pay the cost.
    expect(run(s, { type: 'useOrder', id: 'nog', order: 0, ids: ['under'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'nog', order: 0, ids: ['gear'] });
    expect(ids(used.table.missions[0].underMission)).toEqual(['under']);
    expect(ids(used.table.discard)).toEqual(['gear']);
    const done = run(used, { type: 'effectStep', ids: ['captive-1'] });
    expect(ids(done.table.brig)).toEqual(['captive-0']);
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['nog', 'captive-1']);
    // "You may do this only once each turn."
    const again = {
      ...done,
      table: { ...done.table, missions: done.table.missions.map((m, i) => (i === 0 ? { ...m, underMission: [equipment('gear-2')] } : m)) },
    };
    expect(offered(again, 'nog')).toBe(false);
  });
});
