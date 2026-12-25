import { readFileSync } from 'fs';
import { renderHook } from '@testing-library/react';
import { join } from 'path';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { fromDiscardToHand, score } from '../../../lib/effectSteps';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

// Issue #3061, cards of the shipped decks (#2758) with a "When you win combat …" row (Rulebook › Other Important Rules ›
// Combat and Engagements, p. 14: "The player with the higher total is the winner. If the totals are tied, there is no
// winner."). The cards under test are the rows of the card data; the combat is Just Like Old Times' (#2649), the
// engagement BaH!'s (#2650), as in `combatWin.test.ts`; the other cards are invented.

// The rows are read by hand, normalised as `parseCardData` does, as `selectAgain.test.ts` does.
const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    if (row.type !== 'dilemma') row.dilemmatype = '';
    return row;
  });
})();
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = data.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: row as unknown as CardInstance['card'], face: 'up', ...extra };
};

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, keywords = ''): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'bajoran',
    icons: '[Stf]',
    skills: 'Security',
    keywords,
    cost: '2',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a' });

const JLOT = card('jlot', {
  type: 'event',
  name: 'just like old times',
  originalName: 'Just Like Old Times',
  keywords: 'Assault.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
});
const BAH = card('bah', {
  type: 'event',
  name: 'bah!',
  originalName: 'BaH!',
  keywords: 'Maneuver.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
});
const FIGHTER = (id: string) => person(id, 'Bajoran Resistance.');
const KLI_SHIP = (crew: CardInstance[]) =>
  card(
    'k1',
    {
      type: 'ship',
      name: 'invented ship',
      originalName: 'Invented Ship',
      affiliation: 'klingon',
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew },
  );

// Mission 0 a planet with the away team `team`, and a space mission (2) with the ships `ships`.
function table(opts: {
  team?: CardInstance[];
  ships?: CardInstance[];
  discard?: CardInstance[];
  under?: CardInstance[][];
  dilemmaPile?: CardInstance[];
}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [JLOT, BAH],
    discard: opts.discard ?? [],
    dilemmaPile: opts.dilemmaPile ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? mission('m0', 'Moab IV', 'p')
          : i === 1
            ? mission('hq', 'Bajor', 'h')
            : i === 2
              ? mission('m2', 'Invented Nebula', 's')
              : null,
      ships: i === 2 ? (opts.ships ?? []) : [],
      awayTeam: i === 0 ? (opts.team ?? []) : [],
      underMission: opts.under?.[i] ?? [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
// A combat of Just Like Old Times at `missionIndex`, its score of 15 on a win, and its end.
const combat = (t: TableState, opponent: number, missionIndex = 0): GameState => {
  const begun = run(initialGameState(t), { type: 'useOrder', id: 'jlot', order: 0 }, { type: 'effectStep', missionIndex });
  const after = run(begun, { type: 'effectStep', opponentTotal: opponent });
  return run(after, ...(after.table.effect?.order?.steps.at(-1)?.step === 'combatResult' && opponent < 15 ? [next, next] : [next]));
};
// An engagement of BaH! with ship k1 at mission 2; the ship's Weapons 9 (8 + 1) against `opponent`.
const engagement = (t: TableState, opponent: number): GameState => {
  const begun = run(initialGameState(t), { type: 'useOrder', id: 'bah', order: 0 }, { type: 'effectStep', missionIndex: 2, shipId: 'k1' });
  const after = run(begun, { type: 'effectStep', opponentTotal: opponent });
  return run(after, ...(opponent < 9 ? [next, next] : [next]));
};
const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
const offerOf = (s: GameState, name: string) => {
  const offer = pendingTriggersOf(s).find((o) => o.name === name);
  expect(offer).toBeDefined();
  return offer!;
};
const take = (s: GameState, name: string): GameState => {
  let used = run(s, { type: 'useTrigger', target: offerOf(s, name).target });
  while (used.table.effect) used = run(used, next);
  return used;
};

const DAY_KANNU = 'Day Kannu Field Colonel';
const DAY_KANNU_TEXT = 'When you win combat involving this personnel, score 5 points.';

describe('Day Kannu Field Colonel (#3061)', () => {
  it('models the clause as a row of the card in play at the result of combat, not a "may"', () => {
    expect(data.find((r) => r.originalName === DAY_KANNU)?.gametext).toBe(DAY_KANNU_TEXT.toLowerCase());
    const definition = CARD_DEFINITIONS.find((d) => d.title === DAY_KANNU);
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([[DAY_KANNU_TEXT, { when: 'combat.result' }]]);
    expect(triggerRowsOf(DAY_KANNU).map((r) => [r.source, r.event.kind, r.may, r.steps])).toEqual([
      ['table', 'combatResult', false, [score(5)]],
    ]);
  });

  it('scores 5 when you win combat involving him', () => {
    const done = combat(table({ team: [FIGHTER('lu'), real('dk', DAY_KANNU)] }), 1);
    expect(done.table.score).toBe(15);
    expect(offers(done)).toEqual([DAY_KANNU]);
    const scored = take(done, DAY_KANNU);
    expect(scored.table.score).toBe(20);
    expect(offers(scored)).toEqual([]);
  });

  it('is not offered on a loss or a tie, nor when the combat does not involve him', () => {
    const team = [FIGHTER('lu'), real('dk', DAY_KANNU)];
    // Totals 5 + Day Kannu's Strength.
    const total = 5 + Number(data.find((r) => r.originalName === DAY_KANNU)!.strength);
    expect(offers(combat(table({ team }), total + 1))).toEqual([]);
    expect(offers(combat(table({ team }), total))).toEqual([]);
    // Day Kannu aboard the ship at mission 2, the combat at mission 0.
    expect(offers(combat(table({ team: [FIGHTER('lu')], ships: [KLI_SHIP([real('dk', DAY_KANNU)])] }), 1))).toEqual([]);
  });
});

const OKALA = 'Okala Ahnlo Unsung Hero';
const OKALA_TEXT = 'When you win combat involving this personnel, you may take a personnel from your discard pile into hand.';
const stepsOf = (s: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: s.table,
      game: s,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current;

describe('Okala Ahnlo Unsung Hero (#3061)', () => {
  const discard = [person('dp'), card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' })];

  it('models the clause as a "may" of the card in play at the result of combat, the take of a personnel', () => {
    expect(data.find((r) => r.originalName === OKALA)?.gametext).toBe(OKALA_TEXT.toLowerCase());
    const definition = CARD_DEFINITIONS.find((d) => d.title === OKALA);
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([[OKALA_TEXT, { when: 'combat.result' }]]);
    expect(triggerRowsOf(OKALA).map((r) => [r.source, r.event.kind, r.may, r.steps])).toEqual([
      ['table', 'combatResult', true, [fromDiscardToHand(1, 'personnel', [{ types: ['personnel'] }])]],
    ]);
  });

  it('takes the personnel the player picks from the discard pile into the hand, never another card', () => {
    const done = combat(table({ team: [FIGHTER('lu'), real('ok', OKALA)], discard }), 1);
    expect(offers(done)).toEqual([OKALA]);
    const open = run(done, { type: 'useTrigger', target: offerOf(done, OKALA).target });
    // The page asks for the pick: the personnel of the discard pile only.
    const { triggerStep } = stepsOf(open);
    expect(triggerStep).toBeDefined();
    expect((triggerStep as { cards: CardInstance[] }).cards.map((c) => c.id)).toEqual(['dp']);
    let taken = run(open, { type: 'effectStep', ids: ['dp'] });
    while (taken.table.effect) taken = run(taken, next);
    expect(taken.table.hand.map((c) => c.id)).toEqual(['dp']);
    expect(taken.table.discard.map((c) => c.id)).not.toContain('dp');
    expect(offers(taken)).toEqual([]);
  });

  it('is not offered on a loss, nor when the combat does not involve him', () => {
    expect(offers(combat(table({ team: [FIGHTER('lu'), real('ok', OKALA)], discard }), 99))).toEqual([]);
    expect(offers(combat(table({ team: [FIGHTER('lu')], ships: [KLI_SHIP([real('ok', OKALA)])], discard }), 1))).toEqual([]);
  });
});
