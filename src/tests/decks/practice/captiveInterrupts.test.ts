import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { attemptAbilitiesOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { hasCaptive } from '../../../lib/tableView';

// Issue #2642 (part 18b of #2361): three interrupts used when your personnel is attempting a mission. "(When/While)
// . . . is attempting a mission" triggers process and may be used at any time until the end of step 4.a (3.h), and until
// the end of the mission attempt (5.a) (Glossary › attempting missions, p. 16). A captive is "an opponent's personnel in
// your brig" (Other Important Rules › Brig and Captives, p. 13). The interrupts are the real cards; the personnel,
// missions and dilemmas are invented.

const MEANS_OF_CONTROL =
  'When your [Car] personnel is attempting a mission, he or she is attributes +2 and gains all skills from that captive until the end of this turn.';
const MEANS_OF_CONTROL_PLAY = 'To play this interrupt, you must have a captive.';
const WE_ARE_KLINGON =
  'When your [Kli] personnel is attempting a mission, he or she is Strength +1 until the end of that mission attempt (or +3 if you command {Kahless}).';
const EXPERTISE =
  'When your Android or Hologram is attempting a mission, he or she gains all skills from your captive or a personnel you do not own on your Holoprogram event until the end of the mission attempt.';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, row: Record<string, unknown>) =>
  card(id, {
    type: 'personnel',
    name: `crewman ${id}`,
    originalName: `Crewman ${id}`,
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: '',
    ...row,
  });
const interrupt = (id: string, title: string) => card(id, { type: 'interrupt', name: title.toLowerCase(), originalName: title });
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

/** A planet attempt at mission 0, in the facing with the top dilemma revealed (3.h). */
function table(o: { team: CardInstance[]; hand: CardInstance[]; brig?: CardInstance[] }): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: o.hand,
    brig: o.brig ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission() : null,
      ships: [],
      awayTeam: i === 0 ? o.team : [],
      underMission: [],
    })),
    dilemmaStack: [dilemma('d1', 'up'), dilemma('d2', 'down')],
    attempt: { missionIndex: 0, personnel: o.team.length, subtract: 0, draw: 2, spend: 2, phase: 'face', drawn: 2 },
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const use = (id: string, targetId: string, gains?: string[]): GameAction => ({
  type: 'useAttemptAbility',
  id,
  index: 0,
  targetId,
  ...(gains ? { gains } : {}),
});
const offersOf = (game: GameState, id: string) => attemptAbilitiesOf(game).filter((o) => o.id === id);
const captive = () => person('cap', { affiliation: 'Federation', skills: '2 Diplomacy, Medical' });

describe('the definitions (#2642)', () => {
  it('quote each card and open on "your personnel is attempting a mission", from the hand', () => {
    for (const [title, text] of [
      ['Means of Control', MEANS_OF_CONTROL],
      ['We Are Klingon', WE_ARE_KLINGON],
      ['We Require Your Expertise', EXPERTISE],
    ]) {
      const [row] = attemptAbilitiesOfTitle(title);
      expect([row.text, row.source, attemptAbilityRowValid(row)]).toEqual([text, 'hand', true]);
    }
    expect(cardDefinitionOf('Means of Control')!.abilities.map((a) => a.clause)).toEqual([MEANS_OF_CONTROL_PLAY, MEANS_OF_CONTROL]);
  });

  it('"you have a captive" holds while the brig holds a personnel', () => {
    expect(hasCaptive().holds(tableViewOf(table({ team: [], hand: [] })))).toBe(false);
    expect(hasCaptive().holds(tableViewOf(table({ team: [], hand: [], brig: [captive()] })))).toBe(true);
  });
});

describe('Means of Control (#2642)', () => {
  const team = () => [person('car', { affiliation: 'Cardassian', skills: 'Officer' }), person('fed', { affiliation: 'Federation' })];
  const state = (brig = [captive()]) => initialGameState(table({ team: team(), hand: [interrupt('mc', 'Means of Control')], brig }));

  it('is offered for a [Car] personnel only, with the skills of the captive', () => {
    const offers = offersOf(state(), 'mc');
    expect(offers.map((o) => o.targetId)).toEqual(['car']);
    expect(gainOptionsOfOffer(state().table, offers[0])).toEqual(['cap']);
  });

  it('is not offered with no captive', () => {
    expect(offersOf(state([]), 'mc')).toEqual([]);
  });

  it('makes the personnel attributes +2 with every skill of the captive until the end of the turn', () => {
    const s = send(state(), use('mc', 'car', ['cap']));
    expect(s.table.turnTimed).toEqual([
      { title: 'Means of Control', sourceId: 'mc', targetId: 'car', changes: {}, skills: ['Diplomacy', 'Diplomacy', 'Medical'] },
      { title: 'Means of Control', sourceId: 'mc', targetId: 'car', changes: { integrity: 2, cunning: 2, strength: 2 } },
    ]);
    expect(s.table.discard.map((c) => c.id)).toEqual(['mc']);
    expect(s.table.brig.map((c) => c.id)).toEqual(['cap']);
  });
});

describe('We Are Klingon (#2642)', () => {
  const team = (more: CardInstance[] = []) => [
    person('kli', { affiliation: 'Klingon' }),
    person('fed', { affiliation: 'Federation' }),
    ...more,
  ];
  const state = (more: CardInstance[] = []) => initialGameState(table({ team: team(more), hand: [interrupt('wk', 'We Are Klingon')] }));

  it('is offered for a [Kli] personnel only', () => {
    expect(offersOf(state(), 'wk').map((o) => o.targetId)).toEqual(['kli']);
  });

  it('makes the personnel Strength +1 until the end of the attempt', () => {
    const s = send(state(), use('wk', 'kli'));
    expect(s.table.attempt?.timed).toEqual([{ title: 'We Are Klingon', sourceId: 'wk', targetId: 'kli', changes: { strength: 1 } }]);
    expect(s.table.turnTimed ?? []).toEqual([]);
    expect(s.table.discard.map((c) => c.id)).toEqual(['wk']);
  });

  it('makes the personnel Strength +3 while you command Kahless, any subtitle', () => {
    const kahless = person('kah', { affiliation: 'Klingon', name: 'kahless', originalName: 'Kahless', subtitle: 'The Unforgettable' });
    const s = send(state([kahless]), use('wk', 'kli'));
    expect(s.table.attempt?.timed).toEqual([{ title: 'We Are Klingon', sourceId: 'wk', targetId: 'kli', changes: { strength: 3 } }]);
  });
});

describe('We Require Your Expertise (#2642)', () => {
  const team = () => [person('and', { species: 'Android' }), person('holo', { species: 'Hologram' }), person('hum', { species: 'Human' })];
  const state = (brig = [captive()]) =>
    initialGameState(table({ team: team(), hand: [interrupt('ex', 'We Require Your Expertise')], brig }));

  it('is offered for an Android or a Hologram, and only with a captive', () => {
    expect(offersOf(state(), 'ex').map((o) => o.targetId)).toEqual(['and', 'holo']);
    expect(offersOf(state([]), 'ex')).toEqual([]);
  });

  it('gives every skill of the captive until the end of the attempt', () => {
    const s = send(state(), use('ex', 'holo', ['cap']));
    expect(s.table.attempt?.timed).toEqual([
      { title: 'We Require Your Expertise', sourceId: 'ex', targetId: 'holo', changes: {}, skills: ['Diplomacy', 'Diplomacy', 'Medical'] },
    ]);
    expect(s.table.discard.map((c) => c.id)).toEqual(['ex']);
  });
});
