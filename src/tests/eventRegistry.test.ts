// Issue #3256 (batch 0 of #3184): the registry of the event kinds, `EVENT_SPECS`, gives each kind the step, the subjects
// and the mission it had before the registry. `STEP_OF_EVENT` is the table of 52 entries it held, written out here; the
// subjects and the mission of each kind are those of the `switch` of `eventSubjects` and the chain of `eventMissionIndex`
// it replaced. A kind missing from `EVENT_SPECS` is a type error (`yarn typecheck`), so no test here checks that.
import { EVENT_SPECS, isKnownEvent } from '../lib/triggers/events';
import {
  eventMissionIndex,
  eventSubjects,
  laterEffectJoinsAction,
  STEP_OF_EVENT,
  stepOfEvent,
  type GameEvent,
  type GameEventKind,
} from '../lib/triggers/model';

const STEPS = {
  played: 'play.played',
  aboutToPlay: 'play.prevent',
  aboutToDrawCard: 'cards.aboutToDraw',
  drew: 'cards.drawn',
  attemptStarted: 'attempt.begins',
  aboutToDrawDilemmas: 'attempt.aboutToDrawDilemmas',
  dilemmasDrawn: 'attempt.drawnDilemmas',
  dilemmasChosen: 'attempt.chosenDilemmas',
  aboutToRevealDilemma: 'dilemma.aboutToReveal',
  dilemmaRevealed: 'dilemma.revealed',
  aboutToFaceDilemma: 'dilemma.aboutToFace',
  dilemmaResolved: 'dilemma.resolved',
  facingDilemma: 'dilemma.action',
  aboutTo: 'dilemma.action',
  aboutToOvercome: 'dilemma.aboutToOvercome',
  aboutToReturn: 'dilemma.aboutToReturn',
  dilemmaOvercome: 'dilemma.overcome',
  missionCompleted: 'mission.completed',
  checkingRequirements: 'attempt.checkingRequirements',
  aboutToFail: 'attempt.aboutToFail',
  attemptFailed: 'attempt.failed',
  shipMoved: 'ship.moved',
  combatBegan: 'combat.begins',
  inCombat: 'combat.inProgress',
  combatResult: 'combat.result',
  combatEnded: 'combat.ends',
  engagementBegan: 'engagement.begins',
  engagementResult: 'engagement.result',
  engagementEnded: 'engagement.ends',
  exchanged: 'cards.exchanged',
  placed: 'cards.placed',
  aboutToTake: 'cards.aboutToTake',
  taken: 'cards.taken',
  cardsExamined: 'cards.examined',
  cardsRevealed: 'cards.revealed',
  destroyed: 'cards.destroyed',
  returned: 'cards.returned',
  discarded: 'cards.discarded',
  removedFromGame: 'cards.removedFromGame',
  damageRemoved: 'damage.removed',
  downloaded: 'cards.downloaded',
  shuffled: 'cards.shuffled',
  skillGained: 'skill.gained',
  stopped: 'stopped',
  unstopped: 'unstopped',
  killed: 'killed',
  brigged: 'brigged',
  commandLost: 'command.lost',
  turnStarted: 'turn.start',
  segmentStarted: 'segment.started',
  segmentEnded: 'segment.ended',
  turnEnding: 'turn.end',
};

// Every field an event can hold its subjects or its mission in, each with cards of its own name.
const FIELDS = {
  card: { id: 'card', name: 'Card' },
  cards: [{ id: 'cards', name: 'Cards' }],
  dilemma: { id: 'dilemma', name: 'Dilemma' },
  facing: [{ id: 'facing', name: 'Facing' }],
  personnel: [{ id: 'personnel', name: 'Personnel' }],
  involved: [{ id: 'involved', name: 'Involved' }],
  ship: { id: 'ship', name: 'Ship' },
  ships: [{ id: 'ships', name: 'Ships' }],
  original: [{ id: 'original', name: 'Original' }],
  replacement: [{ id: 'replacement', name: 'Replacement' }],
  missionIndex: 2,
  to: { missionIndex: 4, quadrant: 'a', headquarters: false },
};
type Field = keyof typeof FIELDS;

// Each kind: the fields its subjects come from, in order, and the field its mission comes from, or none. `dilemmasDrawn`
// and `placed` carry a `missionIndex` that gives no mission.
const EXPECTED: Record<GameEventKind, [Field[], 'missionIndex' | 'to' | null]> = {
  played: [['card'], 'missionIndex'],
  aboutToPlay: [['card'], 'missionIndex'],
  aboutToDrawCard: [[], null],
  drew: [[], null],
  attemptStarted: [[], 'missionIndex'],
  aboutToDrawDilemmas: [['personnel'], 'missionIndex'],
  dilemmasDrawn: [[], null],
  dilemmasChosen: [[], 'missionIndex'],
  aboutToRevealDilemma: [['personnel'], 'missionIndex'],
  dilemmaRevealed: [['dilemma', 'facing'], 'missionIndex'],
  aboutToFaceDilemma: [['personnel'], 'missionIndex'],
  dilemmaResolved: [['dilemma'], null],
  facingDilemma: [['personnel'], 'missionIndex'],
  aboutTo: [['cards'], 'missionIndex'],
  aboutToOvercome: [['dilemma'], 'missionIndex'],
  aboutToReturn: [['dilemma'], 'missionIndex'],
  dilemmaOvercome: [['dilemma'], 'missionIndex'],
  missionCompleted: [[], 'missionIndex'],
  checkingRequirements: [['personnel'], 'missionIndex'],
  aboutToFail: [['cards'], 'missionIndex'],
  attemptFailed: [['involved'], 'missionIndex'],
  shipMoved: [['ship'], 'to'],
  combatBegan: [['personnel'], 'missionIndex'],
  inCombat: [['personnel'], 'missionIndex'],
  combatResult: [['personnel'], 'missionIndex'],
  combatEnded: [['personnel'], 'missionIndex'],
  engagementBegan: [['ships', 'personnel'], 'missionIndex'],
  engagementResult: [['ships', 'personnel'], 'missionIndex'],
  engagementEnded: [['ships', 'personnel'], 'missionIndex'],
  exchanged: [['original', 'replacement'], null],
  placed: [['cards'], null],
  aboutToTake: [['cards'], null],
  taken: [['cards'], null],
  cardsExamined: [[], null],
  cardsRevealed: [['cards'], null],
  destroyed: [['cards'], null],
  returned: [['cards'], null],
  discarded: [['cards'], null],
  removedFromGame: [['cards'], null],
  damageRemoved: [['cards'], null],
  downloaded: [[], null],
  shuffled: [[], null],
  skillGained: [['cards'], null],
  stopped: [['cards'], null],
  unstopped: [['cards'], null],
  killed: [['cards'], null],
  brigged: [['cards'], null],
  commandLost: [['cards'], null],
  turnStarted: [[], null],
  segmentStarted: [[], null],
  segmentEnded: [[], null],
  turnEnding: [[], null],
};

const eventOf = (kind: string) => ({ ...FIELDS, kind }) as unknown as GameEvent;

describe('the registry of the event kinds (#3256)', () => {
  it('builds STEP_OF_EVENT as the table it was', () => {
    expect(STEP_OF_EVENT).toEqual(STEPS);
    expect(Object.keys(EVENT_SPECS).sort()).toEqual(Object.keys(STEPS).sort());
    expect(Object.keys(EXPECTED).sort()).toEqual(Object.keys(STEPS).sort());
  });

  it.each(Object.keys(EXPECTED) as GameEventKind[])('gives %s its step, its subjects and its mission', (kind) => {
    const [fields, mission] = EXPECTED[kind];
    const event = eventOf(kind);
    expect(stepOfEvent(event)).toBe(STEPS[kind]);
    expect(eventSubjects(event)).toEqual(fields.flatMap((f) => FIELDS[f]));
    expect(eventMissionIndex(event)).toBe(mission === 'to' ? 4 : mission === 'missionIndex' ? 2 : undefined);
  });

  it('gives a discard with no cards, of a save from before #2958, no subject', () => {
    expect(eventSubjects({ kind: 'discarded', from: 'hand', count: 1 } as unknown as GameEvent)).toEqual([]);
  });

  // #3304: the filter of `offersAt` on the events of a later effect entry is a field of the spec.
  it('joins a download and a discard of the top of the draw deck, of a later effect entry, to the action', () => {
    const joining = (Object.keys(EVENT_SPECS) as GameEventKind[]).filter((k) => EVENT_SPECS[k].joinsActionFromLaterEffect !== undefined);
    expect(joining.sort()).toEqual(['discarded', 'downloaded']);
    expect(laterEffectJoinsAction({ kind: 'downloaded', cards: [], to: 'hand' } as unknown as GameEvent)).toBe(true);
    expect(laterEffectJoinsAction({ kind: 'discarded', from: 'drawDeckTop', count: 1, cards: [] } as GameEvent)).toBe(true);
    expect(laterEffectJoinsAction({ kind: 'discarded', from: 'hand', count: 1, cards: [] } as GameEvent)).toBe(false);
    expect(laterEffectJoinsAction({ kind: 'killed', cards: [], byDilemma: false } as GameEvent)).toBe(false);
  });

  it('gives a kind it does not know, or a name such as toString, no subjects and no mission', () => {
    for (const kind of ['noSuchEvent', 'toString', 'constructor', '__proto__']) {
      expect(isKnownEvent({ kind })).toBe(false);
      expect(eventSubjects(eventOf(kind))).toEqual([]);
      expect(eventMissionIndex(eventOf(kind))).toBeUndefined();
    }
    expect(STEP_OF_EVENT['noSuchEvent' as GameEventKind]).toBeUndefined();
  });
});
