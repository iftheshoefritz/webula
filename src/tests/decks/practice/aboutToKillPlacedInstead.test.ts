// Issue #2881 (part 2 of #2803, batch 4b of #2763): the prevents of a dilemma's pending kill that place the personnel on
// a ship or a headquarters.
//
// Emergency Transport Unit: "When your personnel present is about to be killed, you may return this equipment to its
// owner's hand to place that personnel on your ship at this mission instead. He or she is stopped."
// Phlox Alien Physiologist: "When your personnel present is about to be killed, you may stop this personnel to prevent
// that and place that personnel on your headquarters where he or she could be played."
//
// "If the effect of a card's game text requires you to perform an action and you cannot, you must perform as much as you
// can and ignore the rest." (Rulebook v4, Glossary › actions › Effects, p. 15)
//
// The personnel about to be killed is invented, on Anneli's row; the dilemma is an invented model under a real title,
// as `aboutToKillFromPresent.test.ts` puts one.
import { act, renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { shipsThereFor } from '../../../app/decks/practice/game/placeTo';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  revealSnapshotOf,
  tableReducer,
  type CardInstance,
  type MoveTarget,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ETU = 'Emergency Transport Unit';
const PHLOX = 'Phlox Alien Physiologist';

// "Kill the last personnel." or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
const last = (s: PlayState) => {
  const u = s.unstopped();
  return [u[u.length - 1]];
};
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(last(s));
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.stop(last(s));
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented [TNG] personnel on Anneli's row, who could be played at Earth Cradle of the Federation, whose rule admits
// [TNG] cards, and not at Bajor Gift of the Prophets', which admits Bajoran cards.
const COMMON = {
  ...rowNamed('Anneli'),
  name: 'invented common',
  title: 'invented common',
  originalName: 'Invented Common',
  affiliation: 'federation',
  icons: '[tng]',
  species: 'human',
};

// The revealed dilemma with `group` at the end of the attempting group, the last of them its subject. On the crew of the
// ship at Bilana System, the fixture's other personnel moved to Moab IV; with `awayTeam`, on the away team at Moab IV,
// a planet with no ship, the fixture's personnel there moved aboard the ship at Bilana System.
const deal = (model: unknown, group: object[], { awayTeam = false } = {}): GameState => {
  setModel(model);
  const fixture = { title: TITLE, collectorsInfo: '67V005', ...(awayTeam ? { awayTeamSlot: 0 } : {}) };
  const { table } = dealRevealFixtureWithDeck(fixture, true, { crew: group, core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(group.map((c) => (c as { originalName: string }).originalName));
  const ship = table.missions[2].ships[0];
  const move = (t: TableState, c: CardInstance, to: MoveTarget) => tableReducer(t, { type: 'move', id: c.id, to });
  const moved = awayTeam
    ? ship
        .crew!.filter((c) => ours.has(c.card!.originalName!))
        .reduce<TableState>(
          (t, c) => move(t, c, { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' }),
          table.missions[0].awayTeam.reduce<TableState>((t, c) => move(t, c, { zone: 'crew', shipId: ship.id }), table),
        )
    : groupOf(table)
        .filter((c) => !ours.has(c.card!.originalName!))
        .reduce<TableState>((t, c) => move(t, c, { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' }), table);
  // The reveal's group is taken again from the away team now at Moab IV, as a 3.g response takes it (`withFacingGroup`).
  const attempt = moved.attempt!;
  const snapshot = attempt.revealSnapshot!;
  const regrouped = awayTeam
    ? {
        ...moved,
        attempt: { ...attempt, revealSnapshot: { ...snapshot, personnel: revealSnapshotOf(moved, snapshot.dilemmaId).personnel } },
      }
    : moved;
  return { ...initialGameState(regrouped), log: [flip] };
};
const groupOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idIn = (s: GameState, name: string) => groupOf(s.table).find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string) => dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target });
const where = (s: GameState, id: string) => findInstanceAnywhere(s.table, id);
const stoppedOf = (s: GameState, id: string) => !!where(s, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;
// A ship of the hand on the ship row of mission `missionIndex`.
const withShipAt = (s: GameState, missionIndex: number): GameState => {
  const ship = s.table.hand.find((c) => c.card?.type === 'ship')!;
  return { ...s, table: tableReducer(s.table, { type: 'move', id: ship.id, to: { zone: 'shipRow', missionIndex } }) };
};
// Moab IV's card turned into a headquarters mission of the row `name`.
const withHeadquarters = (s: GameState, name: string): GameState => {
  const slot = s.table.missions[0];
  const row = rowNamed(name);
  return {
    ...s,
    table: { ...s.table, missions: [{ ...slot, mission: { ...slot.mission!, card: row as never } }, ...s.table.missions.slice(1)] },
  };
};

describe('the definitions (#2881)', () => {
  it.each([
    [
      ETU,
      "When your personnel present is about to be killed, you may return this equipment to its owner's hand to place that personnel on your ship at this mission instead. He or she is stopped.",
      [{ kind: 'return', of: { kind: 'thisCard' } }],
      [{ kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' } }, to: { kind: 'aboardShipThere' } }],
      { instead: 'stop' },
    ],
    [
      PHLOX,
      'When your personnel present is about to be killed, you may stop this personnel to prevent that and place that personnel on your headquarters where he or she could be played.',
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      [
        {
          kind: 'place',
          of: { kind: 'selected', of: { kind: 'eventSubject' } },
          to: { kind: 'headquarters', whereCouldBePlayed: true },
        },
      ],
      {},
    ],
  ])('%s: an optional prevent of a pending kill, with steps', (title, text, useCost, steps, extra) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title).find((r) => r.text === text)).toMatchObject({
      source: 'table',
      may: true,
      event: { kind: 'aboutTo', byDilemma: true },
      preventsOne: true,
      useCost,
      steps,
      ...extra,
    });
  });
});

describe('Emergency Transport Unit (#2881)', () => {
  it('returns to the hand and places the personnel of the away team aboard the ship at the mission, stopped', () => {
    const s = withShipAt(deal(kills.models[0], [rowNamed(ETU), COMMON], { awayTeam: true }), 0);
    const [subject, etu] = [idIn(s, COMMON.originalName), idIn(s, ETU)];
    const ship = s.table.missions[0].ships[0].id;
    const used = take(s, ETU);
    expect(where(used, etu)?.zone).toBe('hand');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject], instead: 'stop' })]);
    const done = pressAll(used);
    expect(where(done, subject)?.zone).toEqual({ zone: 'crew', shipId: ship });
    expect(stoppedOf(done, subject)).toBe(true);
  });

  it('waits for the ship the player picks when several are at the mission', () => {
    const s = withShipAt(deal(kills.models[0], [rowNamed(ETU), COMMON]), 2);
    const subject = idIn(s, COMMON.originalName);
    const [own, other] = [true, false].map(
      (his) => s.table.missions[2].ships.find((ship) => !!ship.crew?.some((c) => c.id === subject) === his)!.id,
    );
    const used = take(s, ETU);
    expect(where(used, subject)?.zone).toEqual({ zone: 'crew', shipId: own });
    expect(shipsThereFor(used.table, subject).map((p) => p.ship.id)).toEqual([other, own]);
    // With no ship picked, or one that is not there, the stage is refused.
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', shipId: 'card-none' })).toBe(used);
    for (const shipId of [other, own]) {
      const done = pressAll(dispatch(used, { type: 'effectStep', shipId }));
      expect(where(done, subject)?.zone).toEqual({ zone: 'crew', shipId });
      expect(stoppedOf(done, subject)).toBe(true);
    }
  });

  it('shows a chip for each ship, the one he is aboard marked, and sends the ship picked', () => {
    const s = withShipAt(deal(kills.models[0], [rowNamed(ETU), COMMON]), 2);
    const subject = idIn(s, COMMON.originalName);
    const game = take(s, ETU);
    const send = jest.fn();
    const { result } = renderHook(() =>
      useEffectStages({
        table: game.table,
        game,
        data: [],
        dispatch: send,
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    );
    const step = () => result.current.triggerStep as Extract<typeof result.current.triggerStep, { step: 'orderCost' }>;
    expect(step()).toMatchObject({ step: 'orderCost', action: 'Place', noPick: true });
    expect(step().options!.map((o) => [o.text.endsWith('(aboard now)'), o.chosen])).toEqual([
      [false, true],
      [true, false],
    ]);
    act(() => step().options![1].onChoose());
    act(() => step().onPay([]));
    const own = game.table.missions[2].ships.find((ship) => ship.crew?.some((c) => c.id === subject))!.id;
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'effectStep', shipId: own }));
  });

  it('is not offered with no ship at the mission, on a stop, or with the equipment elsewhere', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(ETU), COMMON], { awayTeam: true }), ETU)).toBeUndefined();
    expect(offerOf(withShipAt(deal(stops.models[0], [rowNamed(ETU), COMMON], { awayTeam: true }), 0), ETU)).toBeUndefined();
    const s = withShipAt(deal(kills.models[0], [rowNamed(ETU), COMMON], { awayTeam: true }), 0);
    expect(offerOf(s, ETU)).toBeDefined();
    const elsewhere = tableReducer(s.table, {
      type: 'move',
      id: idIn(s, ETU),
      to: { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' },
    });
    expect(offerOf({ ...s, table: elsewhere }, ETU)).toBeUndefined();
  });
});

describe('Phlox Alien Physiologist (#2881)', () => {
  const HQ = 'Earth Cradle of the Federation';

  it('stops him to prevent the kill and places the personnel on a headquarters where he could be played', () => {
    const s = withHeadquarters(deal(kills.models[0], [rowNamed(PHLOX), COMMON]), HQ);
    const [subject, phlox] = [idIn(s, COMMON.originalName), idIn(s, PHLOX)];
    const used = take(s, PHLOX);
    expect(stoppedOf(used, phlox)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    const done = pressAll(used);
    expect(where(done, subject)?.zone).toEqual({ zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' });
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('prevents the kill with no headquarters where he could be played, and the personnel stays', () => {
    const s = withHeadquarters(deal(kills.models[0], [rowNamed(PHLOX), COMMON]), 'Bajor Gift of the Prophets');
    const subject = idIn(s, COMMON.originalName);
    const before = where(s, subject)?.zone;
    const done = pressAll(take(s, PHLOX));
    expect(where(done, subject)?.zone).toEqual(before);
  });

  it('is not offered for his own kill, on a stop, or with him stopped', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(PHLOX)]), PHLOX)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(PHLOX), COMMON]), PHLOX)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(PHLOX), COMMON]);
    expect(offerOf(s, PHLOX)).toBeDefined();
    const stopped = tableReducer(s.table, { type: 'setStopped', ids: [idIn(s, PHLOX)], stopped: true });
    expect(offerOf({ ...s, table: stopped }, PHLOX)).toBeUndefined();
  });
});
