import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';
import { playModelOf, playStagesOf } from '../../../lib/playModels';
import { downloadPickAllows } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2876 (part of #2794, #2760): three "When you play this personnel" downloads whose pick reads a bound, the cards
// of the hand or the card titles of the picks. The titles and their texts are real; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'Borg', ...row });
const deckCard = (id: string, name: string, type: string, row: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...row }, { face: 'down' });
const mission = (i: number) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p' });

const DECK = [
  deckCard('borg2', 'Invented Drone', 'personnel', { affiliation: 'Borg', cost: '2' }),
  deckCard('borg3', 'Invented Cube Drone', 'personnel', { affiliation: 'Borg', cost: '3' }),
  deckCard('borg4', 'Invented Queen Drone', 'personnel', { affiliation: 'Borg', cost: '4' }),
  deckCard('fed2', 'Invented Officer', 'personnel', { affiliation: 'Federation', cost: '2' }),
  deckCard('event1', 'Invented Event', 'event', { cost: '1' }),
  deckCard('event2', 'Invented Other Event', 'event', { cost: '2' }),
  deckCard('event3', 'Invented Costly Event', 'event', { cost: '3' }),
  deckCard('latinum', 'Invented Latinum', 'event', { keywords: 'Commodity.', title: 'Invented Latinum' }),
  deckCard('latinum2', 'Invented Latinum', 'event', { keywords: 'Commodity.', title: 'Invented Latinum' }),
  deckCard('rule1', 'Invented Rule #1', 'event', { keywords: 'Rule.' }),
  deckCard('rule2', 'Invented Rule #2', 'interrupt', { keywords: 'Rule.' }),
  deckCard('commodityShip', 'Invented Cargo Ship', 'ship', { keywords: 'Commodity.' }),
];

// The hand: the played card and `extra` invented cards.
function table(played: CardInstance, extra: number): TableState {
  return {
    ...initialTableState,
    hand: [
      played,
      ...Array.from({ length: extra }, (_, i) => card(`h${i}`, { type: 'equipment', name: `kit ${i}`, originalName: `Kit ${i}` })),
    ],
    drawDeck: DECK,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: mission(i), ships: [], awayTeam: [], underMission: [] })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const play = (title: string, extra: number): GameState =>
  send(initialGameState(table(personnel('p', title), extra)), { type: 'move', id: 'p', to: AWAY_TEAM });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const stages = (title: string) => playStagesOf(playModelOf(title)!).map((s) => ({ step: recordStepName(s.lead), may: s.may }));

const THIRD = 'Third Neonatal Drone';
const FOURTH = 'Fourth Neonatal Drone';
const GINT = 'Gint Avaricious Author';

describe('the "when you play" downloads of #2876', () => {
  it.each([
    [
      THIRD,
      'When you play this personnel, you may download a [Bor] personnel whose cost is less than or equal to the number of cards in your hand.',
    ],
    [
      FOURTH,
      'When you play this personnel, you may download up to two events with a total cost less than or equal to the number of cards in your hand.',
    ],
    [GINT, 'When you play this personnel, you may download three different Commodity events and/or Rule cards.'],
  ])('%s quotes its clause in a play ability, one "may" download', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
    expect(stages(title)).toEqual([{ step: 'download', may: true }]);
  });

  describe('Third Neonatal Drone', () => {
    // Played from a hand of four: three cards stay, so a cost of 3 or less.
    it('downloads a [Bor] personnel of a cost at most the cards left in the hand', () => {
      const took = send(play(THIRD, 3), { type: 'effectStep', ids: ['borg3'] });
      expect(ids(took.table.hand)).toEqual(['h0', 'h1', 'h2', 'borg3']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });

    it('refuses a cost over the hand, the drone not counted, and a non-[Bor] personnel', () => {
      const start = play(THIRD, 3);
      expect(send(start, { type: 'effectStep', ids: ['borg4'] })).toBe(start);
      expect(send(start, { type: 'effectStep', ids: ['fed2'] })).toBe(start);
      const smaller = play(THIRD, 2);
      expect(send(smaller, { type: 'effectStep', ids: ['borg3'] })).toBe(smaller);
      expect(ids(send(smaller, { type: 'effectStep', ids: ['borg2'] }).table.hand)).toEqual(['h0', 'h1', 'borg2']);
    });

    it('a Skip downloads nothing', () => {
      const skipped = send(play(THIRD, 3), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });
  });

  describe('Fourth Neonatal Drone', () => {
    it('downloads two events of a total cost at most the cards left in the hand', () => {
      const took = send(play(FOURTH, 3), { type: 'effectStep', ids: ['event1', 'event2'] });
      expect(ids(took.table.hand)).toEqual(['h0', 'h1', 'h2', 'event1', 'event2']);
    });

    it('refuses a total over the hand, and a third event', () => {
      const start = play(FOURTH, 3);
      expect(send(start, { type: 'effectStep', ids: ['event1', 'event3'] })).toBe(start);
      expect(send(start, { type: 'effectStep', ids: ['event1', 'event2', 'event3'] })).toBe(start);
      expect(ids(send(start, { type: 'effectStep', ids: ['event3'] }).table.hand)).toEqual(['h0', 'h1', 'h2', 'event3']);
    });

    it('a Skip downloads nothing', () => {
      const skipped = send(play(FOURTH, 3), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual(['h0', 'h1', 'h2']);
    });
  });

  describe('Gint Avaricious Author', () => {
    it('downloads three Commodity events and Rule cards of different titles', () => {
      const took = send(play(GINT, 1), { type: 'effectStep', ids: ['latinum', 'rule1', 'rule2'] });
      expect(ids(took.table.hand)).toEqual(['h0', 'latinum', 'rule1', 'rule2']);
    });

    it('refuses two cards of one title, a Commodity card that is no event, and a plain event', () => {
      const start = play(GINT, 1);
      expect(send(start, { type: 'effectStep', ids: ['latinum', 'latinum2'] })).toBe(start);
      expect(send(start, { type: 'effectStep', ids: ['commodityShip'] })).toBe(start);
      expect(send(start, { type: 'effectStep', ids: ['event1'] })).toBe(start);
    });

    it('a Skip downloads nothing', () => {
      const skipped = send(play(GINT, 1), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });
  });

  it('downloadPickAllows reads the total cost and the titles', () => {
    const [e1, e2, e3] = ['event1', 'event2', 'event3'].map((id) => DECK.find((c) => c.id === id)!.card);
    expect(downloadPickAllows({ totalCostAtMostCardsInHand: true }, [e1, e2], 3)).toBe(true);
    expect(downloadPickAllows({ totalCostAtMostCardsInHand: true }, [e1, e3], 3)).toBe(false);
    const [l1, l2] = ['latinum', 'latinum2'].map((id) => DECK.find((c) => c.id === id)!.card);
    expect(downloadPickAllows({ differentTitles: true }, [l1, e1], 0)).toBe(true);
    expect(downloadPickAllows({ differentTitles: true }, [l1, l2], 0)).toBe(false);
    expect(downloadPickAllows(undefined, [l1, l2], 0)).toBe(true);
  });
});

describe('the download panel refuses a pick over the rule (#2876)', () => {
  it('a card whose pick would break the total cost is disabled and cannot be picked', () => {
    const onDownload = jest.fn();
    const events = DECK.filter((c) => c.id.startsWith('event'));
    render(
      <DndContext>
        <ResolvingPanel
          instance={personnel('p', FOURTH)}
          hidden={false}
          escapeActive={false}
          onViewTable={jest.fn()}
          step={{
            step: 'downloadCards',
            cards: events,
            max: 2,
            testText: 'up to two events',
            onDownload,
            allows: (cards) =>
              downloadPickAllows(
                { totalCostAtMostCardsInHand: true },
                cards.map((c) => c.card),
                3,
              ),
          }}
          played={{ condition: null, started: false, endable: true, skippable: true, onEnd: jest.fn() }}
        />
      </DndContext>,
    );
    const options = screen.getAllByTestId('download-choice-card');
    fireEvent.click(options[1]);
    expect(options[2]).toBeDisabled();
    fireEvent.click(options[2]);
    fireEvent.click(options[0]);
    fireEvent.click(screen.getByTestId('resolve-download-cards'));
    expect(onDownload).toHaveBeenCalledWith(['event2', 'event1']);
  });
});
