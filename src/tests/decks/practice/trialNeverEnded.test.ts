// Issue #2170 (part C of #2087): the "about to be overcome" step, and The Trial Never Ended, its first card.
//
// "4. Overcoming Dilemmas a. After all dilemma actions are processed, if the Active Player has not been instructed to
// place it somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16). The Trial Never Ended:
// "Plays in your core. When a dilemma is about to be overcome, you may destroy this event to exchange that dilemma with
// the top card of its owner's dilemma pile. (The new dilemma is overcome.)" The card is the real one of the card data;
// the solo table's other cards are invented.
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { aboutToOvercomeEventOf } from '../../../app/decks/practice/game/events/dilemmaOvercome';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToOvercomeTriggersOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDisplayName } from '../../../lib/cardCount';
import { STEP_OF_EVENT, eventSubjects, eventMissionIndex, type GameEvent, type GameEventOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TRIAL = 'The Trial Never Ended';
const trialRow = cardData.find((r) => r.originalName === TRIAL);
const trial: CardInstance = { id: 'trial', card: trialRow, face: 'up' };

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: type === 'mission' ? 'up' : 'down',
});
const person = (id: string) => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy' }),
  face: 'up' as const,
});

const under0 = { zone: 'missionPile' as const, missionIndex: 0, pile: 'underMission' as const };
const run = (state: GameState, actions: GameAction[]): GameState => actions.reduce((s, a) => gameReducer(s, a), state);

// A solo attempt at the rock with pit, wall and maze in the stack, in the facing, and `pile` left in the dilemma pile.
function soloFacing(pile: string[] = ['snare']): GameState {
  const table: TableState = {
    ...initialTableState,
    segment: 'orders',
    core: [trial],
    dilemmaPile: ['pit', 'wall', 'maze', ...pile].map((id) => card(id, 'dilemma', { dilemmatype: 'p' })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('rock', 'mission', { missiontype: 'p', quadrant: 'a' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('ann')] : [],
      underMission: [],
    })),
  };
  return run(initialGameState(table), [
    { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
    ...['pit', 'wall', 'maze'].flatMap((id): GameAction[] => [
      { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
      { type: 'move', id, to: 'dilemmaStack' },
    ]),
    { type: 'setAttemptPhase', phase: 'face' },
  ]);
}

const lastEvents = (game: GameState): GameEvent[] => gameEventsOf(game.log[game.log.length - 1], game.table, game.log[game.log.length - 2]);
const overcomes = (game: GameState) => lastEvents(game).filter((e): e is GameEventOf<'dilemmaOvercome'> => e.kind === 'dilemmaOvercome');
const trialOffer = (game: GameState) => aboutToOvercomeTriggersOf(game).find((o) => o.name === TRIAL);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('the aboutToOvercome event (#2170)', () => {
  it('is at step dilemma.aboutToOvercome, about the dilemma at its mission', () => {
    const event: GameEvent = { kind: 'aboutToOvercome', dilemma: { id: 'pit', name: 'pit' }, missionIndex: 1, action: 0 };
    expect(STEP_OF_EVENT.aboutToOvercome).toBe('dilemma.aboutToOvercome');
    expect(eventSubjects(event)).toEqual([{ id: 'pit', name: 'pit' }]);
    expect(eventMissionIndex(event)).toBe(1);
  });

  it('has a card definition for The Trial Never Ended, from the card data', () => {
    expect(trialRow).toBeDefined();
  });
});

describe('The Trial Never Ended in a solo game (#2170)', () => {
  it('offers on the face-up dilemma the attempt faces, before the player moves it, and not before the reveal', () => {
    const facing = soloFacing();
    expect(aboutToOvercomeEventOf(facing.table)).toBeNull();
    expect(trialOffer(facing)).toBeUndefined();
    const revealed = gameReducer(facing, { type: 'flip', id: 'pit' });
    expect(aboutToOvercomeEventOf(revealed.table)).toMatchObject({
      kind: 'aboutToOvercome',
      dilemma: { id: 'pit' },
      missionIndex: 0,
      step: 'dilemma.aboutToOvercome',
    });
    expect(trialOffer(revealed)).toBeDefined();
    // The response window lists it.
    expect(pendingTriggersOf(revealed).some((o) => o.name === TRIAL && o.event.kind === 'aboutToOvercome')).toBe(true);
    // The player's move beneath the mission declines it: the dilemma is overcome as before.
    const moved = gameReducer(revealed, { type: 'move', id: 'pit', to: under0 });
    expect(trialOffer(moved)).toBeUndefined();
    expect(overcomes(moved).map((e) => [e.dilemma.id, e.how])).toEqual([['pit', 'faced']]);
  });

  it('exchanges the dilemma with the top of the dilemma pile; the new one is overcome, the old one is not; undo restores it', () => {
    const revealed = gameReducer(soloFacing(), { type: 'flip', id: 'pit' });
    const used = gameReducer(revealed, { type: 'useTrigger', target: trialOffer(revealed)!.target });
    const { table } = used;
    // The destroy is the use's cost.
    expect(ids(table.core)).toEqual([]);
    expect(ids(table.discard)).toEqual(['trial']);
    // pit on top of the dilemma pile, face down; snare beneath the mission in its place.
    expect(table.dilemmaPile[0]).toMatchObject({ id: 'pit', face: 'down' });
    expect(ids(table.missions[0].underMission)).toEqual(['snare']);
    expect(ids(table.dilemmaStack)).toEqual(['wall', 'maze']);
    // "(The new dilemma is overcome.)": snare gives the event, pit none.
    expect(overcomes(used)).toEqual([
      {
        kind: 'dilemmaOvercome',
        dilemma: { id: 'snare', name: 'snare' },
        missionIndex: 0,
        how: 'exchanged',
        step: STEP_OF_EVENT.dilemmaOvercome,
      },
    ]);
    expect(logEntryText(used.log[used.log.length - 1])).toContain(
      'exchanged pit with snare from the top of the dilemma pile; snare is overcome beneath rock',
    );
    // No second offer, for snare or for pit.
    expect(trialOffer(used)).toBeUndefined();
    const undone = gameReducer(used, { type: 'undo' } as GameAction);
    expect(undone.table).toEqual(revealed.table);
    expect(trialOffer(undone)).toBeDefined();
  });

  it('has no effect with an empty dilemma pile', () => {
    const revealed = gameReducer(soloFacing([]), { type: 'flip', id: 'pit' });
    const used = gameReducer(revealed, { type: 'useTrigger', target: trialOffer(revealed)!.target });
    expect(ids(used.table.dilemmaStack)).toEqual(['pit', 'wall', 'maze']);
    expect(ids(used.table.discard)).toEqual(['trial']);
    expect(overcomes(used)).toEqual([]);
    expect(logEntryText(used.log[used.log.length - 1])).toContain('exchanged no dilemma');
  });
});

describe('The Trial Never Ended in a bot game (#2170)', () => {
  // The dilemma revealed with no effect, The Trial Never Ended in the core, and the flip that revealed it in the log.
  const deal = (): GameState => {
    const table = dealRevealFixtureWithDeck('bot-resolve-noeffect', false, { core: [trialRow] }).table;
    const top = table.dilemmaStack[0];
    const flip = {
      kind: 'flip',
      cards: [{ name: top.card!.originalName!, face: 'up' }],
      turn: table.turn,
      segment: table.segment,
    } as never;
    return { ...initialGameState(table), log: [flip] };
  };
  const trialId = (s: GameState) => s.table.core.find((c) => c.card?.originalName === TRIAL)?.id;

  it('stops the Resolve before the overcome while the offer stands, and the press declines it', () => {
    const s = deal();
    expect(aboutToOvercomeEventOf(s.table)).toMatchObject({ kind: 'aboutToOvercome', bot: true, action: 0 });
    const offer = trialOffer(s)!;
    expect(offer.target.action).toBe(0);
    const step = botResolveStepOf(s)!;
    expect(step.press.actions).toEqual([{ kind: 'overcome', ids: [] }]);
    expect(step.preview).toMatch(/^Next: overcome/);
    // The press overcomes the dilemma as before.
    const top = s.table.dilemmaStack[0];
    const pressed = gameReducer(s, step.press);
    expect(pressed.table.missions[pressed.table.attempt!.missionIndex].underMission.map((c) => c.id)).toContain(top.id);
    expect(overcomes(pressed).map((e) => [e.dilemma.id, e.how])).toEqual([[top.id, 'faced']]);
    expect(trialOffer(pressed)).toBeUndefined();
  });

  it("exchanges the dilemma with the top of the bot's dilemma pile, and ends its Resolve; undo restores the table", () => {
    const s = deal();
    const top = s.table.dilemmaStack[0];
    const pileTop = s.table.dilemmaPile[0];
    const missionIndex = s.table.attempt!.missionIndex;
    const used = gameReducer(s, { type: 'useTrigger', target: trialOffer(s)!.target });
    const { table } = used;
    expect(table.core.some((c) => c.id === trialId(s))).toBe(false);
    expect(table.dilemmaPile[0]).toMatchObject({ id: top.id, face: 'down' });
    const before = s.table.missions[missionIndex].underMission.map((c) => c.id);
    expect(table.missions[missionIndex].underMission.map((c) => c.id)).toEqual([...before, pileTop.id]);
    expect(table.dilemmaStack.some((c) => c.id === top.id)).toBe(false);
    // The faced dilemma's Resolve ends: no overcome is left to press, and no offer.
    expect(table.attempt!.revealSnapshot!.resolved).toBe(true);
    expect(botResolveOf(table).resolvable).toBe(false);
    expect(trialOffer(used)).toBeUndefined();
    expect(overcomes(used)).toEqual([
      {
        kind: 'dilemmaOvercome',
        dilemma: { id: pileTop.id, name: cardDisplayName(pileTop.card) },
        missionIndex,
        how: 'exchanged',
        step: STEP_OF_EVENT.dilemmaOvercome,
      },
    ]);
    const undone = gameReducer(used, { type: 'undo' } as GameAction);
    expect(undone.table).toEqual(s.table);
    expect(trialOffer(undone)).toBeDefined();
  });

  it('gives no offer without the card in the core', () => {
    const table = dealRevealFixtureWithDeck('bot-resolve-noeffect').table;
    expect(aboutToOvercomeTriggersOf(initialGameState(table))).toEqual([]);
  });
});
