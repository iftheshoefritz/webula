import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { downloadTakes, playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { downloadMayTakeNone, instructionOf } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2848 (part of #2793, #2760): seven "When you play this personnel" downloads of the shipped decks, built of
// existing steps, tests and destinations. The titles and their texts are real; every other card is invented.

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
const mission = (i: number, row: Record<string, unknown> = {}) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p', ...row });

const DECK = [
  deckCard('interrupt', 'Invented Interrupt', 'interrupt'),
  deckCard('maneuver', 'Invented Maneuver Event', 'event', { keywords: 'Maneuver.' }),
  deckCard('assault', 'Invented Assault Event', 'event', { keywords: 'Assault.' }),
  deckCard('ds9', 'Invented Station Event', 'event', { icons: '[DS9]' }),
  deckCard('dom', 'Invented Dominion Personnel', 'personnel', { affiliation: 'Dominion' }),
  deckCard('council', 'Ruling Council', 'event', { title: 'Ruling Council' }),
  deckCard('ausf', 'Invented Alternate Ship', 'ship', { icons: '[AU]', affiliation: 'Starfleet' }),
  deckCard('au', 'Invented Ship', 'ship', { icons: '[AU]', affiliation: 'Federation' }),
  deckCard('ground', 'Common Ground', 'event', { title: 'Common Ground' }),
  deckCard('newlife', 'New Life', 'event', { title: 'New Life' }),
  deckCard('tos', 'Invented Commander', 'personnel', { icons: '[TOS]', keywords: 'Commander: U.S.S. Invented.' }),
  deckCard('tosOther', 'Invented Officer', 'personnel', { icons: '[TOS]' }),
  deckCard('equipment', 'Invented Equipment', 'equipment'),
  deckCard('artifact', 'Invented Artifact', 'equipment', { keywords: 'Artifact.' }),
  deckCard('temporal', 'Invented Temporal Event', 'event', { keywords: 'Temporal.' }),
];

const FERENGINAR = card('ferenginar', {
  type: 'mission',
  name: 'ferenginar financial hub',
  originalName: 'Ferenginar Financial Hub',
  title: 'Ferenginar',
  missiontype: 'p',
});

function table(hand: CardInstance[], ferenginar = false): TableState {
  return {
    ...initialTableState,
    hand: [...hand, card('h1', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder', cost: '1' })],
    drawDeck: DECK,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: ferenginar && i === 1 ? FERENGINAR : mission(i),
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) => playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const passingOf = (steps: PlayModel['steps']) => {
  const of = instructionOf(steps, 'download')?.of;
  return DECK.filter((c) => of?.kind === 'test' && downloadTakes(of, c.card)).map((c) => c.id);
};
const passing = (name: string) => passingOf(model(name).steps);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('the "when you play" downloads of #2848', () => {
  it.each([
    [
      'Dukat Cardassian Representative',
      'When you play this personnel, you may choose one: download {Ruling Council} or download a [Dom] card.',
    ],
    [
      'Quark Vastly Outnumbered',
      'When you play this personnel, you may download an Assault, Maneuver, or a [DS9] card and place that card beneath your {Ferenginar}.',
    ],
    [
      'Logan Black',
      'When you play this personnel you may discard a card from hand to choose one: download a Maneuver card or download an [AU][SF] ship.',
    ],
    [
      'Lwaxana Troi Psychic Tutor',
      'When you play this personnel, you may download up to two cards. Those cards must be {Common Ground}, {Disadvantage Into Advantage}, or {New Life}.',
    ],
    ['Uhura Experienced Technician', 'When you play this personnel, you may download an interrupt and/or a [TOS] Commander.'],
    ['Kathryn Janeway Regretful Leader', 'When you play this personnel, each player may download an equipment card or a Temporal card.'],
    ['Charles Tucker III Horse Trader', 'When you play this personnel, you may download a non-Artifact equipment.'],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  it('each download takes the cards its text names', () => {
    expect(passing('Dukat Cardassian Representative')).toEqual(['dom', 'council']);
    expect(passing('Quark Vastly Outnumbered')).toEqual(['maneuver', 'assault', 'ds9']);
    expect(passing('Logan Black')).toEqual(['maneuver', 'ausf']);
    expect(passing('Lwaxana Troi Psychic Tutor')).toEqual(['ground', 'newlife']);
    expect(passing('Kathryn Janeway Regretful Leader')).toEqual(['equipment', 'artifact', 'temporal']);
    expect(passing('Charles Tucker III Horse Trader')).toEqual(['equipment']);
  });

  it('Dukat downloads Ruling Council into the hand', () => {
    const took = send(play(table([personnel('p', 'Dukat Cardassian Representative')]), 'p'), { type: 'effectStep', ids: ['council'] });
    expect(ids(took.table.hand)).toEqual(['h1', 'council']);
    expect(pendingPlayEffectOf(took)).toBeNull();
  });

  it('Quark places the downloaded card beneath Ferenginar, not in the hand', () => {
    const took = send(play(table([personnel('p', 'Quark Vastly Outnumbered')], true), 'p'), { type: 'effectStep', ids: ['ds9'] });
    expect(ids(took.table.missions[1].underMission)).toEqual(['ds9']);
    expect(ids(took.table.hand)).toEqual(['h1']);
    expect(ids(took.table.drawDeck)).not.toContain('ds9');
  });

  describe('Logan Black', () => {
    const played = () => play(table([personnel('p', 'Logan Black')]), 'p');

    it('a "may" discard, then the download', () => {
      expect(stages('Logan Black')).toEqual([
        { step: 'discard', may: true },
        { step: 'download', may: true },
      ]);
    });

    it('a Skip of the discard runs no download', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(skipped.table.effect?.plays?.[0].steps.every((s) => 'skipped' in s)).toBe(true);
      expect(ids(skipped.table.hand)).toEqual(['h1']);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('discards a card, then downloads an [AU][SF] ship', () => {
      const discarded = send(played(), { type: 'effectStep', ids: ['h1'] });
      expect(ids(discarded.table.hand)).toEqual([]);
      expect(pendingPlayEffectOf(discarded)?.stage.lead.kind).toBe('download');
      const took = send(discarded, { type: 'effectStep', ids: ['ausf'] });
      expect(ids(took.table.hand)).toEqual(['ausf']);
    });
  });

  it('Lwaxana downloads up to two of the three titles', () => {
    const took = send(play(table([personnel('p', 'Lwaxana Troi Psychic Tutor')]), 'p'), {
      type: 'effectStep',
      ids: ['ground', 'newlife'],
    });
    expect(ids(took.table.hand)).toEqual(['h1', 'ground', 'newlife']);
  });

  describe('Uhura Experienced Technician', () => {
    it('two "may" downloads, which her cost choice ignores', () => {
      expect(model('Uhura Experienced Technician').ignoredByCostChoice).toBe(true);
      expect(stages('Uhura Experienced Technician')).toEqual([
        { step: 'download', may: true },
        { step: 'download', may: true },
      ]);
      const [interrupt, commander] = playStagesOf(model('Uhura Experienced Technician')).map((s) => passingOf(s.steps));
      expect(interrupt).toEqual(['interrupt']);
      expect(commander).toEqual(['tos']);
    });

    it('takes no interrupt and then a [TOS] Commander: "and/or"', () => {
      const played = play(table([personnel('p', 'Uhura Experienced Technician')]), 'p');
      expect(downloadMayTakeNone(pendingPlayEffectOf(played)!.stage)).toBe(true);
      const none = send(played, { type: 'effectStep', ids: [] });
      expect(ids(none.table.hand)).toEqual(['h1']);
      const took = send(none, { type: 'effectStep', ids: ['tos'] });
      expect(ids(took.table.hand)).toEqual(['h1', 'tos']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });
  });
});
