import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { attemptAbilitiesOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';

// Issue #2401 (batch 5 of #2361): the interrupts used when your personnel is attempting a mission, or begins one.
// "Interrupts will indicate when they can be used by using the word "when" (meaning the interrupt can only be played
// when the indicated trigger occurs)" (Play and Draw Cards, p. 8), and "(When/While) . . . is attempting a mission"
// triggers process and may be used at any time until the end of step 4.a (3.h), and until the end of the mission
// attempt (5.a) (Glossary › attempting missions, p. 16). "1. … b. "When . . . begins a mission attempt" triggers
// process." (the same, p. 16). The interrupts are the real cards; the personnel, missions and events are invented.

const STANDARD_PUNISHMENT =
  'When your personnel is attempting a mission, make each of your [AU][Pa] personnel attributes +1 until the end of this mission attempt.';
const COMFORT_WOMEN =
  'When your Gul or Legate is attempting a mission, he or she gains one skill from your non-[Car] personnel at that mission. Also, each of your Guls and Legates involved is attributes +1. These effects last until the end of that mission attempt.';
const COUNSELING =
  'When your personnel is attempting a mission, he or she gains a skill from your [TNG] personnel present until the end of that mission attempt.';
const DAY_LONG =
  'When your [Kli] personnel is attempting a non-[AQ] mission, he or she is attributes +1 for each Assault or Maneuver event in your core until the end of that mission attempt (limit +5).';
const ACCESSION =
  'When your Anthropology personnel begins a mission attempt, take a [Baj] personnel you do not command from your discard pile and place him or her present with that Anthropology personnel. (You now command him or her.) That personnel joins the mission attempt. Remove this interrupt from the game.';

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
const event = (id: string, keywords: string) => card(id, { type: 'event', name: `event ${id}`, originalName: `Event ${id}`, keywords });
const mission = (quadrant: string) =>
  card('m0', {
    type: 'mission',
    name: 'far rock',
    originalName: 'Far Rock',
    missiontype: 'p',
    quadrant,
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

/**
 * A planet attempt by hand at mission 0, in the facing with the top dilemma revealed (3.h) by default; `stack: 'down'`
 * before the reveal, `stack: 'empty'` once the stack is empty (5.a), `phase: 'choose'` in the choice of dilemmas.
 */
function table(o: {
  team: CardInstance[];
  hand: CardInstance[];
  core?: CardInstance[];
  crew?: CardInstance[];
  quadrant?: string;
  stack?: 'up' | 'down' | 'empty';
  phase?: 'face' | 'choose';
}): TableState {
  const stack = o.stack === 'empty' ? [] : [dilemma('d1', o.stack === 'down' ? 'down' : 'up'), dilemma('d2', 'down')];
  const ship = o.crew ? [card('s1', { type: 'ship', name: 'invented ship', originalName: 'Invented Ship' }, { crew: o.crew })] : [];
  return {
    ...initialTableState,
    segment: 'orders',
    hand: o.hand,
    core: o.core ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission(o.quadrant ?? 'a') : null,
      ships: i === 0 ? ship : [],
      awayTeam: i === 0 ? o.team : [],
      underMission: [],
    })),
    dilemmaStack: stack,
    attempt: { missionIndex: 0, personnel: o.team.length, subtract: 0, draw: 2, spend: 2, phase: o.phase ?? 'face', drawn: 2 },
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const use = (id: string, targetId: string, skill?: string): GameAction => ({
  type: 'useAttemptAbility',
  id,
  index: 0,
  targetId,
  ...(skill ? { skill } : {}),
});
const offersOf = (game: GameState, id: string) => attemptAbilitiesOf(game).filter((o) => o.id === id);

describe('the definitions (#2401)', () => {
  it('quote each card and open on "your personnel is attempting a mission", from the hand', () => {
    for (const [title, text] of [
      ['Standard Punishment', STANDARD_PUNISHMENT],
      ['Comfort Women', COMFORT_WOMEN],
      ['I Need A Little Counseling', COUNSELING],
      ['A Day Long Remembered', DAY_LONG],
    ]) {
      const [row] = attemptAbilitiesOfTitle(title);
      expect([row.text, row.source, attemptAbilityRowValid(row)]).toEqual([text, 'hand', true]);
      expect(cardDefinitionOf(title)!.abilities[0].opens).toEqual({ while: 'personnelAttempting', during: 'attemptingMission' });
    }
    expect(attemptAbilitiesOfTitle('I Need A Little Counseling *VP')).toHaveLength(1);
    const [accession] = triggerRowsOf('Accession');
    expect([accession.text, accession.source, accession.event.kind, accession.removeFromGame]).toEqual([
      ACCESSION,
      'hand',
      'attemptStarted',
      true,
    ]);
    expect(cardDefinitionOf('Accession')!.abilities.map((a) => a.clause)).toEqual([
      'To play this interrupt, you must command six [Baj] personnel.',
      ACCESSION,
    ]);
  });
});

describe('Standard Punishment (#2401)', () => {
  const team = () => [
    person('p1', { icons: '[AU][Pa]' }),
    person('p2', { icons: '[AU][Pa]' }, { stopped: true }),
    person('p3', { icons: '[AU]' }),
    person('p4', { icons: '[Pa]' }),
  ];
  const hand = () => [interrupt('sp', 'Standard Punishment'), interrupt('sp2', 'Standard Punishment')];

  it('is offered at 3.h and 5.a, once for its copies, and not before the reveal or in the choice', () => {
    expect(offersOf(initialGameState(table({ team: team(), hand: hand() })), 'sp').map((o) => o.targetId)).toEqual(['sp']);
    expect(attemptAbilitiesOf(initialGameState(table({ team: team(), hand: hand() }))).filter((o) => o.id === 'sp2')).toEqual([]);
    expect(offersOf(initialGameState(table({ team: team(), hand: hand(), stack: 'empty' })), 'sp')).toHaveLength(1);
    expect(offersOf(initialGameState(table({ team: team(), hand: hand(), stack: 'down' })), 'sp')).toEqual([]);
    expect(offersOf(initialGameState(table({ team: team(), hand: hand(), phase: 'choose' })), 'sp')).toEqual([]);
  });

  it('makes each unstopped [AU][Pa] personnel involved attributes +1, and plays the interrupt to the discard pile', () => {
    const s = send(initialGameState(table({ team: team(), hand: hand() })), use('sp', 'sp'));
    expect(s.table.attempt?.timed).toEqual([
      { title: 'Standard Punishment', sourceId: 'sp', targetId: 'p1', changes: { integrity: 1, cunning: 1, strength: 1 } },
    ]);
    expect(s.table.hand.map((c) => c.id)).toEqual(['sp2']);
    expect(s.table.discard.map((c) => c.id)).toEqual(['sp']);
    expect(logEntryText(s.log.at(-1)!)).toBe(
      'Standard Punishment: played it, made Crewman p1 attributes +1 until the end of this mission attempt',
    );
    // One undo takes it all back.
    expect(send(s, { type: 'undo' } as GameAction).table.hand.map((c) => c.id)).toEqual(['sp', 'sp2']);
  });

  it('is not offered with no [AU][Pa] personnel involved', () => {
    expect(offersOf(initialGameState(table({ team: [person('p3', { icons: '[AU]' })], hand: hand() })), 'sp')).toEqual([]);
  });
});

describe('Comfort Women (#2401)', () => {
  const team = () => [
    person('gul', { affiliation: 'Cardassian', keywords: 'Gul.', skills: 'Treachery' }),
    person('legate', { affiliation: 'Cardassian', keywords: 'Legate.', skills: 'Security' }),
    person('fed', { affiliation: 'Federation', skills: 'Medical, Biology' }),
    person('car', { affiliation: 'Cardassian', skills: 'Officer' }),
  ];
  const state = () =>
    initialGameState(
      table({
        team: team(),
        crew: [person('pilot', { affiliation: 'Bajoran', skills: 'Navigation' })],
        hand: [interrupt('cw', 'Comfort Women')],
      }),
    );

  it('is offered for each Gul or Legate, with the skills of the non-[Car] personnel at that mission', () => {
    const offers = offersOf(state(), 'cw');
    expect(offers.map((o) => o.targetId)).toEqual(['gul', 'legate']);
    expect(gainOptionsOfOffer(state().table, offers[0])).toEqual(['Biology', 'Medical', 'Navigation']);
  });

  it('gives the skill to the chosen one and attributes +1 to each Gul and Legate involved', () => {
    const s = send(state(), use('cw', 'gul', 'Medical'));
    expect(s.table.attempt?.timed).toEqual([
      { title: 'Comfort Women', sourceId: 'cw', targetId: 'gul', changes: {}, skills: ['Medical'] },
      { title: 'Comfort Women', sourceId: 'cw', targetId: 'gul', changes: { integrity: 1, cunning: 1, strength: 1 } },
      { title: 'Comfort Women', sourceId: 'cw', targetId: 'legate', changes: { integrity: 1, cunning: 1, strength: 1 } },
    ]);
    expect(logEntryText(s.log.at(-1)!)).toBe(
      'Comfort Women: played it, made Crewman gul gain Medical and made Crewman gul and Crewman legate attributes +1 until the end of this mission attempt',
    );
    expect(gameEventsOf(s.log.at(-1)!, s.table)).toContainEqual(
      expect.objectContaining({ kind: 'skillGained', cards: [{ id: 'gul', name: 'Crewman gul' }], skill: 'Medical' }),
    );
  });

  it('refuses a skill of a [Car] personnel, a use with no skill, and a target that is no Gul or Legate', () => {
    const s = state();
    expect(send(s, use('cw', 'gul', 'Officer'))).toBe(s);
    expect(send(s, use('cw', 'gul'))).toBe(s);
    expect(send(s, use('cw', 'fed', 'Biology'))).toBe(s);
  });
});

describe('I Need A Little Counseling (#2401)', () => {
  const team = () => [
    person('t1', { icons: '[TNG]', skills: 'Science' }),
    person('t2', { icons: '[TNG]', skills: 'Medical' }),
    person('x1', { skills: 'Honor' }),
    person('t3', { icons: '[TNG]', skills: 'Leadership' }, { stopped: true }),
  ];
  const state = () => initialGameState(table({ team: team(), hand: [interrupt('nc', 'I Need A Little Counseling')] }));

  it('offers each personnel the skills of the other unstopped [TNG] personnel present', () => {
    const offers = offersOf(state(), 'nc');
    expect(offers.map((o) => [o.targetId, gainOptionsOfOffer(state().table, o)])).toEqual([
      ['t1', ['Medical']],
      ['t2', ['Science']],
      ['x1', ['Medical', 'Science']],
    ]);
  });

  it('gives the picked skill until the end of the attempt', () => {
    const s = send(state(), use('nc', 'x1', 'Science'));
    expect(s.table.attempt?.timed).toEqual([
      { title: 'I Need A Little Counseling', sourceId: 'nc', targetId: 'x1', changes: {}, skills: ['Science'] },
    ]);
    expect(s.table.discard.map((c) => c.id)).toEqual(['nc']);
    expect(logEntryText(s.log.at(-1)!)).toBe(
      'I Need A Little Counseling: played it, made Crewman x1 gain Science until the end of this mission attempt',
    );
  });
});

describe('A Day Long Remembered (#2401)', () => {
  const team = () => [person('k1', { affiliation: 'Klingon' }), person('f1', { affiliation: 'Federation' })];
  const events = (n: number) => Array.from({ length: n }, (_, i) => event(`e${i}`, i % 2 ? 'Maneuver.' : 'Assault.'));
  const state = (quadrant: string, core: CardInstance[]) =>
    initialGameState(table({ team: team(), hand: [interrupt('dl', 'A Day Long Remembered')], core, quadrant }));

  it('is offered only for a [Kli] personnel at a non-[AQ] mission', () => {
    expect(offersOf(state('a', events(2)), 'dl')).toEqual([]);
    expect(offersOf(state('g', events(2)), 'dl').map((o) => o.targetId)).toEqual(['k1']);
  });

  it('is attributes +1 for each Assault or Maneuver event in the core, limit +5', () => {
    const three = send(state('g', [...events(3), event('other', 'Decay: 3.')]), use('dl', 'k1'));
    expect(three.table.attempt?.timed?.[0].changes).toEqual({ integrity: 3, cunning: 3, strength: 3 });
    const seven = send(state('d', events(7)), use('dl', 'k1'));
    expect(seven.table.attempt?.timed?.[0].changes).toEqual({ integrity: 5, cunning: 5, strength: 5 });
    expect(logEntryText(seven.log.at(-1)!)).toBe(
      'A Day Long Remembered: played it, made Crewman k1 attributes +5 until the end of this mission attempt',
    );
  });
});

describe('Accession (#2401)', () => {
  const baj = (id: string, extra: Record<string, unknown> = {}) => person(id, { affiliation: 'Bajoran', ...extra });
  const team = (anthropology = true) => [
    baj('b1', { skills: anthropology ? 'Anthropology' : 'Honor' }),
    ...['b2', 'b3', 'b4', 'b5', 'b6'].map((id) => baj(id)),
  ];
  function startedWith(o: { team?: CardInstance[] } = {}): GameState {
    const t = table({ team: o.team ?? team(), hand: [interrupt('acc', 'Accession')] });
    const base: TableState = {
      ...t,
      attempt: undefined,
      dilemmaStack: [],
      dilemmaPile: [dilemma('d1', 'down'), dilemma('d2', 'down')],
      discard: [
        baj('kira', { name: 'kira nerys', originalName: 'Kira Nerys', unique: 'y' }),
        baj('kira2', { name: 'crewman b2', originalName: 'Crewman b2', unique: 'y' }),
        person('fed', { affiliation: 'Federation' }),
      ],
    };
    return send(initialGameState(base), {
      type: 'startAttempt',
      missionIndex: 0,
      personnel: base.missions[0].awayTeam.length,
      subtract: 0,
    });
  }
  const offer = (s: GameState) => pendingTriggersOf(s).find((o) => o.name === 'Accession');

  it('is offered from the hand when an Anthropology personnel begins an attempt, with six [Baj] personnel commanded', () => {
    expect(offer(startedWith())?.event.kind).toBe('attemptStarted');
    expect(offer(startedWith({ team: team(false) }))).toBeUndefined();
    expect(offer(startedWith({ team: team().slice(0, 5) }))).toBeUndefined();
  });

  it('places a [Baj] personnel the player does not command from the discard pile in the attempt, and removes itself from the game', () => {
    const started = startedWith();
    const used = send(started, { type: 'useTrigger', target: offer(started)!.target });
    // In the resolving zone while its stage runs (#2595).
    expect(used.table.resolving.map((c) => c.id)).toEqual(['acc']);
    // A second copy of a commanded unique title, and a non-[Baj] personnel, are not offered.
    expect(send(used, { type: 'effectStep', ids: ['kira2'] } as GameAction)).toBe(used);
    expect(send(used, { type: 'effectStep', ids: ['fed'] } as GameAction)).toBe(used);
    const placed = send(used, { type: 'effectStep', ids: ['kira'] } as GameAction);
    expect(placed.table.missions[0].awayTeam.map((c) => c.id)).toContain('kira');
    expect(placed.table.discard.map((c) => c.id)).not.toContain('kira');
    // Then removed from the game.
    expect(placed.table.resolving).toEqual([]);
    expect(placed.table.discard.find((c) => c.id === 'acc')?.removedFromGame).toBe(true);
    expect(gameEventsOf(placed.log.at(-1)!, placed.table)).toContainEqual(
      expect.objectContaining({ kind: 'placed', cards: [{ id: 'kira', name: 'Kira Nerys' }], to: 'joinsAttempt' }),
    );
  });
});
