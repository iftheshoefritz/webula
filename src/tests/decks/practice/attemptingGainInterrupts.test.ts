import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { attemptAbilitiesOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2641 (part 18a of #2361): two interrupts used "when your … is attempting a mission", whose cost pays for a
// gain. "Interrupts will indicate when they can be used by using the word "when" …" (Play and Draw Cards, p. 8), and
// "(When/While) . . . is attempting a mission" triggers may be used until the end of the mission attempt (Glossary ›
// attempting missions, p. 16). Gained skills are not listed skills (Play and Draw Cards › Skills, p. 9). The
// interrupts are the real cards; the personnel, missions and dilemmas are invented.

const EXPLICIT_ORDERS =
  "When your [Dom] personnel is attempting a mission, discard a [Dom] personnel of a different species from hand to make him or her gain the discarded personnel's skills until the end of that mission attempt.";
const RITE =
  'When your Host is attempting a mission, discard two random cards from hand to make him or her gain Treachery and a skill of your choice until the end of this turn.';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}) =>
  card(
    id,
    {
      type: 'personnel',
      name: `crewman ${id}`,
      originalName: `Crewman ${id}`,
      integrity: '5',
      cunning: '5',
      strength: '5',
      skills: '',
      ...row,
    },
    extra,
  );
const interrupt = (id: string, title: string) => card(id, { type: 'interrupt', name: title.toLowerCase(), originalName: title });
const event = (id: string) => card(id, { type: 'event', name: `event ${id}`, originalName: `Event ${id}` });
const mission = () =>
  card('m0', {
    type: 'mission',
    name: 'far rock',
    originalName: 'Far Rock',
    missiontype: 'p',
    quadrant: 'a',
    skills: 'Diplomacy',
    points: '35',
  });
const dilemma = (id: string, face: 'up' | 'down') =>
  card(
    id,
    {
      type: 'dilemma',
      name: `snare ${id}`,
      originalName: `Snare ${id}`,
      dilemmatype: 'p',
      gametext: 'Randomly select a personnel to be stopped.',
    },
    { face },
  );

/** A planet attempt by hand at mission 0, with the top dilemma revealed (3.h); `stack: 'down'` before the reveal. */
function table(o: { team: CardInstance[]; hand: CardInstance[]; stack?: 'up' | 'down' }): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: o.hand,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission() : null,
      ships: [],
      awayTeam: i === 0 ? o.team : [],
      underMission: [],
    })),
    dilemmaStack: [dilemma('d1', o.stack === 'down' ? 'down' : 'up'), dilemma('d2', 'down')],
    attempt: { missionIndex: 0, personnel: o.team.length, subtract: 0, draw: 2, spend: 2, phase: 'face', drawn: 2 },
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const cardName = (id: string) => `Event ${id}`;
const offersOf = (game: GameState, id: string) => attemptAbilitiesOf(game).filter((o) => o.id === id);
const skillsOf = (s: GameState, id: string) => [
  ...(s.table.attempt?.timed ?? []).filter((t) => t.targetId === id).flatMap((t) => t.skills ?? []),
  ...(s.table.turnTimed ?? []).filter((t) => t.targetId === id).flatMap((t) => t.skills ?? []),
];

describe('the definitions (#2641)', () => {
  it('quote each card and open on "your personnel is attempting a mission", from the hand', () => {
    for (const [title, text] of [
      ['Explicit Orders', EXPLICIT_ORDERS],
      ['The Rite of Emergence', RITE],
    ]) {
      const [row] = attemptAbilitiesOfTitle(title);
      expect([row.text, row.source, row.window, attemptAbilityRowValid(row)]).toEqual([text, 'hand', undefined, true]);
      expect(cardDefinitionOf(title)!.abilities[0].opens).toEqual({ while: 'personnelAttempting', during: 'attemptingMission' });
    }
    expect(attemptAbilitiesOfTitle('Explicit Orders *VP')).toHaveLength(1);
    expect(attemptAbilitiesOfTitle('The Rite of Emergence (R2)')).toHaveLength(1);
  });
});

describe('Explicit Orders (#2641)', () => {
  const dom = (id: string, species: string, skills: string, extra: Partial<CardInstance> = {}) =>
    person(id, { affiliation: 'Dominion', species, skills }, extra);
  const team = () => [
    dom('vorta', 'Vorta', 'Diplomacy'),
    dom('jem', "Jem'Hadar", 'Security'),
    person('fed', { affiliation: 'Federation' }),
  ];
  const state = (hand: CardInstance[], stack: 'up' | 'down' = 'up') =>
    initialGameState(table({ team: team(), hand: [interrupt('eo', 'Explicit Orders'), ...hand], stack }));
  const changeling = () => dom('ch', 'Changeling', 'Medical, 2 Science');

  it('is offered for each [Dom] personnel with a [Dom] personnel of another species in hand', () => {
    expect(offersOf(state([changeling()]), 'eo').map((o) => o.targetId)).toEqual(['vorta', 'jem']);
    // Only after the reveal.
    expect(offersOf(state([changeling()], 'down'), 'eo')).toEqual([]);
  });

  it('is not offered with no [Dom] personnel of another species in hand', () => {
    expect(offersOf(state([person('x', { affiliation: 'Federation', species: 'Human', skills: 'Law' })]), 'eo')).toEqual([]);
    // The only [Dom] personnel in hand is a Vorta: offered for the Jem'Hadar alone.
    expect(offersOf(state([dom('v2', 'Vorta', 'Law')]), 'eo').map((o) => o.targetId)).toEqual(['jem']);
  });

  it('discards the personnel and the interrupt, and the target gains each of its skills until the end of the attempt', () => {
    const s0 = state([changeling(), event('ev')]);
    // A copy of the cost's card is one value before the cost is paid.
    expect(gainOptionsOfOffer(s0.table, offersOf(s0, 'eo')[0])).toEqual(['cost']);
    const s = send(s0, { type: 'useAttemptAbility', id: 'eo', index: 0, targetId: 'vorta', gains: ['cost'], ids: ['ch'] });
    expect(s.table.hand.map((c) => c.id)).toEqual(['ev']);
    expect(s.table.discard.map((c) => c.id)).toEqual(['ch', 'eo']);
    expect(skillsOf(s, 'vorta')).toEqual(['Medical', 'Science', 'Science']);
    expect(logEntryText(s.log.at(-1)!)).toBe(
      'Explicit Orders: played it, discarded Crewman ch, made Crewman vorta gain Medical and 2 Science (from Crewman ch) until the end of this mission attempt',
    );
    // A personnel of the target's species is refused.
    const same = state([dom('v2', 'Vorta', 'Law')]);
    expect(send(same, { type: 'useAttemptAbility', id: 'eo', index: 0, targetId: 'vorta', gains: ['cost'], ids: ['v2'] })).toBe(same);
    // The attempt's end ends the gain.
    const ended = send(s, { type: 'endAttempt' } as GameAction);
    expect(skillsOf(ended, 'vorta')).toEqual([]);
  });
});

describe('The Rite of Emergence (#2641)', () => {
  const team = () => [person('host', { species: 'Trill', keywords: 'Host.', skills: 'Science' }), person('other', { skills: 'Law' })];
  const state = (hand: CardInstance[]) =>
    initialGameState(table({ team: team(), hand: [interrupt('re', 'The Rite of Emergence'), ...hand] }));
  const use = (skill: string): GameAction => ({
    type: 'useAttemptAbility',
    id: 're',
    index: 0,
    targetId: 'host',
    gains: ['Treachery', skill],
  });

  it('is offered for a Host only, with two other cards in hand', () => {
    expect(offersOf(state([event('a'), event('b')]), 're').map((o) => o.targetId)).toEqual(['host']);
    expect(offersOf(state([event('a')]), 're')).toEqual([]);
  });

  it("gains Treachery with no pick and any skill of the player's choice", () => {
    const s = state([event('a'), event('b')]);
    const [offer] = offersOf(s, 're');
    expect(gainOptionsOfOffer(s.table, offer, 0)).toEqual(['Treachery']);
    expect(gainOptionsOfOffer(s.table, offer, 1)).toContain('Science');
    expect(gainOptionsOfOffer(s.table, offer, 1)).toContain('Treachery');
  });

  it('discards two cards at random, never the interrupt, and the action carries the roll', () => {
    const s0 = state([event('a'), event('b'), event('c')]);
    const rolled = withShuffleOrders(s0.table, use('Honor'), s0.log) as Extract<GameAction, { type: 'useAttemptAbility' }>;
    expect(rolled.picks).toHaveLength(2);
    const [[first], [second]] = rolled.picks!;
    expect(first).not.toBe(second);
    expect(['a', 'b', 'c']).toEqual(expect.arrayContaining([first, second]));
    const s = gameReducer(s0, rolled);
    expect(s.table.discard.map((c) => c.id).sort()).toEqual([first, second, 're'].sort());
    expect(s.table.hand).toHaveLength(1);
    expect(skillsOf(s, 'host')).toEqual(['Treachery', 'Honor']);
    expect(logEntryText(s.log.at(-1)!)).toBe(
      `The Rite of Emergence: played it, discarded ${cardName(first)}, discarded ${cardName(second)}, made Crewman host gain Treachery and Honor until the end of the turn`,
    );
    // An undo and a redo discard the same two.
    const undone = gameReducer(s, { type: 'undo' } as GameAction);
    expect(undone.table.hand.map((c) => c.id)).toEqual(['re', 'a', 'b', 'c']);
    expect(gameReducer(undone, { type: 'redo' } as GameAction).table.discard.map((c) => c.id)).toEqual(s.table.discard.map((c) => c.id));
    // A pick that is the interrupt itself, or the same card twice, is refused.
    expect(gameReducer(s0, { ...use('Honor'), picks: [['re'], ['a']] } as GameAction)).toBe(s0);
    expect(gameReducer(s0, { ...use('Honor'), picks: [['a'], ['a']] } as GameAction)).toBe(s0);
  });

  it('lasts past the end of the attempt, to the end of the turn', () => {
    const s = send(state([event('a'), event('b')]), use('Honor'));
    expect(s.table.hand).toEqual([]);
    const ended = send(s, { type: 'endAttempt' } as GameAction);
    expect(skillsOf(ended, 'host')).toEqual(['Treachery', 'Honor']);
  });
});
