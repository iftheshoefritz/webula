import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { downloadTakes, playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { instructionOf, type Instruction } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2877 (part of #2794, #2760): three "When you play" clauses of the shipped decks, a download counted from a
// discard or from the missions, and a choice of four. The titles and their texts are real; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'non-aligned', ...row });
const deckCard = (id: string, name: string, type: string, row: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...row }, { face: 'down' });
const handCard = (id: string, name: string, icons: string) =>
  card(id, { type: 'equipment', name: name.toLowerCase(), originalName: name, icons });

const DECK = [
  deckCard('event', 'Invented Event', 'event'),
  deckCard('event2', 'Invented Event', 'event'),
  deckCard('maneuver', 'Invented Maneuver Event', 'event', { keywords: 'Maneuver.' }),
  deckCard('maneuver2', 'Other Maneuver Event', 'event', { keywords: 'Maneuver.' }),
  deckCard('interrupt', 'Invented Interrupt', 'interrupt'),
  deckCard('maqship', 'Invented Raider', 'ship', { icons: '[Maq]', unique: 'N' }),
  deckCard('uniqueship', 'Invented Flagship', 'ship', { unique: 'Y' }),
  deckCard('equipment', 'Invented Phaser', 'equipment'),
];
const DILEMMAS = [card('d1', { type: 'dilemma', name: 'one' }), card('d2', { type: 'dilemma', name: 'two' })];

const mission = (i: number, mirror: boolean) =>
  card(`m${i}`, {
    type: 'mission',
    name: `mission ${i}`,
    originalName: `Mission ${i}`,
    missiontype: i === 4 ? 'h' : 'p',
    ...(mirror ? { keywords: 'Mirror.' } : {}),
  });

function table(hand: CardInstance[], mirrors = 0): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: DECK,
    dilemmaPile: DILEMMAS,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i, i < mirrors),
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const SHIP_ROW = { zone: 'shipRow', missionIndex: 0 } as const;
const play = (t: TableState, id: string, to: typeof AWAY_TEAM | typeof SHIP_ROW = AWAY_TEAM): GameState =>
  send(initialGameState(t), { type: 'move', id, to });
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
  ).result.current.playedStep;
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string, choices: number[] = []) =>
  playStagesOf(model(name), choices).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const passingOf = (steps: Instruction[]) => {
  const of = instructionOf(steps, 'download')?.of;
  return DECK.filter((c) => of?.kind === 'test' && downloadTakes(of, c.card)).map((c) => c.id);
};
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const AMAROS = 'Amaros Freedom Fighter';
const REGENCY = 'Regency 1 Alliance Flagship';
const ORFIL = 'Orfil Quinteros';

describe('the "when you play" clauses of #2877', () => {
  it.each([
    [
      AMAROS,
      'When you play this personnel, you may discard any number of [Maq] cards from hand to download an equal number of cards. Those cards must have different titles and be events, interrupts or [Maq] ships.',
    ],
    [
      REGENCY,
      'When you play this ship, you may discard an [AU] card from hand to download a Maneuver event for each Mirror mission you command.',
    ],
    [
      ORFIL,
      'When you play this personnel, each player chooses one: download a non-unique ship; draw two cards; shuffle his or her deck; or shuffle his or her dilemma pile.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe(AMAROS, () => {
    const hand = () => [
      personnel('p', AMAROS),
      handCard('q1', 'Maquis Gear', '[Maq]'),
      handCard('q2', 'Maquis Kit', '[Maq]'),
      handCard('h1', 'Tricorder', ''),
    ];
    const played = () => play(table(hand()), 'p');

    it('a "may" discard, then the download of events, interrupts or [Maq] ships', () => {
      expect(stages(AMAROS)).toEqual([
        { step: 'discard', may: true },
        { step: 'download', may: true },
      ]);
      expect(passingOf(model(AMAROS).steps)).toEqual(['event', 'event2', 'maneuver', 'maneuver2', 'interrupt', 'maqship']);
    });

    it('a Skip of the discard runs no download', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual(['q1', 'q2', 'h1']);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('the panel offers any number of the [Maq] cards of the hand', () => {
      expect(panelOf(played())).toMatchObject({ step: 'orderCost', upTo: true, count: 2, cards: [{ id: 'q1' }, { id: 'q2' }] });
    });

    it('refuses a card that is not [Maq]', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['h1'] }).table).toBe(game.table);
    });

    it('downloads as many cards as it discarded, of different titles', () => {
      const discarded = send(played(), { type: 'effectStep', ids: ['q1', 'q2'] });
      expect(ids(discarded.table.discard)).toEqual(['q1', 'q2']);
      expect(panelOf(discarded)).toMatchObject({ step: 'downloadCards', max: 2 });
      // Two of one title, or three cards, are refused.
      expect(send(discarded, { type: 'effectStep', ids: ['event', 'event2'] }).table).toBe(discarded.table);
      expect(send(discarded, { type: 'effectStep', ids: ['event', 'interrupt', 'maqship'] }).table).toBe(discarded.table);
      const took = send(discarded, { type: 'effectStep', ids: ['event', 'maqship'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'event', 'maqship']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });

    it('a discard of one card downloads one', () => {
      const discarded = send(played(), { type: 'effectStep', ids: ['q2'] });
      expect(send(discarded, { type: 'effectStep', ids: ['event', 'interrupt'] }).table).toBe(discarded.table);
      expect(ids(send(discarded, { type: 'effectStep', ids: ['interrupt'] }).table.hand)).toEqual(['q1', 'h1', 'interrupt']);
    });

    it('a discard of none downloads none', () => {
      const discarded = send(played(), { type: 'effectStep', ids: [] });
      expect(panelOf(discarded)).toMatchObject({ step: 'downloadCards', max: 0, noneText: 'You discarded no card: nothing to download.' });
    });
  });

  describe(REGENCY, () => {
    const ship = () => card('r1', { type: 'ship', name: REGENCY.toLowerCase(), originalName: REGENCY, affiliation: 'klingon' });
    const played = (mirrors: number, hand: CardInstance[] = [handCard('au', 'Terran Gear', '[AU]'), handCard('h1', 'Tricorder', '')]) =>
      play(table([ship(), ...hand], mirrors), 'r1', SHIP_ROW);

    it('a "may" discard of an [AU] card, then the download of Maneuver events', () => {
      expect(stages(REGENCY)).toEqual([
        { step: 'discard', may: true },
        { step: 'download', may: true },
      ]);
      expect(passingOf(model(REGENCY).steps)).toEqual(['maneuver', 'maneuver2']);
    });

    it('a Skip of the discard runs no download', () => {
      const skipped = send(played(2), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual(['au', 'h1']);
    });

    it('with no [AU] card in the hand the discard cannot be paid', () => {
      const game = played(2, [handCard('h1', 'Tricorder', '')]);
      expect(send(game, { type: 'effectStep', ids: ['h1'] }).table).toBe(game.table);
    });

    it('downloads one Maneuver event for each Mirror mission', () => {
      const discarded = send(played(2), { type: 'effectStep', ids: ['au'] });
      expect(ids(discarded.table.discard)).toEqual(['au']);
      expect(panelOf(discarded)).toMatchObject({ step: 'downloadCards', max: 2 });
      const took = send(discarded, { type: 'effectStep', ids: ['maneuver', 'maneuver2'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'maneuver', 'maneuver2']);
    });

    it('with one Mirror mission, one', () => {
      const discarded = send(played(1), { type: 'effectStep', ids: ['au'] });
      expect(send(discarded, { type: 'effectStep', ids: ['maneuver', 'maneuver2'] }).table).toBe(discarded.table);
      expect(ids(send(discarded, { type: 'effectStep', ids: ['maneuver'] }).table.hand)).toEqual(['h1', 'maneuver']);
    });

    it('with no Mirror mission, none', () => {
      const discarded = send(played(0), { type: 'effectStep', ids: ['au'] });
      expect(panelOf(discarded)).toMatchObject({
        step: 'downloadCards',
        max: 0,
        noneText: 'You command no such mission: nothing to download.',
      });
    });
  });

  describe(ORFIL, () => {
    const played = () => play(table([personnel('p', ORFIL), handCard('h1', 'Tricorder', '')]), 'p');

    it('a choice that is no "may", then the stages of the option picked', () => {
      expect(stages(ORFIL)).toEqual([{ step: 'option', may: false }]);
      expect(stages(ORFIL, [0]).slice(1)).toEqual([{ step: 'download', may: true }]);
      expect(stages(ORFIL, [1]).slice(1)).toEqual([{ step: 'draw', may: false }]);
      expect(stages(ORFIL, [2]).slice(1)).toEqual([{ step: 'shuffle', may: false }]);
      expect(stages(ORFIL, [3]).slice(1)).toEqual([{ step: 'shuffle', may: false }]);
      expect(passingOf(instructionOf(model(ORFIL).steps, 'chooseOne')!.options[0].steps)).toEqual(['maqship']);
    });

    it('has no Skip of the choice', () => {
      const game = played();
      expect(send(game, { type: 'effectSkip' })).toBe(game);
    });

    it('downloads a non-unique ship', () => {
      const chose = send(played(), { type: 'effectStep', option: 0 });
      expect(send(chose, { type: 'effectStep', ids: ['uniqueship'] }).table).toBe(chose.table);
      const took = send(chose, { type: 'effectStep', ids: ['maqship'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'maqship']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });

    it('or draws two cards', () => {
      const chose = send(played(), { type: 'effectStep', option: 1 });
      const drew = send(chose, { type: 'effectStep' });
      expect(drew.table.hand).toHaveLength(3);
      expect(drew.table.drawDeck).toHaveLength(DECK.length - 2);
      expect(pendingPlayEffectOf(drew)).toBeNull();
    });

    it.each([
      [2, 'drawDeck'],
      [3, 'dilemmaPile'],
    ] as const)('option %i shuffles the %s', (option, pile) => {
      const chose = send(played(), { type: 'effectStep', option });
      const shuffled = send(chose, { type: 'effectStep' });
      expect(pendingPlayEffectOf(shuffled)).toBeNull();
      expect(ids(shuffled.table[pile]).sort()).toEqual(ids(pile === 'drawDeck' ? DECK : DILEMMAS).sort());
      expect(ids(shuffled.table.hand)).toEqual(['h1']);
    });
  });
});
