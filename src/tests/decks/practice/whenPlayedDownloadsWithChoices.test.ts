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

// Issue #2849 (part of #2793, #2760): eight "When you play this personnel" downloads of the shipped decks, the second
// half of #2793, with a "may" cost before the download, or a "choose one" of a play model. The titles and their texts
// are real; every other card is invented.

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
const mission = (i: number) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p' });

const DECK = [
  deckCard('event', 'Invented Event', 'event'),
  deckCard('maneuver', 'Invented Maneuver Event', 'event', { keywords: 'Maneuver.' }),
  deckCard('tn', 'Invented Station Personnel', 'personnel', { icons: '[TN]' }),
  deckCard('weapon', 'Invented Phaser', 'equipment', { keywords: 'Hand Weapon.' }),
  deckCard('weapon2', 'Invented Disruptor', 'equipment', { keywords: 'Hand Weapon.' }),
  deckCard('relic', 'Invented Relic Weapon', 'equipment', { keywords: 'Artifact. Hand Weapon.' }),
  deckCard('romulus', 'How Would You Like a Trip to Romulus?', 'event', { title: 'How Would You Like a Trip to Romulus?' }),
  deckCard('picard', 'Jean-Luc Picard Invented Captain', 'personnel', { title: 'Jean-Luc Picard' }),
  deckCard('ship', 'Invented Ship', 'ship'),
  deckCard('interrupt', 'Invented Interrupt', 'interrupt'),
];

const FERENGINAR = card('ferenginar', {
  type: 'mission',
  name: 'ferenginar financial hub',
  originalName: 'Ferenginar Financial Hub',
  title: 'Ferenginar',
  missiontype: 'p',
});
const DAMAGE = card('scorch', { type: 'event', name: 'scorch', originalName: 'Scorch', gametext: 'Damage - This ship is Range -2.' });
const SHIP = { ...card('myship', { type: 'ship', name: 'invented cruiser', originalName: 'Invented Cruiser' }), placedOn: [DAMAGE] };

function table(hand: CardInstance[], opts: { ferenginar?: true; ship?: true; discard?: CardInstance[] } = {}): TableState {
  return {
    ...initialTableState,
    hand: [...hand, card('h1', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder', cost: '1' })],
    drawDeck: DECK,
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: opts.ferenginar && i === 1 ? FERENGINAR : mission(i),
      ships: opts.ship && i === 2 ? [SHIP] : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const panelOf = (game: GameState, dispatch: jest.Mock = jest.fn()) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch,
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
const passing = (name: string) => passingOf(model(name).steps);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const optionSteps = (name: string, option: number) => {
  const choose = instructionOf(model(name).steps, 'chooseOne')!;
  return choose.options[option].steps;
};

describe('the "when you play" downloads of #2849', () => {
  it.each([
    ['First Unstable', 'When you play this personnel, you may discard a random card from hand to download an event.'],
    ['Fontaine Enigmatic Rebel', 'When you play this personnel, you may download up to two non-Artifact Hand Weapons.'],
    ['Kathryn Janeway Wry Admiral', 'When you play this personnel, you may download {How Would You Like a Trip to Romulus?}'],
    ['Quark True Ferengi', 'When you play this personnel, you may download a card and place that card beneath your {Ferenginar}.'],
    [
      'The Doctor Emergency Command Hologram',
      'When you play this personnel, choose one - remove a Damage card from one of your ships, or download a Maneuver.',
    ],
    ['Vash Duplicitous Damsel', 'When you play this personnel, each player may download {Jean-Luc Picard}.'],
    [
      'Winn Adami Uneasy Shepherd',
      'When you play this personnel, you may remove two cards in your discard pile from the game to download two cards. Those cards must be [TN] cards or Maneuver cards.',
    ],
    [
      'Mark Jameson Senior Mission Specialist',
      'When you play this personnel, name a card type. Each player may download a card of that type.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  it('each download takes the cards its text names', () => {
    expect(passing('First Unstable')).toEqual(['event', 'maneuver', 'romulus']);
    expect(passing('Fontaine Enigmatic Rebel')).toEqual(['weapon', 'weapon2']);
    expect(passing('Kathryn Janeway Wry Admiral')).toEqual(['romulus']);
    expect(passing('Quark True Ferengi')).toEqual(ids(DECK));
    expect(passing('Vash Duplicitous Damsel')).toEqual(['picard']);
    expect(passing('Winn Adami Uneasy Shepherd')).toEqual(['maneuver', 'tn']);
    expect(passingOf(optionSteps('The Doctor Emergency Command Hologram', 1))).toEqual(['maneuver']);
  });

  describe('First Unstable', () => {
    const played = () => play(table([personnel('p', 'First Unstable')]), 'p');

    it('a "may" random discard, then the download', () => {
      expect(stages('First Unstable')).toEqual([
        { step: 'discard', may: true },
        { step: 'download', may: true },
      ]);
    });

    it('a Skip of the discard runs no download', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual(['h1']);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('the panel shows the random discard as a confirm, which runs it', () => {
      const game = played();
      const dispatch = jest.fn();
      const step = panelOf(game, dispatch);
      expect(step).toMatchObject({ step: 'orderCost', task: 'Discard a random card from hand', action: 'Discard', noPick: true });
      if (step?.step === 'orderCost') step.onPay([]);
      expect(dispatch).toHaveBeenCalledWith({ type: 'effectStep' });
    });

    it('discards the one card of the hand, then downloads an event', () => {
      const discarded = send(played(), { type: 'effectStep' });
      expect(ids(discarded.table.discard)).toEqual(['h1']);
      expect(pendingPlayEffectOf(discarded)?.stage.lead.kind).toBe('download');
      const took = send(discarded, { type: 'effectStep', ids: ['event'] });
      expect(ids(took.table.hand)).toEqual(['event']);
    });
  });

  it('Fontaine downloads two non-Artifact Hand Weapons', () => {
    const took = send(play(table([personnel('p', 'Fontaine Enigmatic Rebel')]), 'p'), { type: 'effectStep', ids: ['weapon', 'weapon2'] });
    expect(ids(took.table.hand)).toEqual(['h1', 'weapon', 'weapon2']);
  });

  it('Janeway downloads How Would You Like a Trip to Romulus? into the hand', () => {
    const took = send(play(table([personnel('p', 'Kathryn Janeway Wry Admiral')]), 'p'), { type: 'effectStep', ids: ['romulus'] });
    expect(ids(took.table.hand)).toEqual(['h1', 'romulus']);
  });

  it('Quark places any downloaded card beneath Ferenginar, not in the hand', () => {
    const took = send(play(table([personnel('p', 'Quark True Ferengi')], { ferenginar: true }), 'p'), {
      type: 'effectStep',
      ids: ['ship'],
    });
    expect(ids(took.table.missions[1].underMission)).toEqual(['ship']);
    expect(ids(took.table.hand)).toEqual(['h1']);
  });

  it('Vash downloads Jean-Luc Picard: the player\'s half of "each player may"', () => {
    const took = send(play(table([personnel('p', 'Vash Duplicitous Damsel')]), 'p'), { type: 'effectStep', ids: ['picard'] });
    expect(ids(took.table.hand)).toEqual(['h1', 'picard']);
  });

  describe('The Doctor Emergency Command Hologram', () => {
    const name = 'The Doctor Emergency Command Hologram';
    const played = () => play(table([personnel('p', name)], { ship: true }), 'p');

    it('a choice that is no "may", then the stages of the option picked', () => {
      expect(stages(name)).toEqual([{ step: 'option', may: false }]);
      expect(stages(name, [0])).toEqual([
        { step: 'option', may: false },
        { step: 'removeDamage', may: false },
      ]);
      expect(stages(name, [1])).toEqual([
        { step: 'option', may: false },
        { step: 'download', may: true },
      ]);
    });

    it('has no Skip of the choice', () => {
      const game = played();
      expect(send(game, { type: 'effectSkip' })).toBe(game);
    });

    it("removes a Damage card from one of the player's ships", () => {
      const chose = send(played(), { type: 'effectStep', option: 0 });
      expect(pendingPlayEffectOf(chose)?.stage.lead.kind).toBe('removeDamage');
      const removed = send(chose, { type: 'effectStep', ids: ['scorch'] });
      expect(removed.table.missions[2].ships[0].placedOn ?? []).toEqual([]);
      expect(ids(removed.table.discard)).toEqual(['scorch']);
      expect(pendingPlayEffectOf(removed)).toBeNull();
    });

    it('or downloads a Maneuver', () => {
      const chose = send(played(), { type: 'effectStep', option: 1 });
      const took = send(chose, { type: 'effectStep', ids: ['maneuver'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'maneuver']);
      expect(took.table.missions[2].ships[0].placedOn).toEqual([DAMAGE]);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });
  });

  describe('Winn Adami Uneasy Shepherd', () => {
    const name = 'Winn Adami Uneasy Shepherd';
    const discard = [card('d1', { type: 'event', name: 'd1' }), card('d2', { type: 'event', name: 'd2' })];
    const played = (cards: CardInstance[]) => play(table([personnel('p', name)], { discard: cards }), 'p');

    it('a "may" removal, then the download', () => {
      expect(stages(name)).toEqual([
        { step: 'remove', may: true },
        { step: 'download', may: true },
      ]);
    });

    it('a Skip of the removal runs no download', () => {
      const skipped = send(played(discard), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(skipped.table.discard.some((c) => c.removedFromGame)).toBe(false);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('the panel asks for two cards, and takes no fewer', () => {
      const step = panelOf(played(discard));
      expect(step).toMatchObject({ step: 'orderCost', task: 'Remove 2 cards in your discard pile from the game', count: 2 });
      expect(step?.step === 'orderCost' && [step.accepts?.(['d1']), step.accepts?.(['d1', 'd2'])]).toEqual([false, true]);
    });

    it('removes exactly two cards, then downloads two [TN] or Maneuver cards', () => {
      const game = played(discard);
      expect(send(game, { type: 'effectStep', ids: ['d1'] })).toBe(game);
      const removed = send(game, { type: 'effectStep', ids: ['d1', 'd2'] });
      expect(removed.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([
        ['d1', true],
        ['d2', true],
      ]);
      const took = send(removed, { type: 'effectStep', ids: ['maneuver', 'tn'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'maneuver', 'tn']);
    });

    it('with one card in the discard pile the cost cannot be paid, so the download does not run', () => {
      const game = played(discard.slice(0, 1));
      expect(send(game, { type: 'effectStep', ids: ['d1'] })).toBe(game);
      expect(send(game, { type: 'effectStep', ids: [] })).toBe(game);
      expect(pendingPlayEffectOf(game)?.stage.lead.kind).toBe('removeFromGame');
      const skipped = send(game, { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual(['h1']);
    });
  });

  describe('Mark Jameson Senior Mission Specialist', () => {
    const name = 'Mark Jameson Senior Mission Specialist';

    it('names one of the five card types of a deck, each a "may" download of that type', () => {
      expect(instructionOf(model(name).steps, 'chooseOne')!.options.map((o) => [o.text, passingOf(o.steps)])).toEqual([
        ['personnel', ['tn', 'picard']],
        ['ship', ['ship']],
        ['equipment', ['weapon', 'weapon2', 'relic']],
        ['event', ['event', 'maneuver', 'romulus']],
        ['interrupt', ['interrupt']],
      ]);
      expect(stages(name, [1])).toEqual([
        { step: 'option', may: false },
        { step: 'download', may: true },
      ]);
    });

    it('names ship, then downloads a ship', () => {
      const chose = send(play(table([personnel('p', name)]), 'p'), { type: 'effectStep', option: 1 });
      expect(pendingPlayEffectOf(chose)?.stage.lead.kind).toBe('download');
      const took = send(chose, { type: 'effectStep', ids: ['ship'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'ship']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });
  });
});
