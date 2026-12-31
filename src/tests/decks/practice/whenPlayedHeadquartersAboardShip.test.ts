import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { downloadTakes, playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { downloadPlaceText, instructionOf, type Instruction } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2878 (part of #2796, #2760): three "When you play this personnel" clauses of the shipped decks, a download to a
// headquarters mission of a card title, and a choice of a personnel played aboard a ship. The titles and their texts are
// real; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'federation', ...row });
const deckCard = (id: string, name: string, type: string, row: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...row }, { face: 'down' });

const DECK = [
  deckCard('e1', 'Invented Enterprise Officer', 'personnel', { affiliation: 'federation', icons: '[E]' }),
  deckCard('e2', 'Invented Enterprise Engineer', 'personnel', { affiliation: 'federation', icons: '[E]' }),
  deckCard('e3', 'Invented Enterprise Medic', 'personnel', { affiliation: 'federation', icons: '[E]' }),
  deckCard('ds1', 'Invented Station Officer', 'personnel', { affiliation: 'federation', icons: '[DS9]' }),
  deckCard('ds2', 'Invented Station Medic', 'personnel', { affiliation: 'federation', icons: '[DS9]' }),
  deckCard('dsb', 'Invented Bajoran Vedek', 'personnel', { affiliation: 'bajoran', icons: '[DS9]' }),
  deckCard('tricorder', 'Invented Scanner', 'equipment'),
  deckCard('phaser', 'Invented Phaser', 'equipment', { keywords: 'Hand Weapon.' }),
  deckCard('event', 'Invented Event', 'event'),
];

const hq = (id: string, name: string, title: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, title, missiontype: 'h' });
const MOUTH = hq('mouth', 'Mouth of the Wormhole Invented Outpost', 'Mouth of the Wormhole');
const EARTH = hq('earth', 'Earth Home of Starfleet Command', 'Earth');
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
const DAMAGE = card('scorch', { type: 'event', name: 'scorch', originalName: 'Scorch', gametext: 'Damage - This ship is Range -2.' });
const SHIP = { ...card('myship', { type: 'ship', name: 'invented cruiser', originalName: 'Invented Cruiser' }), placedOn: [DAMAGE] };

function table(hand: CardInstance[], opts: { score?: number } = {}): TableState {
  return {
    ...initialTableState,
    score: opts.score ?? 10,
    hand,
    drawDeck: DECK,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? MOUTH : i === 1 ? EARTH : planet(i),
      ships: i === 2 ? [SHIP] : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

type MoveTo = Extract<GameAction, { type: 'move' }>['to'];
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } as const;
const CREW = { zone: 'crew', shipId: 'myship' } as const;
const play = (t: TableState, id: string, to: MoveTo = AWAY_TEAM): GameState => send(initialGameState(t), { type: 'move', id, to });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string, choices: number[] = []) =>
  playStagesOf(model(name), choices).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const passingOf = (steps: Instruction[]) => {
  const of = instructionOf(steps, 'download')?.of;
  return DECK.filter((c) => of?.kind === 'test' && downloadTakes(of, c.card)).map((c) => c.id);
};
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const WHATLEY = 'Charles Whatley Professional Admiral';
const JARESH = 'Jaresh-Inyo Federation President';
const LEONARDO = 'Leonardo da Vinci Renaissance Man';

describe('the "when you play" clauses of #2878', () => {
  it.each([
    [
      WHATLEY,
      'When you play this personnel, you may lose 5 points to download up to two [E] personnel, then place them on your [HQ] {Mouth of the Wormhole}.',
    ],
    [
      JARESH,
      'When you play this personnel, you may lose 5 points to download up to three [DS9] personnel, then place them on your [HQ] {Earth} where each personnel could be played.',
    ],
    [
      LEONARDO,
      'When you play this personnel aboard your ship, you may choose one: remove a Damage card from that ship; or download a non-Hand Weapon equipment.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  it('each download takes the cards its text names', () => {
    expect(passingOf(model(WHATLEY).steps)).toEqual(['e1', 'e2', 'e3']);
    expect(passingOf(model(JARESH).steps)).toEqual(['ds1', 'ds2', 'dsb']);
    expect(passingOf(instructionOf(model(LEONARDO).steps, 'chooseOne')!.options[1].steps)).toEqual(['tricorder']);
  });

  it('the download names the headquarters of its title', () => {
    expect(downloadPlaceText(instructionOf(model(WHATLEY).steps, 'download')!)).toBe('and place it on your Mouth of the Wormhole');
  });

  describe('Charles Whatley Professional Admiral', () => {
    const played = (score?: number) => play(table([personnel('p', WHATLEY)], { score }), 'p');

    it('a "may" loss of 5 points, then the download', () => {
      expect(stages(WHATLEY)).toEqual([
        { step: 'score', may: true },
        { step: 'download', may: true },
      ]);
    });

    it('a Skip of the loss runs no download', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(skipped.table.score).toBe(10);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('with no points the condition is not met: the loss is refused (Glossary › lose points, p. 17)', () => {
      expect(pendingPlayEffectOf(played(0))?.condition?.status).toBe('notMet');
      expect(pendingPlayEffectOf(played())?.condition?.status).toBe('met');
    });

    it('loses 5 points, then places two [E] personnel on Mouth of the Wormhole, not on Earth', () => {
      const lost = send(played(), { type: 'effectStep' });
      expect(lost.table.score).toBe(5);
      expect(pendingPlayEffectOf(lost)?.stage.lead.kind).toBe('download');
      const took = send(lost, { type: 'effectStep', ids: ['e1', 'e3'] });
      expect(ids(took.table.missions[0].awayTeam)).toEqual(['e1', 'e3']);
      expect(took.table.missions[1].awayTeam).toEqual([]);
      expect(ids(took.table.hand)).toEqual([]);
    });

    it('takes no more than two', () => {
      const lost = send(played(), { type: 'effectStep' });
      expect(send(lost, { type: 'effectStep', ids: ['e1', 'e2', 'e3'] }).table.missions[0].awayTeam).toEqual([]);
    });
  });

  describe('Jaresh-Inyo Federation President', () => {
    const played = () => send(play(table([personnel('p', JARESH)]), 'p'), { type: 'effectStep' });

    it('places [DS9] personnel on Earth, not on Mouth of the Wormhole', () => {
      const took = send(played(), { type: 'effectStep', ids: ['ds1', 'ds2'] });
      expect(ids(took.table.missions[1].awayTeam)).toEqual(['ds1', 'ds2']);
      expect(took.table.missions[0].awayTeam).toEqual([]);
    });

    it('refuses a [DS9] personnel who could not be played at Earth, a [Baj] one', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['dsb'] })).toBe(game);
    });

    it('a Skip of the loss runs no download', () => {
      const skipped = send(play(table([personnel('p', JARESH)]), 'p'), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(skipped.table.score).toBe(10);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('with no headquarters of that title, places nothing', () => {
      const noEarth = table([personnel('p', JARESH)]);
      noEarth.missions[1] = { ...noEarth.missions[1], mission: planet(1) };
      const lost = send(play(noEarth, 'p'), { type: 'effectStep' });
      const took = send(lost, { type: 'effectStep', ids: ['ds1'] });
      expect(took.table.missions.flatMap((m) => ids(m.awayTeam))).toEqual(['p']);
    });
  });

  describe('Leonardo da Vinci Renaissance Man', () => {
    const played = (to: MoveTo = CREW) => play(table([personnel('p', LEONARDO, { affiliation: 'non-aligned' })]), 'p', to);

    it('a "may" choice, then the stages of the option picked', () => {
      expect(stages(LEONARDO)).toEqual([{ step: 'option', may: true }]);
      expect(stages(LEONARDO, [0])).toEqual([
        { step: 'option', may: true },
        { step: 'removeDamage', may: false },
      ]);
      expect(stages(LEONARDO, [1])).toEqual([
        { step: 'option', may: true },
        { step: 'download', may: true },
      ]);
    });

    it('the condition is met aboard a ship, and not at a mission', () => {
      expect(pendingPlayEffectOf(played())?.condition?.status).toBe('met');
      expect(pendingPlayEffectOf(played(AWAY_TEAM))?.condition?.status).toBe('notMet');
    });

    it('a Skip of the choice runs no option', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(skipped.table.missions[2].ships[0].placedOn).toEqual([DAMAGE]);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('removes the Damage card from the ship he is aboard', () => {
      const chose = send(played(), { type: 'effectStep', option: 0 });
      expect(pendingPlayEffectOf(chose)?.stage.lead.kind).toBe('removeDamage');
      const removed = send(chose, { type: 'effectStep', ids: ['scorch'] });
      expect(removed.table.missions[2].ships[0].placedOn ?? []).toEqual([]);
      expect(ids(removed.table.discard)).toEqual(['scorch']);
      expect(pendingPlayEffectOf(removed)).toBeNull();
    });

    it('or downloads a non-Hand Weapon equipment into the hand', () => {
      const chose = send(played(), { type: 'effectStep', option: 1 });
      expect(send(chose, { type: 'effectStep', ids: ['phaser'] })).toBe(chose);
      const took = send(chose, { type: 'effectStep', ids: ['tricorder'] });
      expect(ids(took.table.hand)).toEqual(['tricorder']);
      expect(took.table.missions[2].ships[0].placedOn).toEqual([DAMAGE]);
    });
  });
});
