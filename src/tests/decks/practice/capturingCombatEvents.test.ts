import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { chooseOnePayable } from '../../../app/decks/practice/orders';
import { stagesOf, type ChooseOneInstruction } from '../../../lib/effectSteps';
import { orderModelOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { resolvesOnPlay } from '../../../lib/playCost';

// Issue #2654: three events that begin combat (#2649) or an engagement (#2650), whose win puts an opponent's personnel
// in the player's brig or command. Rulebook › Other Important Rules › Combat, pp. 13–14, and › Engagements, p. 14. The
// opponent's personnel are not on the table (#2242, #1758), so the win is by hand. The events are the real cards; the
// personnel, ships and missions are invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TO_BRIG =
  "randomly select an opponent's personnel involved, then one additional personnel for each of the loser's completed missions, to be placed in your brig";
const TAKE_COMMAND =
  "randomly select an opponent's personnel involved, take command of that personnel, and place him or her aboard your [Bor] ship at that mission";
const OH = `Destroy this event to begin combat involving three of your [Vid] personnel. If you win, ${TO_BRIG}.`;
const CR = `Destroy this event to begin an engagement involving your [Vid] ship. If you win, ${TO_BRIG}.`;
const WOTC = `Destroy this event to begin combat or an engagement involving your [Bor] personnel. If you win, ${TAKE_COMMAND}.`;

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, affiliation: string, icons = '[Stf]', stopped = false): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation,
      icons,
      skills: 'Medical',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    stopped ? { stopped: true } : {},
  );
const ship = (id: string, affiliation: string, crew: CardInstance[]): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation,
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '6',
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, missiontype: string) =>
  card(id, { type: 'mission', name: `invented mission ${id}`, originalName: `Invented Mission ${id}`, missiontype, quadrant: 'd' });
const event = (id: string, title: string, text: string, keywords: string) =>
  card(id, { type: 'event', name: title.toLowerCase(), originalName: title, keywords, gametext: text });

const OH_CARD = event('oh', 'Organ Harvesting', `Plays in your core. Order - ${OH}`, 'Assault. Capture.');
const CR_CARD = event('cr', 'Culling Raid', `Order - ${CR}`, 'Capture. Maneuver.');
const WOTC_CARD = event('wotc', 'The Will of the Collective', `Plays in your core. Order - ${WOTC}`, 'Assault. Maneuver.');

// Mission 0 a planet mission with `awayTeam` and `ships`; mission 1 a headquarters with `hqTeam`.
function table(awayTeam: CardInstance[], ships: CardInstance[] = [], hqTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [OH_CARD, CR_CARD, WOTC_CARD],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'p') : i === 1 ? mission('hq', 'h') : null,
      ships: i === 0 ? ships : [],
      awayTeam: i === 0 ? awayTeam : i === 1 ? hqTeam : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use = (id: string): GameAction => ({ type: 'useOrder', id, order: 0 });
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const next: GameAction = { type: 'effectStep' };
const offered = (t: TableState, id: string) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === id);
const finish = (state: GameState) => {
  let done = state;
  for (let i = 0; i < 3 && pendingOrderOf(done); i++) done = run(done, next);
  return done;
};
const vid = (n: number, stoppedAt = -1) => Array.from({ length: n }, (_, i) => person(`v${i}`, 'vidiian', '[Stf]', i === stoppedAt));
const VID_STAFF = () => [person('vc', 'vidiian', '[Cmd]'), person('vs', 'vidiian')];
const BOR_STAFF = () => [person('bc', 'borg', '[Cmd]'), person('bs', 'borg')];

describe('Organ Harvesting (#2654): "Plays in your core. Order - ' + OH + '"', () => {
  it('models the order with its card text, the win by hand', () => {
    expect(cardDefinitionOf('Organ Harvesting')?.abilities.map((a) => a.clause)).toEqual([`Order - ${OH}`]);
    const row = orderModelOf('Organ Harvesting', 0);
    expect(row?.text).toBe(OH);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    expect(row?.steps).toEqual([
      {
        kind: 'combat',
        involving: { testText: 'three of your [Vid] personnel', test: [{ types: ['personnel'], affiliations: ['vidiian'] }], count: 3 },
        ifWin: [],
        ifWinByHand: TO_BRIG,
      },
    ]);
    expect(resolvesOnPlay(OH_CARD.card)).toBe(false);
  });

  it('is offered only with three unstopped [Vid] personnel at a mission that is no headquarters', () => {
    expect(offered(table(vid(3)), 'oh')).toBe(true);
    expect(offered(table(vid(2)), 'oh')).toBe(false);
    expect(offered(table(vid(3, 1)), 'oh')).toBe(false);
    expect(offered(table([...vid(2), person('b', 'borg')]), 'oh')).toBe(false);
    // "You cannot begin combat at a headquarters mission." (Combat, p. 14)
    expect(offered(table([], [], vid(3)), 'oh')).toBe(false);
  });

  it('keeps the by-hand brig on a win only, and stops everyone involved on a win, a loss and a tie', () => {
    const begun = run(initialGameState(table(vid(3))), use('oh'), { type: 'effectStep', missionIndex: 0 });
    expect(begun.table.discard.map((c) => c.id)).toEqual(['oh']);
    for (const [opponent, outcome] of [
      [14, 'won'],
      [16, 'lost'],
      [15, 'tied'],
    ] as const) {
      const after = run(begun, result(opponent));
      const record = after.table.effect?.order?.steps.at(-1);
      expect(record).toMatchObject({ step: 'combatResult', total: 15, result: outcome });
      expect(record && 'byHand' in record ? record.byHand : undefined).toBe(outcome === 'won' ? TO_BRIG : undefined);
      const done = finish(after);
      expect(pendingOrderOf(done)).toBeNull();
      expect(done.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    }
    const won = run(begun, result(14));
    expect(logEntryText(won.log.at(-1)!)).toContain(`won the combat, 15 to 14: by hand, ${TO_BRIG}`);
    expect(JSON.parse(JSON.stringify(won)).log.every(isRecordEntry)).toBe(true);
  });
});

describe('Culling Raid (#2654): "Order - ' + CR + '"', () => {
  it('models the order with its card text, and resolves on play, having no "Plays in your core"', () => {
    expect(cardDefinitionOf('Culling Raid')?.abilities.map((a) => a.clause)).toEqual([`Order - ${CR}`]);
    const row = orderModelOf('Culling Raid', 0);
    expect(row?.text).toBe(CR);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    expect(row?.steps).toEqual([
      {
        kind: 'combat',
        involving: { testText: '[Vid] ship', test: [{ types: ['ship'], affiliations: ['vidiian'] }], count: 1 },
        ifWin: [],
        ifWinByHand: TO_BRIG,
        engagement: {},
      },
    ]);
    expect(resolvesOnPlay(CR_CARD.card)).toBe(true);
  });

  it('is offered only with a staffed [Vid] ship at a mission that is no headquarters', () => {
    expect(offered(table([], [ship('vs1', 'vidiian', VID_STAFF())]), 'cr')).toBe(true);
    // Not staffed: one [Stf] personnel for [Cmd][Stf].
    expect(offered(table([], [ship('vs1', 'vidiian', [person('vs', 'vidiian')])]), 'cr')).toBe(false);
    expect(offered(table([], [ship('bs1', 'borg', BOR_STAFF())]), 'cr')).toBe(false);
    expect(offered(table(vid(3)), 'cr')).toBe(false);
  });

  it('totals Weapons against the Shields entered, and stops the ship and its crew', () => {
    const begun = run(initialGameState(table([], [ship('vs1', 'vidiian', VID_STAFF())])), use('cr'), {
      type: 'effectStep',
      missionIndex: 0,
      shipId: 'vs1',
    });
    expect(begun.table.discard.map((c) => c.id)).toEqual(['cr']);
    const won = run(begun, result(5));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({
      step: 'combatResult',
      engagement: true,
      total: 6,
      result: 'won',
      byHand: TO_BRIG,
    });
    const lost = run(begun, result(7));
    expect(lost.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', total: 6, result: 'lost' });
    for (const after of [won, lost]) {
      const done = finish(after);
      expect(pendingOrderOf(done)).toBeNull();
      const vs1 = done.table.missions[0].ships[0];
      expect([vs1.stopped, ...(vs1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
    }
  });
});

describe('The Will of the Collective (#2654): "Plays in your core. Order - ' + WOTC + '"', () => {
  const choice = () => orderModelOf('The Will of the Collective', 0)!.steps[0] as ChooseOneInstruction;

  it('models the choice of combat or an engagement, the win by hand', () => {
    expect(cardDefinitionOf('The Will of the Collective')?.abilities.map((a) => a.clause)).toEqual([`Order - ${WOTC}`]);
    const row = orderModelOf('The Will of the Collective', 0);
    expect(row?.text).toBe(WOTC);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    const involving = { testText: '[Bor] personnel', test: [{ types: ['personnel'], affiliations: ['borg'] }], count: 1 };
    expect(choice().options).toEqual([
      { text: 'begin combat', steps: [{ kind: 'combat', involving, ifWin: [], ifWinByHand: TAKE_COMMAND }] },
      { text: 'begin an engagement', steps: [{ kind: 'combat', involving, ifWin: [], ifWinByHand: TAKE_COMMAND, engagement: {} }] },
    ]);
    const kinds = (choices: number[]) =>
      stagesOf(row!.steps, choices).map((s) => (s.lead.kind === 'combat' ? (s.lead.stage ?? 'begin') : s.lead.kind));
    expect(kinds([0, 1])).toEqual(['chooseOne', 'begin', 'result', 'end']);
    expect(kinds([1, 0])).toEqual(['chooseOne', 'begin', 'result', 'end']);
  });

  it('offers each option only while a group may begin it', () => {
    const team = table(BOR_STAFF());
    expect(offered(team, 'wotc')).toBe(true);
    expect(choice().options.map((o) => chooseOnePayable(team, o, 'wotc'))).toEqual([true, false]);
    const crewed = table([], [ship('bs1', 'borg', BOR_STAFF())]);
    expect(choice().options.map((o) => chooseOnePayable(crewed, o, 'wotc'))).toEqual([true, true]);
    expect(offered(table(vid(3)), 'wotc')).toBe(false);
    expect(offered(table([], [], BOR_STAFF()), 'wotc')).toBe(false);
  });

  it('runs an engagement through to its end, and undoes each stage', () => {
    const start = initialGameState(table([], [ship('bs1', 'borg', BOR_STAFF())]));
    const used = run(start, use('wotc'));
    const picked = run(used, { type: 'effectStep', option: 1 });
    const begun = run(picked, { type: 'effectStep', missionIndex: 0, shipId: 'bs1' });
    expect(begun.table.discard.map((c) => c.id)).toEqual(['wotc']);
    const won = run(begun, result(5));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({
      step: 'combatResult',
      engagement: true,
      total: 6,
      result: 'won',
      byHand: TAKE_COMMAND,
    });
    expect(logEntryText(won.log.at(-1)!)).toContain(`by hand, ${TAKE_COMMAND}`);
    const done = finish(won);
    expect(pendingOrderOf(done)).toBeNull();
    const bs1 = done.table.missions[0].ships[0];
    expect([bs1.stopped, ...(bs1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
    expect(run(done, { type: 'undo' }).table).toEqual(won.table);
    expect(run(won, { type: 'undo' }).table).toEqual(begun.table);
    // A reload mid-engagement keeps the option picked.
    const reloaded = JSON.parse(JSON.stringify(begun)) as GameState;
    expect(run(reloaded, result(5)).table).toEqual(won.table);
  });

  it('runs combat with the crew, which stops the crew, not the ship', () => {
    const t = table([], [ship('bs1', 'borg', BOR_STAFF())]);
    const won = run(
      initialGameState(t),
      use('wotc'),
      { type: 'effectStep', option: 0 },
      { type: 'effectStep', missionIndex: 0, shipId: 'bs1' },
      result(9),
    );
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', total: 10, result: 'won', byHand: TAKE_COMMAND });
    const done = finish(won);
    const bs1 = done.table.missions[0].ships[0];
    expect([bs1.stopped ?? false, ...(bs1.crew ?? []).map((c) => c.stopped)]).toEqual([false, true, true]);
  });
});
