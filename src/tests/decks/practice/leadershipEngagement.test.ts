import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { beginEngagement, destroyThis, stagesOf } from '../../../lib/effectSteps';
import { orderModelOf } from '../../../lib/orderModels';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #2653: Point Blank Strike and Precise Attack, engagements (#2650) that stay in the core, with the "Otherwise"
// steps of a combat step. "Plays in your core. Order - Begin an engagement involving your ship with your Leadership
// personnel aboard. That ship is Weapons +4. If you win, place this event on an opponent's ship involved. Otherwise,
// destroy this event. Damage - This ship is Weapons -2." (Point Blank Strike) and the same with "Weapons +2" and
// "Damage - This ship is Range -2." (Precise Attack). Rulebook › Other Important Rules › Engagements, p. 14: "If the
// totals are tied, there is no winner." The ships and personnel are invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const order = (weapons: number) =>
  `Begin an engagement involving your ship with your Leadership personnel aboard. That ship is Weapons +${weapons}. If you win, place this event on an opponent's ship involved. Otherwise, destroy this event.`;
const PBS = order(4);
const PA = order(2);
const BY_HAND = "place this event on an opponent's ship involved";

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, skills = 'Security', stopped = false): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: 'federation',
      icons,
      skills,
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[], extra: Partial<CardInstance> = {}): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'federation',
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew, ...extra },
  );
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a' });
const event = (id: string, title: string, text: string, damage: string) =>
  card(id, {
    type: 'event',
    name: title.toLowerCase(),
    originalName: title,
    keywords: 'Maneuver.',
    gametext: `Plays in your core. Order - ${text} ${damage}`,
  });

const PBS_CARD = event('pbs', 'Point Blank Strike', PBS, 'Damage - This ship is Weapons -2.');
const PA_CARD = event('pa', 'Precise Attack', PA, 'Damage - This ship is Range -2.');

// The crew of a staffed ship: a Leadership personnel with [Cmd], and a [Stf].
const LEADER = () => person('ld', '[Cmd]', 'Leadership');
const STAFF = () => person('st', '[Stf]');

// Mission 0 a space mission with `ships`; mission 1 a headquarters with `hqShips`.
function table(ships: CardInstance[], hqShips: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [PBS_CARD, PA_CARD],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Nebula', 's') : i === 1 ? mission('hq', 'Earth', 'h') : null,
      ships: i === 0 ? ships : i === 1 ? hqShips : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use = (id: string): GameAction => ({ type: 'useOrder', id, order: 0 });
const begin = (shipId = 's1'): GameAction => ({ type: 'effectStep', missionIndex: 0, shipId });
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const next: GameAction = { type: 'effectStep' };
const offered = (t: TableState, id: string) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === id);
const attributesOf = (t: TableState, id: string) =>
  shipAttributesOnTable(
    t,
    t.missions[0].ships.find((s) => s.id === id)!,
  );
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('the "Otherwise" steps of a combat step (#2653)', () => {
  const step = beginEngagement('Leadership personnel', [], [{ kind: 'score', points: 5 }], { otherwise: [destroyThis()] });

  it('runs the otherwise stages on a loss or a tie, the win stages on a win, never both', () => {
    const kinds = (choices: number[]) =>
      stagesOf([step], choices).map((s) => `${s.lead.kind}${s.lead.kind === 'combat' && s.lead.stage ? `:${s.lead.stage}` : ''}`);
    expect(kinds([])).toEqual(['combat', 'combat:result']);
    // 0 is a loss or a tie (`orderChoicesOf`).
    expect(kinds([0])).toEqual(['combat', 'combat:result', 'destroy', 'combat:end']);
    expect(kinds([1])).toEqual(['combat', 'combat:result', 'score', 'combat:end']);
  });

  it('adds no otherwise list when there is none', () => {
    expect(beginEngagement('x', [], [])).not.toHaveProperty('otherwise');
  });
});

describe('Point Blank Strike and Precise Attack (#2653)', () => {
  it('models each with its card text, no cost, and its Damage row', () => {
    for (const [title, text, weapons, damage] of [
      ['Point Blank Strike', PBS, 4, 'Damage - This ship is Weapons -2.'],
      ['Precise Attack', PA, 2, 'Damage - This ship is Range -2.'],
    ] as const) {
      expect(CARD_DEFINITIONS.find((d) => d.title === title)?.abilities.map((a) => a.clause)).toEqual([`Order - ${text}`, damage]);
      expect(orderModelOf(title, 0)?.text).toBe(text);
      expect(orderModelOf(title, 0)?.cost).toEqual([]);
      expect(orderModelOf(title, 0)?.steps).toEqual([
        {
          kind: 'combat',
          involving: { testText: 'Leadership personnel', test: [{ types: ['personnel'], skills: ['leadership'] }], count: 1 },
          engagement: { weapons },
          ifWin: [{ kind: 'removeFromGame', of: { kind: 'thisCard' } }],
          ifWinByHand: BY_HAND,
          otherwise: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
        },
      ]);
    }
  });

  it('is offered only with a staffed ship with an unstopped Leadership personnel aboard, at no headquarters', () => {
    expect(offered(table([ship('s1', [LEADER(), STAFF()])]), 'pbs')).toBe(true);
    expect(offered(table([ship('s1', [LEADER(), STAFF()])]), 'pa')).toBe(true);
    // No Leadership aboard.
    expect(offered(table([ship('s1', [person('a', '[Cmd]'), STAFF()])]), 'pbs')).toBe(false);
    // The Leadership personnel is stopped.
    expect(offered(table([ship('s1', [person('ld', '[Cmd]', 'Leadership', true), STAFF(), person('c', '[Cmd]')])]), 'pbs')).toBe(false);
    // An unstaffed ship.
    expect(offered(table([ship('s1', [LEADER()])]), 'pa')).toBe(false);
    // "You cannot begin an engagement at a headquarters mission." (p. 14)
    expect(offered(table([], [ship('s1', [LEADER(), STAFF()])]), 'pa')).toBe(false);
  });

  it('Point Blank Strike: Weapons +4 for the engagement only; a win takes it out of the core, by hand onto the opponent’s ship', () => {
    const used = run(initialGameState(table([ship('s1', [LEADER(), STAFF()])])), use('pbs'));
    // No cost: the event stays in the core.
    expect(ids(used.table.core)).toEqual(['pbs', 'pa']);
    const begun = run(used, begin());
    expect(attributesOf(begun.table, 's1').weapons).toBe(12);
    const won = run(begun, result(11));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ result: 'won', total: 12, byHand: BY_HAND });
    // The panel names the card an event, not an interrupt (Historical Monitor's, #2697).
    const panel = renderHook(() =>
      useEffectStages({
        table: won.table,
        game: won,
        data: [],
        dispatch: jest.fn(),
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    ).result.current.orderStep;
    expect(panel?.step === 'orderCost' && panel.task).toBe('Remove this event from the game');
    expect(logEntryText(won.log.at(-1)!)).toContain(`won the engagement, 12 to 11: by hand, ${BY_HAND}`);
    const placed = run(won, next);
    expect(ids(placed.table.core)).toEqual(['pa']);
    // Out of play for the player: removed from the game, as the table keeps such a card.
    expect(placed.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([['pbs', true]]);
    expect(logEntryText(placed.log.at(-1)!)).toBe("Point Blank Strike's order: removed Point Blank Strike from the game");
    expect(pendingOrderOf(placed)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'end' });
    const done = run(placed, next);
    expect(pendingOrderOf(done)).toBeNull();
    expect(attributesOf(done.table, 's1').weapons).toBe(8);
    expect(done.table.turnTimed ?? []).toEqual([]);
    const s1 = done.table.missions[0].ships[0];
    expect([s1.stopped, ...(s1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
    // Each stage has its undo.
    expect(run(done, { type: 'undo' }).table).toEqual(placed.table);
    expect(run(placed, { type: 'undo' }).table).toEqual(won.table);
  });

  it('Precise Attack: a loss or a tie destroys it, and the ship and its crew are still stopped', () => {
    for (const [opponent, outcome] of [
      [11, 'lost'],
      [10, 'tied'],
    ] as const) {
      const after = run(initialGameState(table([ship('s1', [LEADER(), STAFF()])])), use('pa'), begin(), result(opponent));
      expect(after.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', result: outcome, total: 10 });
      expect(after.table.effect?.order?.steps.at(-1)).not.toHaveProperty('byHand');
      const destroyed = run(after, next);
      expect(ids(destroyed.table.core)).toEqual(['pbs']);
      expect(destroyed.table.discard.map((c) => [c.id, !!c.removedFromGame])).toEqual([['pa', false]]);
      const done = run(destroyed, next);
      expect(pendingOrderOf(done)).toBeNull();
      const s1 = done.table.missions[0].ships[0];
      expect([s1.stopped, ...(s1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
      expect(attributesOf(done.table, 's1').weapons).toBe(8);
    }
  });

  it('Damage: the ship it is placed on is Weapons -2 (Point Blank Strike) or Range -2 (Precise Attack)', () => {
    const t = table([ship('s1', [LEADER(), STAFF()], { placedOn: [PBS_CARD] }), ship('s2', [LEADER(), STAFF()], { placedOn: [PA_CARD] })]);
    const rangeOf = (id: string) =>
      shipRangeOnTable(
        t,
        t.missions[0].ships.find((s) => s.id === id)!,
      );
    expect([attributesOf(t, 's1').weapons, rangeOf('s1')]).toEqual([6, 7]);
    expect([attributesOf(t, 's2').weapons, rangeOf('s2')]).toEqual([8, 5]);
  });
});
