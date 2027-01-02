import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { tableViewOf } from '../../app/decks/practice/tableView';
import { REPLACE_PICK_FIXTURE_TITLE as REPLACE_PICK_TITLE, SELECT_AGAIN_FIXTURE_TITLE as SELECT_AGAIN_TITLE } from '../../lib/practiceDeck';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilitiesOfTitle, type AttemptAbility } from '../../lib/attemptAbilities';
import { CARD_DEFINITIONS, defineCard, indexOf, type CardDefinition } from '../../lib/cards';
import { PERSONNEL_PLUS, triggered } from '../../lib/cards/actionAbilities';
import { COST_4_OR_MORE, discardFromHand, discardTopByDownloadedCost, download, draw, score, shuffle } from '../../lib/effectSteps';
import { personnel, requiresSkill, shipWithCommanderAt, type ViewCard } from '../../lib/tableView';
import {
  inChipOrder,
  trigger,
  triggerRow,
  TRIGGER_ROWS,
  triggerRowsFor,
  triggerRowsOf,
  type GameEvent,
  type GameEventKind,
  type TriggerContext,
  type TriggerRow,
} from '../../lib/triggers';
import { isNebula } from '../../lib/triggers/events/missionCompleted';
import { playedPersonnel } from '../../lib/triggers/events/play';
import { noStaffingIcon, replacePickRow, rolled, stfIcon } from '../../lib/triggers/events/dilemmaRevealed';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../../lib/useLimit';
import { expectSameRegistry } from '../fixtures/registryEquality';

// Issue #1999: the trigger rows and the attempt abilities moved from `triggers/titles/` and `attemptAbilities/index.ts`
// into the card definitions. The "before" lists are the rows as those files wrote them, with invented cards on the
// table for the functions of the rows.

const STORIL = 'Storil Courageous Captain';
const WORF = 'Worf Honorable Explorer';
const IKATIKA = "Ikat'ika Honorable Warrior";

// The delayed kill that `titles/delayed.ts` derived from each attempt ability with `killAtEndOfTurn`.
const delayed = (title: string): TriggerRow => ({
  ...trigger(title, 'If you do this, he is killed at the end of this turn.', 'table', { kind: 'turnEnding' }, [], {
    useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
  }),
  afterAbility: 0,
});

// Dessert Disaster's step names its tests since #2917.
const DESSERT_DISASTER = replacePickRow({ replaced: noStaffingIcon, replacement: stfIcon });

const OLD_TRIGGER_ROWS: TriggerRow[] = [
  trigger(
    'Distant Exploration',
    'When you complete a mission that has a different quadrant icon than this mission, score 5 points.',
    'missionCard',
    { kind: 'missionCompleted', where: (event, { sourceSlot }) => !!sourceSlot && event.quadrant !== sourceSlot.quadrant },
    [score(5)],
  ),
  trigger(
    'Mission Accomplished',
    'When you complete a mission, if you command a staffed ship at that mission with its Commander aboard, score 5 points.',
    'core',
    { kind: 'missionCompleted' },
    [score(5)],
    { condition: shipWithCommanderAt() },
  ),
  trigger(
    'Hurried Departure',
    'When you complete a Nebula mission, you may destroy this event to score 10 points.',
    'core',
    { kind: 'missionCompleted', where: (event, { view }) => isNebula(view.missions[event.missionIndex]) },
    [score(10)],
    { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
  ),
  trigger(
    'Debate Over Dinner',
    'When a player completes this mission, he or she may score 5 points.',
    'missionCard',
    { kind: 'missionCompleted', where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
    [score(5)],
    { may: true },
  ),
  trigger(
    'U.S.S. Enterprise-E Federation Envoy',
    'When you complete a [Fed] planet mission, if this ship is at that mission, score 5 points.',
    'table',
    {
      kind: 'missionCompleted',
      mission: { type: 'p', where: (m) => m.icons.includes('[fed]') },
      where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex,
    },
    [score(5)],
  ),
  trigger(
    'U.S.S. Enterprise-D Explorer',
    'When you complete a space mission requiring Diplomacy, if this ship is at that mission, score 10 points.',
    'table',
    {
      kind: 'missionCompleted',
      mission: { type: 's', where: (m) => requiresSkill(m, 'diplomacy') },
      where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex,
    },
    [score(10)],
  ),
  trigger(
    'Enrique Muniz Dependable Troubleshooter',
    'When you play a [DS9] personnel of a species you do not command, you may draw a card. You may do this only once each turn.',
    'table',
    {
      kind: 'played',
      where: (event, { view, source }) => {
        const played = playedPersonnel(event, view);
        if (!played || played.id === source?.id || !played.icons.includes('[ds9]') || !played.species.length) return false;
        const others = personnel(view, { unstopped: true }).filter((p) => p.id !== played.id);
        return !others.some((p) => p.species.some((s) => played.species.includes(s)));
      },
    },
    [draw(1, { may: true })],
    { may: true, limit: ONCE_EACH_TURN },
  ),
  trigger(
    'VIP Welcome',
    'When a player plays a personnel who costs 3 or more, he or she may draw a card.',
    'core',
    { kind: 'played', where: (event, { view }) => (playedPersonnel(event, view)?.cost ?? 0) >= 3 },
    [draw(1, { may: true })],
    { may: true },
  ),
  trigger(
    'Quintessence',
    // Its text quotes the discard after the download too (#2568), and its tests read the affiliation (#2739).
    'At the start of your turn, you may download a [Bor] personnel or [Bor] ship. When you do this, discard cards from the top of your deck equal to the cost of that card.',
    'core',
    { kind: 'turnStarted' },
    [
      download(1, 'a [Bor] personnel or [Bor] ship', [
        { types: ['personnel'], affiliations: ['borg'] },
        { types: ['ship'], affiliations: ['borg'] },
      ]),
      shuffle(),
      discardTopByDownloadedCost(),
    ],
    { may: true },
  ),
  trigger(
    'Six of Ten Invalidation Drone',
    'At the start of each of your turns, you may discard a card from hand that has a cost of 4 or more to download a card that has a cost of 4 or more.',
    'table',
    { kind: 'turnStarted' },
    [discardFromHand(1, true, COST_4_OR_MORE), download(1, 'a card that has a cost of 4 or more', COST_4_OR_MORE), shuffle()],
    // The download in the carousel with the carousel on (#2464); the discard is on the prompt for every row (#3160).
    { may: true, prompt: 'inPlace' },
  ),
  trigger(
    'Li Nalas Legend of Bajor',
    'When this personnel is killed, you must discard a card from hand.',
    'self',
    { kind: 'killed', self: true },
    [discardFromHand(1)],
  ),
  trigger(
    'Sonak Recommended Science Officer',
    'When this personnel is killed, you may download a [TOS] personnel.',
    'self',
    { kind: 'killed', self: true },
    [download(1, 'a [TOS] personnel', [{ types: ['personnel'], icons: ['[tos]'] }]), shuffle()],
    { may: true },
  ),
  trigger(
    SELECT_AGAIN_TITLE,
    'When any number of personnel are randomly selected by a planet dilemma, you may destroy this event to ignore its results and select again.',
    'core',
    { kind: 'dilemmaRevealed', where: (event) => event.dilemmaType === 'p' && rolled(event) },
    [{ kind: 'selectAgain' }],
    { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
  ),
  trigger(
    REPLACE_PICK_TITLE,
    'When your personnel who does not have a staffing icon is randomly selected by a dilemma, you may replace him or her with one of your [Stf] personnel present.',
    'hand',
    { kind: 'dilemmaRevealed', where: DESSERT_DISASTER.where },
    DESSERT_DISASTER.steps,
    // An interrupt has no cost (#2520): the row lost its discard of itself.
    { may: true },
  ),
  trigger(
    'Unexpected Difficulties',
    'When you have drawn dilemmas, you may destroy this event to return them to your dilemma pile and draw an equal number of dilemmas.',
    'botDeck',
    { kind: 'dilemmasDrawn', where: (event) => event.bot === true },
    [{ kind: 'botRedrawDilemmas' }],
    // The once-a-game limit and the bot's policy, on the row since #2113.
    {
      may: true,
      useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      limit: { per: 'game', times: 1 },
      botPolicy: { minDrawn: 4, mode: 'cannot-fail' },
    },
  ),
  delayed(STORIL),
  delayed(WORF),
  delayed(IKATIKA),
];

const OLD_ATTEMPT_ABILITIES: AttemptAbility[] = [
  {
    title: STORIL,
    index: 0,
    text: 'While this personnel is attempting a mission, you may make the ship he is aboard Weapons +5 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Weapons +5',
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'itsShip', changes: { weapons: 5 } }, { kind: 'killAtEndOfTurn' }],
  },
  {
    title: WORF,
    index: 0,
    text: 'While this personnel is attempting a [GQ] mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Attributes +2',
    mission: { quadrant: 'g' },
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
  },
  {
    title: IKATIKA,
    index: 0,
    text: 'While this personnel is attempting a mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
    label: 'Attributes +2',
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
  },
  {
    title: 'Security Drills',
    index: 0,
    text: 'While your personnel is facing a dilemma, you may place a [Fed] card from hand on this event to make that personnel gain a skill he or she already has until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    source: 'core',
    cost: [
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, test: [{ affiliations: ['federation'] }], text: 'a [Fed] card from hand' },
        to: { kind: 'onThis' },
      },
    ],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillItHas' } }],
  },
  {
    title: 'Mardel Overseer',
    index: 0,
    text: "While this personnel is facing a dilemma, you may discard a personnel from hand to add his or her cost to this personnel's attributes until the end of that dilemma.",
    label: "Attributes + a personnel's cost",
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost' }],
  },
  {
    title: 'Borg Queen Guardian of the Hive',
    index: 0,
    text: "While this personnel is facing a dilemma, you may replace your Drone present with a Drone from your discard pile. Place the Drone you replaced in their owner's discard pile. You may do this only once each dilemma.",
    label: 'Replace a Drone',
    window: 'facingDilemma',
    limit: ONCE_PER_DILEMMA,
    steps: [{ kind: 'replace', keyword: 'Drone' }],
  },
];

// An invented table for the functions of the rows: missions of each quadrant and type, a Nebula, a mission requiring
// Diplomacy, [DS9] personnel of two species, a personnel with no staffing icon and a [Stf] one beside him.
const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const mission = (id: string, quadrant: string, missiontype: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'mission', name: id, originalName: id, quadrant, missiontype, ...extra });
const person = (id: string, extra: Record<string, unknown>) =>
  card(id, { type: 'personnel', name: id, originalName: id, cost: '2', integrity: '5', cunning: '5', strength: '5', ...extra });

const MISSIONS = [
  mission('Invented Home', 'a', 'h'),
  mission('Invented Cloud', 'g', 'p', { keywords: 'Nebula.', affiliation: '[Fed]' }),
  mission('Invented Talks', 'a', 's', { requirements: 'Diplomacy x2 and Cunning>30' }),
  mission('Invented Rock', 'd', 'p', { affiliation: '[Fed]' }),
];
const DS9_HUMAN = person('ds9-human', { icons: '[DS9]', species: 'Human', cost: '3' });
const DS9_ALIEN = person('ds9-alien', { icons: '[DS9]', species: 'Invented', cost: '4' });
const PLAIN = person('plain', { icons: '', species: 'Human' });
const STAFF = person('staff', { icons: '[Stf]', species: 'Human' });
const SHIP = card('ship', { type: 'ship', name: 'invented ship', originalName: 'Invented Ship', cost: '3' });

const TABLE: TableState = {
  ...initialTableState,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: MISSIONS[i] ?? null,
    ships: i === 2 ? [{ ...SHIP, crew: [DS9_ALIEN] }] : [],
    awayTeam: i === 1 ? [DS9_HUMAN, PLAIN, STAFF] : [],
    underMission: [],
  })),
};

const VIEW = tableViewOf(TABLE);
const viewCard = (id: string): ViewCard | null => personnel(VIEW, { unstopped: false }).find((p) => p.id === id) ?? null;

const EVENTS: GameEvent[] = [
  ...VIEW.missions.slice(0, 4).map((m): GameEvent => ({
    kind: 'missionCompleted',
    missionIndex: m.index,
    quadrant: m.quadrant,
    type: m.type,
    requirements: m.requirements,
    involved: [],
  })),
  ...[DS9_HUMAN, DS9_ALIEN, PLAIN].map((c): GameEvent => ({
    kind: 'played',
    card: { id: c.id, name: c.id },
    type: 'personnel',
    place: 'awayTeam',
  })),
  { kind: 'dilemmaRevealed', dilemma: { name: 'Invented Snare' }, dilemmaType: 'p', picks: [['plain']] },
  { kind: 'dilemmaRevealed', dilemma: { name: 'Invented Snare' }, dilemmaType: 's', picks: [['staff']] },
  { kind: 'dilemmaRevealed', dilemma: { name: 'Invented Snare' }, dilemmaType: 'p', picks: [[]] },
  { kind: 'dilemmasDrawn', count: 4, bot: true },
  { kind: 'dilemmasDrawn', count: 4 },
];
const CONTEXTS: TriggerContext[] = [
  { view: VIEW, source: null },
  ...VIEW.missions.slice(0, 4).map((sourceSlot): TriggerContext => ({ view: VIEW, source: null, sourceSlot })),
  { view: VIEW, source: viewCard('ds9-human'), sourceSlot: VIEW.missions[1] },
];
// Each `where` on each event and context, and each `mission.where` on each mission.
const ARGS: unknown[][] = [...EVENTS.flatMap((e) => CONTEXTS.map((c) => [e, c])), ...VIEW.missions.slice(0, 4).map((m) => [m])];

// The rows of cards modelled after the move, which no old row matches: the "about to" prevents of #2082 and #2083.
// Respect in Diversity (#2507): a core row on the completion. Noble Intentions (#2512) and Ohhhh! Nothing Happened!
// (#2513): core rows on a play.
const ADDED_SINCE = [
  // The removal from the game of a personnel on its own loss of command (#2457).
  'Annexation Drone',
  'Pemberton',
  // The places on the event at the start of the turn (#2566).
  'Energize',
  "Humanity's Worst Enemy",
  // The examine of the bot's dilemma pile at the start of the turn (#2567).
  'Tampering With Time',
  // The exchange beneath Ferenginar at the start of the turn (#2568).
  'Rule of Acquisition #141',
  // The set-aside draw at the start of the turn (#2569).
  'Quantum Incursions',
  // The mark at the start of Execute Orders, and the place on the event at the start of the turn (#2483).
  'Deal With the Count Man',
  'Relam',
  'Revised Chakotay Imposturous First Officer',
  'Escape',
  'The Central Command',
  'Respect in Diversity',
  'Noble Intentions',
  'Ohhhh! Nothing Happened!',
  // The rows of the core at the start of an attempt (#2560).
  'New Life',
  'Alvera Tree Ritual',
  // Running a Tight Ship (a core row) and Disinterested Visitant (an interrupt of the hand) on step 2.a (#2561).
  'Running a Tight Ship',
  'Disinterested Visitant',
  // The interrupts of the hand on a solo game's step 2.c (#2657).
  'Frantic Probe',
  'Second Breakfast',
  // Machinations, a core row on the same step (#2664).
  'Machinations',
  // A personnel's row on the same step (#2915).
  'William T. Riker Stirring Confidant',
  // The interrupts of the hand on a stop while attempting and on the end of an attempt (#2643).
  'The First of Many',
  'Data Laughing',
  // The core row and the interrupt of the hand on the result of combat or an engagement (#2651).
  'Call to Arms',
  "The Warrior's Anthem",
  "Ja'chuq",
  // The interrupt of the hand on the end of an attempt, its two rows (#2671).
  'Indomitable',
  // The interrupts of the hand on a completion and on a fail (#2644).
  'For Cardassia!',
  'A British Tar',
  // The interrupt of the hand during a combat in progress (#2655).
  'Vision of Violence',
  // The interrupt of the hand and the personnel on the begin of an engagement, the verb join (#2726).
  'Render Assistance',
  'Kurn Squadron Commander',
  // The prevents of an engagement at its begin, and the kill and shuffle on a won one (#3069).
  'Malcolm Reed Damaged Security Officer',
  'Rachel Garrett Restoring the Past',
  'Elim Garak Cold-Blooded Mastermind',
  // The unstop after a won combat or engagement (#3070), in `combatAftermath.test.ts`.
  'Maleth',
  // The core row on the result of combat or an engagement, its kill by hand (#2735).
  'Ferocity',
  // The draw for each staffed ship at the mission at the start of the turn (#2857).
  "Sherman's Planet Agricultural Assessment",
  // The scores on a completion of a user of the cover and of a ship at the mission (#2942).
  'Daneeka Reassuring Physician',
  'Kira Nerys Pious Major',
  'U.S.S. Enterprise-D Diplomatic Envoy',
  'U.S.S. Enterprise-D Federation Flagship',
  // A completion with a stop, an unstop, a shuffle, and the end of an attempt (#2943).
  'U.S.S. Enterprise-B Ill-Prepared Successor',
  'Shakaar Edon First Minister of Bajor',
  'Danara Pel Ethical Hematologist',
  'Timicin Irresolute Scientist',
  // The personnel and the ship on the result of combat or an engagement (#3061).
  'Day Kannu Field Colonel',
  'Okala Ahnlo Unsung Hero',
  'Solace Bio-Matter Collector',
  // The ship's addition of its Weapons to a combat in progress (#3067).
  'I.K.S. Lukara',
  // The return of a use's target at either end of the attempt (#2815).
  'Cluttering Irrelevancies',
  'Cluttering Irrelevancies',
];
// The interrupt of the hand at the start of an attempt (#2401).
// New Life and Alvera Tree Ritual, the rows of the core at 1.b (#2560), in definition order (FotE, PP), and the chips
// put the core's rows before the hand's.
// And Raise You (#2645), an interrupt of the hand, in set order.
const ATTEMPT_STARTED_SINCE = ['New Life', 'And Raise You', 'Alvera Tree Ritual', 'Accession'];
// The interrupts of the hand used while attempting a mission (#2401), modelled after the move.
const HAND_INTERRUPTS_SINCE = [
  'Standard Punishment',
  'Comfort Women',
  'I Need A Little Counseling',
  'A Day Long Remembered',
  // The interrupts of #2642, a captive's skills or a Strength while attempting a mission.
  'Means of Control',
  'We Are Klingon',
  'We Require Your Expertise',
];
// The interrupts of batch 1 of #2361 (#2397): two "about to" prevents (En, RTS) and a prevent of the revealed dilemma (CA).
// Knowledge and Experience (#2462), a prevent of the revealed dilemma for a personnel the player commands but does not own (NE).
const INTERRUPTS_SINCE = ['Relentless', "Bridge Officer's Test", 'Adapt', 'Knowledge and Experience'];
// The interrupts of batch 13a of #2361 (#2621): two "about to be stopped" prevents (En, PP) and two answers to a
// dilemma's return (50, CA).
const INTERRUPTS_13A_SINCE = ['Precautionary Measures', 'Vorta Discipline', 'Essential Regrets', 'Analyze'];
// The interrupt of batch 13b-1 of #2361 (#2636): an "about to be stopped" prevent with a change of its personnel (SW).
const INTERRUPTS_13B1_SINCE = ['Delegated Assignment'];
// The interrupt of batch 13b-1b of #2361 (#2685): a dilemma's random selection of a Kai, Prylar or Vedek (RtG).
const INTERRUPTS_13B1B_SINCE = ['Leap of Faith'];
// Change of Heart (#2611), the interrupt of the hand that selects again (R2).
const SELECT_AGAIN_SINCE = ['Change of Heart'];
// Batch 6b-2 of #2807 (#2917): IMD and In, a personnel present that replaces a randomly selected one with himself.
const REPLACE_PICK_SINCE = ['Weyoun "Defective" Clone', 'Jack Crusher Beloved Father'];
// Outlining the Stakes (#2672), the interrupt of the hand at step 5.b, the check of the mission requirements (NE).
const CHECKING_SINCE = ['Outlining the Stakes'];
// The interrupts of the hand while facing a dilemma (#2600): a stop of a named personnel (CC) and a [Fer] personnel
// joining the attempt (EM). Left with No Choice (#2618), a take from the discard pile (US). Warp Speed Transfer (#2674), a
// ship moved to the attempt and one of its crew joining it (CL). The downloads of #2976 from the table, in set order (EM,
// LD, TM): `shippedDecks12a1Facing.test.ts`. Jeremiah Hayes Diligent Major (#2982), a personnel at another mission
// joining the attempt (TV), and Kes Getting Back, the end of the attempt (Ph): `shippedDecks12c2JoinEnd.test.ts`.
const FACING_SINCE = [
  'Are You Brain Dead?!',
  'Left with No Choice',
  'Surprise Audit',
  'Warp Speed Transfer',
  'Surmak Ren Resistance Doctor',
  'William Telfer Misguided Hypochondriac',
  'Orb of the Emissary',
  'Jeremiah Hayes Diligent Major',
  'Kes Getting Back',
];
// The interrupts of batch 13b-2 of #2361 (#2637): an answer to a dilemma's return (US) and two to a kill (R2, CA).
const INTERRUPTS_13B_SINCE = ['Ambitious Intellect', 'Shri-tal', "We're Everywhere"];
// The interrupts of batch 12a of #2361 (#2616): four "about to be killed" prevents (En, Alg, PP, 60S).
const INTERRUPTS_12A_SINCE = ['Emergency Treatment', 'Genetronic Treatment', 'Superior Position', 'Slithering Escape'];
// The interrupts of batch 12b of #2361 (#2617): six "about to be killed" prevents with costs (HaD, IMD, NE, SE, WYLB).
const INTERRUPTS_12B_SINCE = [
  'Brutal Experiments',
  'Dear Friends',
  'Empathic Touch',
  'Immoral Choice',
  'The Order of Things',
  'Twist of Fate',
];
// The events of the core that prevent a stop by a dilemma (#2499, part A of #2474; #2504), and Medical Teams, which
// places a personnel about to be killed on it instead (#2505): ATtS, FT, SB.
const CORE_PREVENTS_SINCE = ['Accumulated Knowledge', 'Unyielding', 'Medical Teams', 'The Die Is Cast'];
// Borg Nanoprobes, an equipment's prevent of a take of command (#2458). The prevents of a dilemma's stop of #2846 and
// #2847: `dilemmaStopPrevents5a1.test.ts`, `dilemmaStopPrevents5a2.test.ts`.
const TABLE_PREVENTS_SINCE = [
  'Borg Nanoprobes',
  "T'Pol Overbearing Observer",
  'Williams Starfleet Commander',
  'Chakotay Bridge Between Two Crews',
  'Agonizer',
  "T'Rul Guarded Attache",
  'Odo Stalwart Ally',
  'Kathryn Janeway Mindful Keeper',
  'Gowron Sole Leader of the Empire',
  'Dukat Prefect of Bajor',
  'Ira Graves Noted Molecular Cyberneticist',
  'Mareth',
  'Orb of Contemplation',
  'Rayna Kapec Developing Android',
  'Tekeny Ghemor Prominent Official',
  'Worf Chief of Security',
  "Worf Governor of H'atoria",
  // A [Voy] Treachery personnel's prevent of a take of command (#2957): `equinoxDoctor.test.ts`.
  'Equinox Doctor Unethical Medical Hologram',
  // A pending brig, removal or return to the pile (#2961): `pendingBrigRemovalReturn8c2.test.ts`.
  'Roga Danar Decorated Subhadar',
  'Greer',
  'Sybok Fanatical Missionary',
];
// The prevents of a pending kill or capture from a card in play (#2850, batch 4a-1 of #2763): CC, CL, DS, ID, IMD, RtG,
// TSoP, Unity.
const ABOUT_TO_KILL_FROM_PLAY_SINCE = [
  'Beverly Crusher Battleship Doctor',
  'Eight of Eleven Laura',
  'Hypospray',
  'Jadzia Dax Conversant Veteran',
  'Julian Bashir Nostalgic Doctor',
  'Sim Sacrificial Lamb',
  'The Doctor Emergency Medical Hologram',
  'U.S.S. Sao Paulo NCC-75633',
];
// The prevents of a pending stop with a new cost or effect (#2868, part 5b-1 of #2764): alg, em, sw.
const ABOUT_TO_STOP_NEW_COSTS_SINCE = ['Earring of Li Nalas', 'Ferengi Computer', 'Future Enterprise Displaced Starship'];
// A prevent with a score count and a timed forbid on a pending stop (#2869, part 5b-2 of #2764): ftb, ph.
const ABOUT_TO_STOP_5B2_SINCE = ['George Primmin Starfleet Security', 'Telari'];
// The unstops at a pending stop or removal of the source (#2870, part 5b-3 of #2764): alg, ne.
const ABOUT_TO_UNSTOP_5B3_SINCE = ["B'Etor Romulan Conspirator", 'Lorian Displaced Descendant'];
// The responses to a kill that do not prevent it (#2882, part 4b-3 of #2803): dm, xx.
const NOT_PREVENT_4B3_SINCE = ['Sito Jaxa Undercover "Terrorist"', 'William T. Riker Skilled Commander'];
// The responses after a stop (#2784, part 5c of #2764): bg, cl, ge, ne.
const STOPPED_RESPONSES_SINCE = [
  'Beverly Crusher Chief Physician',
  "Data's Emotion Chip",
  'Larson Security Team Member',
  'Rachel Garrett Displaced Captain',
  'Tom Paris "Starfleet Observer"',
];
// Batch 4a-2 of #2763 (#2851): CA, FBtS, QP, RoF, SE, TM, WYLB.
const ABOUT_TO_KILL_FROM_PRESENT_SINCE = [
  'Jean-Luc Picard Defense Counsel',
  'Julian Bashir "Frontier" Physician',
  'Julian Bashir Man of Principle',
  'Kelby Industrious Engineer',
  'Ling Herculean Adjutant',
  'Odo Vigilant Staffer',
  'Odo Wayward Link',
  'Vash Duplicitous Damsel',
];
// Batch 4b-1 of #2763 (#2880): CA, PP, WYLB, the personnel back to the hand or into the deck.
const ABOUT_TO_KILL_MOVED_SINCE = ['Elim Garak Plain, Simple Tailor', 'Katherine Pulaski Chief Medical Officer', 'Phlox Damaged Doctor'];
// The prevents that read the subject's species or whether the dilemma requires a skill (#2864, part 1 of #2805): ctkr,
// lineage, vp.
const ABOUT_TO_DILEMMA_FACTS_SINCE = [
  'Benjamin Sisko Preserving History',
  'Dr. Crell Moset Medical Consultant Program',
  'Neelix "Fearless Warrior"',
  'Robin Lefler Pragmatic Specialist',
];
// Batch 4b-2 of #2763 (#2881): NE, BG, the personnel placed aboard a ship or on a headquarters.
const ABOUT_TO_KILL_PLACED_SINCE = ['Emergency Transport Unit', 'Phlox Alien Physiologist'];
// Batch 10a-3 of #2842 (#2970): `othersPresentPreventedStop.test.ts`, a prevented stop and two attempt abilities.
// Batch 10c-1 of #2844 (#2974): `removalPreventedStopGainedSkill10c1.test.ts`.
const REMOVAL_PREVENT_SKILL_SINCE = ['Karyn Archer Displaced Descendant', 'Gabriel Bell American Hero', 'Synergy Drone'];
const PREVENTED_STOP_CHANGE_SINCE = ['Burrows Diagnostic Tech'];
const OTHERS_PRESENT_SINCE = ['Fiona McKenzie Experienced Corporal', 'The Sirah The Storyteller'];
// Batch 17b-3 of #2776 (#2863): Unity, the discard a download of an event or an interrupt costs. Batch 8b-1 of #2767
// (#2958): IMD, from the draw deck.
const DOWNLOADED_SINCE = ['Rhomboid Dronegar Sector Evade Samaritan Snare', 'Tuvok Coldly Logical Soldier'];
// Batch 8b-1 of #2767 (#2958): `deckDiscardAndDeckTrigger.test.ts`, the discards of the top of the draw deck.
const DISCARDED_TOP_SINCE = ['Four of Twelve Standardization Drone', 'Tajor'];
// Batch 20a of #2779 (#2839): the draw and the spend of 2.a (LD, WYLB), the pile top beneath a mission at the start of
// the turn (ATtS, SM), and at a reveal (RtG): `shippedDecks20aDilemmaPile.test.ts`.
const SHIPPED_DECKS_20A_SINCE = [
  'Quantum Drone',
  'Mot The Barber',
  'Jupiter Test Experimental Engine',
  'Nimbus III Hostage Crisis',
  'Orb of Time',
];
// Batch 20b of #2779 (#2841): the pile top beneath a mission worth 40 or more points at a reveal (WYLB):
// `botDilemmaPile20b.test.ts`.
const SHIPPED_DECKS_20B_SINCE = ['Leeta Union Member'];
// Batch 21a-1 of #2813 (#3071): `shippedDecks21aTurnStart.test.ts`, rows of the start of the turn.
const SHIPPED_DECKS_21A_SINCE = ['U.S.S. Relativity Federation Timeship', 'Data Loyal Brother', 'Seven of Nine Notorious Scapegoat'];
// Batch 21b-1 of #2814 (#3073): the same file.
const SHIPPED_DECKS_21B_SINCE = ['Xhosa Sponsored Transport', 'Brathaw First Mate'];
const LAST_DILEMMA_SINCE = ['Lyndsay Ballard Back From the Dead'];
// Batch 6b-1 of #2807 (#2916): IMD, HaD, TSoP, personnel randomly selected by a dilemma.
const RANDOMLY_SELECTED_MANDATORY_SINCE = ['Jadzia Dax Soldier of Fortune', 'Leeta Devoted Wife'];
const RANDOMLY_SELECTED_SINCE = [
  ...RANDOMLY_SELECTED_MANDATORY_SINCE,
  'Beverly Crusher Principled Physician',
  'Chalan Aroya Accessible Restaurateur',
];
// Batch 10c-2 of #2844 (#2975): SW, a [Fer] personnel present randomly selected by a dilemma (`shippedDecks10c2.test.ts`);
// the start of the turn of the Ba'ku natives and Seska's use of a skill (`shippedDecks10c2Table.test.ts`).
const PICKED_PRESENT_SINCE = ['Rom Younger Brother'];
const BAKU_NATIVES_SINCE = ['Artim Inspirational Child', 'Anij Guiding Light', 'Sojef Pacifistic Luddite'];
// Batch 4c-3 of #2763 (#2866): PP, a personnel downloaded into the attempt when a personnel present is killed.
const KILLED_JOINS_SINCE = ['Laavros Kreetassan Civil Servant'];
// Batch 17b-2 of #2776 (#2862): FTB, the mission that names a dilemma and may prevent it.
const MISSIONS_17B2_SINCE = ["Marayna's Nebula Inversion Mystery"];
// Batch 6d-1 of #2809 (#2920): FTB, the personnel that names a dilemma beneath a mission and may prevent it.
const TWO_OF_TWO_SINCE = ['Two of Two Adaptation Drone'];
// Batch 12a-3 of #2758 (#2978): EM, the personnel that may remove herself from the game to prevent a dilemma she faces.
const PREVENT_12A3_SINCE = ['Donatra Honorable Commander'];
// Batch 12b-1-2 of #2758 (#3024): FT and FTB, the personnel who may kill himself, or stop himself and remove two Rule
// cards, to prevent a dilemma he faces.
const PREVENT_12B12_SINCE = ['James T. Kirk Living Legend', 'Reyga Young Scientist'];
// Batch 14c of #2773 (#2827): SW, the personnel that prevents each dilemma requiring Programming or Transporters.
const PREVENT_14C_SINCE = ['Montgomery Scott Relic'];
const [KIRK_12B12, REYGA_12B12] = PREVENT_12B12_SINCE;
// Batch 7b-1 of #2766 (#2949): the gains of an attempt's start, in set order (ATtS, RTS, SW, Unity).
const ATTEMPT_GAINS_SINCE = [
  'Hoshi Sato Damaged Linguist',
  "T'Les Syrrannite",
  'Arridor "Great Sage"',
  'Kathryn Janeway Mostly Assimilated',
];
// Batch 7b-2 of #2766 (#2950): `interruptPlayedWhileAttempting.test.ts`.
const INTERRUPT_PLAYED_SINCE = ["K'rad", 'Eleven of Eighteen Augmentation Drone'];
const ATTEMPT_EXCLUDE_SINCE = ['Fennim Incisive Physician'];
// Batch 8a-1 of #2767 (#2956): `playedAndSkillGainedResponses.test.ts`, the plays in set order (CA, SE, SW).
const PLAYED_SINCE = ['Keevan Conniving Liar', "The Viceroy Shinzon's Protector", 'Noonien Soong Often-Wrong', 'Sarin Charmer'];
// Batch 8c-1 of #2767 (#2960): `skillUsedAndEventToHand.test.ts`, the users of a skill, in set order (SW, CTKR). Sarin
// Charmer (XX) is among the plays above.
const SKILL_USED_SINCE = ['Tolian Soran Renegade Scientist', 'William T. Riker Surprised Witness'];
// Batch 9a-2 of #2795 (#2963): `costsChangePersonnel.test.ts`, the attempt abilities, and Eddington's kill at the end
// of the turn.
const COSTS_CHANGE_PERSONNEL_SINCE = ['Michael Eddington Loyal Leader', 'Goval Follower of the One', 'Dukat Anjohl Tennan'];
// Batch 9d of #2768 (#2799): `changeSetOffByEvent.test.ts`, the responses to a discard and a kill, and Vorik's ability.
const CHANGE_SET_OFF_SINCE = ['Tugat', 'Richard Castillo Assuming Command'];
const CHANGE_SET_OFF_ABILITIES_SINCE = ['Vorik Unflappable'];
const SKILL_GAINED_SINCE = ['Parek Privileged Legate'];
// Batch 7c-1 of #2766 (#2954): `attemptBeginsRequirements.test.ts`.
const ATTEMPT_REQUIREMENTS_SINCE = ['Chakotay Steadfast Commander', 'Wixiban Old Friend'];
// Batch 7c-2 of #2766 (#2955): `orbOfProphecyAndChange.test.ts`, the exchange of a personnel present with the discard pile.
const ATTEMPT_EXCHANGE_SINCE = ['Orb of Prophecy and Change'];
// The responses with a skill gain, a reveal or a place of their own (#2865, part 2 of #2805): NE, TM, CTKR.
const ABOUT_TO_GAIN_REVEAL_PLACE_SINCE = ['Lursa Romulan Conspirator', 'Alice 471', 'Doctor Chaotica Ruler of the Cosmos'];
// The "When … moves" responses of #2153, modelled after the move too.
// Where My Heart Will Take Me (#2645), an interrupt of the hand of 60S, first in set order.
const MOVED_SINCE = ['Where My Heart Will Take Me', 'Donatu Corridor Cargo Haul', 'NX-Prototype', 'The Stars Are Made of Latinum'];
// The start-of-turn missions modelled after the move (#2149).
const TURN_START_SINCE = [
  'Ceti Alpha V Forge Settlement',
  'Boreth Place of Questions',
  // The other start-of-turn missions (#2150).
  'Sendrii System Seek Savior',
  "Caretaker's Array Protect Ocampa",
  'Athos IV Maquis Base',
  'Gateway Historical Research',
  'Curnab Sector Prevent Historical Disruption',
  'Ceti Alpha V Find Lifeless World',
  'Soltok IV Transport "Medical Supplies"',
  // The first-turn cards of the hand (#2148).
  'Obrist Temporal Tactician',
  'Purification Drone',
  'Levin',
  'Ortakin',
  'Memad',
  // Oberth, Plasma Storm Depths, Briori Sector and Kreetassa (#2175).
  'U.S.S. Oberth',
  'Plasma Storm Depths Search for Missing Vessel',
  'Briori Sector Investigate Corrosion',
  'Kreetassa Perform Intricate Ritual',
];
// The `turnStarted` rows in chip order: the mandatory Sendrii System first, then by rank (Quintessence's 10), then in
// definition order.
const TURN_STARTED = (invented: string[] = [], ranked = false) => [
  // Mandatory (#2190), so ahead of every optional row whatever its rank, in definition order: Humanity's Worst Enemy and
  // Energize (#2566) among them.
  "Humanity's Worst Enemy",
  // Jupiter Test Experimental Engine (#2839), ATtS.
  'Jupiter Test Experimental Engine',
  'A Sight for Sore Eyes',
  ...BAKU_NATIVES_SINCE,
  'Energize',
  // U.S.S. Relativity Federation Timeship (#3071), MoT, mandatory.
  'U.S.S. Relativity Federation Timeship',
  // Data Loyal Brother (#3071), NE, mandatory.
  'Data Loyal Brother',
  'Sendrii System Seek Savior',
  'Deal With the Count Man',
  // Nimbus III Hostage Crisis (#2839), SM.
  'Nimbus III Hostage Crisis',
  ...(ranked ? invented : []),
  'Quintessence',
  "Caretaker's Array Protect Ocampa",
  'Athos IV Maquis Base',
  'Quantum Incursions',
  'Tampering With Time',
  'Gateway Historical Research',
  'Six of Ten Invalidation Drone',
  'Briori Sector Investigate Corrosion',
  'Obrist Temporal Tactician',
  "Sherman's Planet Agricultural Assessment",
  'Curnab Sector Prevent Historical Disruption',
  'Rule of Acquisition #141',
  'U.S.S. Oberth',
  'Purification Drone',
  'Levin',
  'Ortakin',
  // Xhosa Sponsored Transport (#3073), TITW.
  'Xhosa Sponsored Transport',
  'Ceti Alpha V Forge Settlement',
  // Seven of Nine Notorious Scapegoat (#3071), VP.
  'Seven of Nine Notorious Scapegoat',
  'Ceti Alpha V Find Lifeless World',
  'Soltok IV Transport "Medical Supplies"',
  'Plasma Storm Depths Search for Missing Vessel',
  'Kreetassa Perform Intricate Ritual',
  'Boreth Place of Questions',
  // Brathaw First Mate (#3073), HT.
  'Brathaw First Mate',
  'Memad',
  ...(ranked ? [] : invented),
];
// The rows of cards whose `module` path became a row since the move: Tristan Adams's prevent (#2141) and
// Self-Replicating Roadblock's return (#2114).
const MODULE_ROWS_SINCE = ['Tristan Adams Deranged Psychiatrist', 'Self-Replicating Roadblock'];
// The rows of mission abilities that became trigger rows since the move: Sigma Iotia II's prevent (#2140).
const MISSION_ROWS_SINCE = ['Sigma Iotia II Assess Contamination'];
// Completion effects of missions (#2822).
const COMPLETIONS_16A_SINCE = [
  'Beta Cassius Treat Plague Ship',
  'Cardassian Outskirts Kressari Rendezvous',
  'Miesiac Purchase Moon',
  'Nudios Reestablish Neural Cooperative',
  'Pullock V Off-World Raid',
  'Sha Ka Ree Quest for Infinite Knowledge',
  'The Celestial Temple Seek Prophetic Guidance',
  'Torga IV Strained Negotiations',
];
// Completion effects of missions that needed a general extension (#2823).
const COMPLETIONS_16B_SINCE = ['Monac Shipyards Honor the Fallen', 'Sector 21396 Commandeer Prototype'];
// The rows of step 2.a, "about to draw dilemmas" (#2152).
const ABOUT_TO_DRAW_SINCE = [
  'Damar Useful Adjutant',
  "I Don't Like to Lose",
  'Not Easily Avoided',
  'Surprise Snag',
  'Temporal Delineation',
];
// Shran's return of an overcome dilemma (#2166), and The Trial Never Ended's "about to be overcome" exchange (#2170),
// modelled after the move.
const OVERCOME_SINCE = ["Shran In Archer's Debt", 'The Trial Never Ended'];
// The about-to steps of the counter draw and of the take from the discard pile (#2439).
const ABOUT_TO_MOVE_SINCE = ['Cardassian Protectorate', 'Emanations'];
// The "about to be returned" place of Playing by the Rules (#2491).
const RETURN_SINCE = ['Playing by the Rules'];
// The rows of step 2.e, "when … chosen dilemmas" (#2177).
const CHOSEN_SINCE = ['Storage Compartment', 'Heightened Perception', 'Cold Calculations'];
// The rows of step 3.g, "about to face … dilemma" (#2185).
const ABOUT_TO_FACE_SINCE = [
  "T'Pol Damaged Science Officer",
  'Empok Nor Deadly Salvage',
  'Math is Just Another Language',
  "Telle Macet's Aide",
];
// The rows of step 3.b, "about to be revealed" (#2186), in definition order: Ge, BG, TM.
const ABOUT_TO_REVEAL_SINCE = [
  'James T. Kirk Original Thinker',
  'Jean-Luc Picard Bearer of Ill Tidings',
  'Benjamin Sisko Corporeal Intercessor',
];
// The rows of step 5.c, "when … fail a mission attempt" (#2195), and "about to fail" (#2196).
// The interrupts of the hand that copy another personnel while facing a dilemma (#2398).
const COPY_SINCE = [
  'The Promise',
  'Covenant',
  'The Enemy of My Enemy',
  'Fitting In',
  'Honatta',
  'Neural Transceiver', // The interrupts of #2598, the skills of another personnel or card while facing a dilemma.
  'Interspatial Fissures',
  'Shady Resources',
  'Rise to the Occasion',
  'Mission Briefing',
  'Protection of the Tal Shiar',
  'The Founder is Wise',
  'Ties of Blood and Water',
  'Long-Distance Assistance',
  'Dominion Hierarchy',
  "I'm a Doctor, Not a Bricklayer",
  'Secret Agenda',
];
// The interrupts of #2399, a named skill, a counted change or a loss while facing a dilemma.
const NAMED_GAIN_SINCE = [
  'Natural Instincts',
  'Driven',
  'Infinite Combinations',
  'Common Enemy',
  'Relative Dimensions',
  'Stricken Dumb',
  'Strength for Our Struggle',
  // Cluttering Irrelevancies and Lingering Grief (#2562), a named skill and a loss while facing a dilemma.
  'Cluttering Irrelevancies',
  'Lingering Grief',
  // Vulcan Mindmeld and Helping Hand (#2563), core events while facing a dilemma.
  'Vulcan Mindmeld',
  'Helping Hand',
  // Confessions in the Pale Moonlight and Interlink Module (#2564), core events while attempting a mission.
  'Confessions in the Pale Moonlight',
  'Interlink Module',
  // Power Shift (#2565), a core event while attempting a mission.
  'Power Shift',
];
// The interrupts that replace a skill in a dilemma's requirements (#2400).
const REQUIREMENT_SINCE = ['Ascertain', 'Rule of Acquisition #33'];
// The interrupts of #2609: attribute requirements met with another attribute.
const ATTRIBUTE_REQUIREMENT_SINCE = ['Deleted Subroutines', 'Team of Ambassadors', 'Team of Infiltrators'];
// The interrupts of #2599: attribute bonuses and replaced requirements while facing a dilemma.
const FACING_BONUS_SINCE = [
  'Advanced Tactical Training',
  'He Speaks in Shale',
  'Relentless Attacks',
  'Dark Secrets',
  'Perilous Proposal',
  'The Big Picture',
];
// The cards that change who makes a dilemma's selections (#2528, #2524, #2611, #2690, #2913).
const SELECTION_SINCE = ['Overrun', 'Rousing Reminiscence', 'Shrouded in Light', 'Lying in Wait', 'James T. Kirk Experienced Commander'];
// The interrupt of #2610 that loses a named skill or keyword.
const NAMED_LOSE_SINCE = ['Reconfigure'];

const FACING_GAIN_SOURCES_SINCE = [
  "D'Vela",
  'Columbia The Second Warp Five Ship',
  'William T. Riker Exchange Officer',
  'Naomi Wildman Obliging Assistant',
  'Vulcan Tricorder',
  "Deanna Troi Par'Mach'kai",
  'Hugh Rogue Borg',
  'Kasidy Yates Resolute Bride',
  // (#2915)
  "Keiko O'Brien Pah-Wraith Hostage",
];

const FAILED_SINCE = [
  'Raakin Dominant Augment',
  'Five of Twelve Secondary Adjunct of Trimatrix 942',
  'Archer IV Survey New World',
  // The optional rows of #2197, and Cavit's kill or stop beside his attempt ability.
  'Fel Hands-on',
  'Savar Alien Pawn',
  'U.S.S. Phoenix Wayward Starship',
  'Cavit Apprehensive First Officer',
];
// The rows of the end of the turn (#2188).
// The mandatory clauses and the flips of the end of the turn (#2189).
const TURN_END_FLIP_SINCE = ['Meridian Explore Extradimensional World', 'Neutral Sector Support Gorkon Initiative', 'Tosk Noble Prey'];
// The end-of-turn events of the core (#2190), and A Sight for Sore Eyes's start of the turn, in set order.
const TURN_END_EVENTS_SINCE = [
  'Rule of Acquisition #102',
  'Sensing a Trap',
  'A Sight for Sore Eyes',
  'Sickbay',
  'Learning Curve',
  'Oo-mox',
  'Duranja',
];
const TURN_END_SINCE = ['Tellarite Cargo Lane Automated Repair Station', ...TURN_END_FLIP_SINCE, ...TURN_END_EVENTS_SINCE];
// The rows that read the cover of a completion (#2262).
// The cards that count or read the users of the cover (#2283).
function COVER_COUNT_SINCE(): string[] {
  return [
    'Solbor Faithful Attendant',
    'Akritirian Detention Facility Prison Break',
    'Parada II Expose Security Threat',
    "Tenak'talar Vanguard of the Occupation",
    'Building a Bridge',
    'Straight and Steady',
    "Nuu'Bari Space Liberate Photonic Servants",
  ];
}
const COVER_SINCE = [
  "Ixtana'Rax Honored Elder",
  'Risa Shore Leave',
  'Weyoun Loyal Subject of the Dominion',
  'Hostile Takeover',
  // #2282
  "Erika Benteen Leyton's Adjunct",
  'Krem Unidentified Pirate',
  'Jonathan Archer Covetous Commander',
  'Azetbur Visionary Chancellor',
  "Telek R'Mor Anachronistic Visitor",
  'Observation Drone',
  "Elder T'Pol Displaced Survivor",
  // "When this personnel uses a skill to complete a mission", the first half (#2264).
  'Kira Nerys Impassioned Major',
  'Kassem Stern Operative',
  "Duran'Adar Attentive Sixth",
  'Bejal Otner Wormhole Theorist',
  'Paul Mayweather Burdened with Command',
  'Neelix Culinary Usurper',
  'Arctus Baran Treasure Seeker',
  "T'Pol Non-believer",
  // The cover cards of the decide list whose own part is modelled (#2284).
  'Rayva Bureaucratic Ally',
  'Kes Experienced Ocampa',
  'Paxton Reese Stellar Cartographer',
  ...COVER_COUNT_SINCE(),
];
// The abilities of #2962, three Androids revealed, and Lal Beloved's delayed kill: `androidReveals.test.ts`.
const ANDROID_REVEALS_SINCE = ['B-4 Dangerous Simpleton', 'Lal Beloved', 'Soong-type Android'];
// Batch 10a-2 of #2842 (#2969): `facingDilemmaChangesGroup.test.ts`, the attempt abilities.
const CHANGES_GROUP_SINCE = ['Kravin', 'Orta Resistance Leader', 'Revised Neelix Hedgehog Ops Officer'];
// The bot's dilemmas placed on the player's table, after the damage rule, in the order of their pile models (#2191).
const PLACED_DILEMMAS_SINCE = ['Nanite Attack', 'Programmed Compulsion', 'Instigate Dissension'];
// A win of an engagement places the top dilemma beneath a mission (#3062): `engagementWinBeneath.test.ts`.
const ENGAGEMENT_WIN_BENEATH_SINCE = ['Delta Pavonis Secure Expansion', 'Nine of Seventeen Multiplexor Drone', 'Kerla Military Advisor'];
// A bot dilemma on the mission overcome as the mission is completed (#3267): `crossroadsOnMission.test.ts`.
const OVERCOME_ON_COMPLETION_SINCE = ['Crossroads'];
// A prevent of his own kill with a cost of all his skills save Honor (#3273): `forraGegen.test.ts`.
const LOSE_ALL_SKILLS_COST_SINCE = ['Forra Gegen Unorthodox Theorist'];
// A removal from the game of the personnel a completion's use named (#3276): `singularPurpose.test.ts`.
const REMOVE_NAMED_SINCE = ['Singular Purpose'];

describe('the registries hold the same rows after their move into the card definitions (#1999)', () => {
  it('the trigger rows', () => {
    expectSameRegistry(
      OLD_TRIGGER_ROWS,
      TRIGGER_ROWS.filter(
        (r) =>
          ![
            ...ADDED_SINCE,
            ...MOVED_SINCE,
            ...TURN_START_SINCE,
            ...MODULE_ROWS_SINCE,
            ...MISSION_ROWS_SINCE,
            ...COMPLETIONS_16A_SINCE,
            ...COMPLETIONS_16B_SINCE,
            ...ABOUT_TO_DRAW_SINCE,
            ...OVERCOME_SINCE,
            ...ABOUT_TO_MOVE_SINCE,
            ...RETURN_SINCE,
            ...CHOSEN_SINCE,
            ...ENGAGEMENT_WIN_BENEATH_SINCE,
            ...OVERCOME_ON_COMPLETION_SINCE,
            ...LOSE_ALL_SKILLS_COST_SINCE,
            ...REMOVE_NAMED_SINCE,
            ...ABOUT_TO_FACE_SINCE,
            ...ABOUT_TO_REVEAL_SINCE,
            ...FAILED_SINCE,
            ...TURN_END_SINCE,
            ...COVER_SINCE,
            ...INTERRUPTS_SINCE,
            ...INTERRUPTS_13A_SINCE,
            ...INTERRUPTS_13B1_SINCE,
            ...INTERRUPTS_13B1B_SINCE,
            ...SELECT_AGAIN_SINCE,
            ...REPLACE_PICK_SINCE,
            ...CHECKING_SINCE,
            ...FACING_SINCE,
            ...INTERRUPTS_13B_SINCE,
            ...INTERRUPTS_12A_SINCE,
            ...INTERRUPTS_12B_SINCE,
            ...CORE_PREVENTS_SINCE,
            ...TABLE_PREVENTS_SINCE,
            ...ABOUT_TO_KILL_FROM_PLAY_SINCE,
            ...ABOUT_TO_STOP_NEW_COSTS_SINCE,
            ...ABOUT_TO_STOP_5B2_SINCE,
            ...ABOUT_TO_UNSTOP_5B3_SINCE,
            ...NOT_PREVENT_4B3_SINCE,
            ...STOPPED_RESPONSES_SINCE,
            ...ABOUT_TO_KILL_FROM_PRESENT_SINCE,
            ...ABOUT_TO_KILL_MOVED_SINCE,
            ...ABOUT_TO_DILEMMA_FACTS_SINCE,
            ...ABOUT_TO_KILL_PLACED_SINCE,
            ...PREVENTED_STOP_CHANGE_SINCE,
            ...REMOVAL_PREVENT_SKILL_SINCE,
            ...ABOUT_TO_GAIN_REVEAL_PLACE_SINCE,
            ...ATTEMPT_STARTED_SINCE,
            ...KILLED_JOINS_SINCE,
            ...MISSIONS_17B2_SINCE,
            ...TWO_OF_TWO_SINCE,
            ...ATTEMPT_GAINS_SINCE,
            ...INTERRUPT_PLAYED_SINCE,
            ...ATTEMPT_EXCLUDE_SINCE,
            ...PLAYED_SINCE,
            ...SKILL_GAINED_SINCE,
            ...ATTEMPT_REQUIREMENTS_SINCE,
            ...ATTEMPT_EXCHANGE_SINCE,
            ...DOWNLOADED_SINCE,
            ...SKILL_USED_SINCE,
            ...DISCARDED_TOP_SINCE,
            ...RANDOMLY_SELECTED_SINCE,
            ...PICKED_PRESENT_SINCE,
            ...BAKU_NATIVES_SINCE,
            'Seska Cardassian Agent',
            ...COSTS_CHANGE_PERSONNEL_SINCE,
            ...ANDROID_REVEALS_SINCE,
            ...CHANGE_SET_OFF_SINCE,
            ...PREVENT_12A3_SINCE,
            ...PREVENT_12B12_SINCE,
            ...PREVENT_14C_SINCE,
            ...SHIPPED_DECKS_20A_SINCE,
            ...SHIPPED_DECKS_20B_SINCE,
            ...SHIPPED_DECKS_21A_SINCE,
            ...SHIPPED_DECKS_21B_SINCE,
          ].includes(r.title),
      ),
      {
        args: ARGS,
        orderFree:
          'every reader asks the rows of one kind of event (`triggerRowsFor`, `triggerRowsAtStep`), whose order "the order of the trigger chips" pins, or the rows of one title (`triggerRowsOf`), in definition order (#2097)',
      },
    );
  });

  it('the attempt abilities', () => {
    // Cavit's ability (#2197), Bashir's examine (#2194), the interrupts of #2398, #2399, #2400, #2401, #2599 and #2609 and
    // Overrun (#2528) came after the move.
    expectSameRegistry(
      OLD_ATTEMPT_ABILITIES,
      ATTEMPT_ABILITIES.filter(
        (a) =>
          ![
            ...FAILED_SINCE,
            ...COPY_SINCE,
            ...NAMED_GAIN_SINCE,
            ...REQUIREMENT_SINCE,
            'Untapped Influence',
            // The interrupt of #2618: `equinoxInterrupts.test.ts`.
            'Triquadric Algorithms',
            ...ATTRIBUTE_REQUIREMENT_SINCE,
            ...FACING_BONUS_SINCE,
            ...SELECTION_SINCE,
            ...NAMED_LOSE_SINCE,
            ...HAND_INTERRUPTS_SINCE,
            'Julian Bashir Displaced Doctor',
            // The interrupts of #2641: `attemptingGainInterrupts.test.ts`.
            'Explicit Orders',
            'The Rite of Emergence',
            // The interrupt of #2665: `discreetInquiry.test.ts`.
            'Discreet Inquiry',
            // The abilities of #2788: `facingGainSources.test.ts`.
            ...FACING_GAIN_SOURCES_SINCE,
            // The abilities of #2914: `facingDilemmaDiscardGains.test.ts`.
            'Elim Garak Crafty Underling',
            'Martok Welcome Presence',
            'John Harriman Captain of the Enterprise',
            // The abilities of #2918: `eligibleTargetExclusions.test.ts`.
            "Arak'Taral Suspicious Second",
            "Remata'Klan Unit Leader",
            'Travis Mayweather Opportunistic Sergeant',
            "L'Kor Ranking Elder",
            // The abilities of #2919: `pointsPerCompletedMission.test.ts`.
            'Dereth Determined Honatta',
            'Sinaren',
            ...OTHERS_PRESENT_SINCE,
            ...LAST_DILEMMA_SINCE,
            // The abilities of #2921: `exchangesSpeciesChange.test.ts`.
            'Akorem Laan Misguided Mystic',
            'Rom Professional Soldier',
            // The ability of #2945: `becomeSpecies.test.ts`.
            'Juliana Tainer Unknowing Automaton',
            ...COSTS_CHANGE_PERSONNEL_SINCE,
            ...ANDROID_REVEALS_SINCE,
            ...CHANGE_SET_OFF_ABILITIES_SINCE,
            ...CHANGES_GROUP_SINCE,
            // The ability of #2975: `shippedDecks10c2Table.test.ts`.
            "Umat'Adan Eager Fifth",
            // The abilities of #2976: `shippedDecks12a1Facing.test.ts`.
            'Khod Conniving Captain',
            'Kras Merciless Officer',
            // The abilities of #2983: `gainFacedDilemmaSkill.test.ts`.
            'Noah Lessing Driven Officer',
            'Silik Chameleon',
            'Jadzia Dax Exhilarated Explorer',
            // The abilities of #2981: `shippedDecks12c1Exclude.test.ts`.
            'Jonathan Archer Damaged Captain',
            'Mortimer Harren Reclusive Genius',
            // The abilities of #2984: `replaceAddAttribute.test.ts`.
            'Resistance Rifle',
            'Razka Karn Scavenger',
            "Chang Gorkon's Chief of Staff",
            // The ability of #2978: `vidiianHarvester.test.ts`.
            'Vidiian Harvester',
            // The abilities of #2977: `facingLostSkillRequirements.test.ts`.
            'Charles Tucker III Chief Engineer',
            'Cal Hudson Nostalgic Rebel',
            'Azeni Meressa Resistance Spy',
            // The abilities of #2985: `missionSkillsAndSkillPair.test.ts`.
            'Melora Pazlar Independent Personality',
            'Richard Galen Legendary Archaeologist',
            // The abilities of #3019: `decayAndAssaultEventCosts.test.ts`.
            'U.S.S. Pasteur Medical Ship',
            "T'Greth Pilgrim Contender",
            // The ability of #3021: `maxwellExclusion.test.ts`.
            'Benjamin Maxwell Misguided Maverick',
            // The abilities of #3018: `forbidStopAndUnstop.test.ts`.
            'Tasha Yar Tactical Officer',
            'Rudolph Ransom Devious Captain',
            // Batch 14b of #2773 (#2826): WYLB.
            'Sirna Kolrami Famed Strategist',
            // The abilities of #2980: `sameCostExchanges.test.ts`.
            'Worf First Officer',
            'Alyssa Ogawa Chief Medical Officer',
            // The abilities of #3023: `facedDilemmaCostKillPresent.test.ts`.
            'Naomi Wildman Astrometrics Officer',
            'John Frederick Paxton Man of His Word',
            // The abilities of #3017: `removeAndDestroyedEventCosts.test.ts`.
            'Julian Bashir "Unnatural Freak"',
            'Santos Squad Leader',
            // The abilities of #3016: `costCardSkillGains.test.ts`.
            'Gannet Brooks Undercover Operative',
            'Elim Garak Agent of the Obsidian Order',
            'Aamin Marritza Honorable Patriot',
          ].includes(a.title),
      ),
      {
        orderFree:
          'every reader looks an ability up by title (`attemptAbilitiesOfTitle`), in `index` order, and the model backlog reads `ATTEMPT_ABILITY_TITLES` as a set',
      },
    );
    expect(attemptAbilitiesOfTitle(WORF).map((a) => a.label)).toEqual(['Attributes +2']);
  });

  it('every row comes from the definitions', () => {
    expect(TRIGGER_ROWS).toHaveLength(indexOf('trigger').length);
    expect(ATTEMPT_ABILITIES).toEqual(indexOf('attemptAbility'));
  });

  it('the functions of the rows give both answers on the invented table, and the harness sees a changed one', () => {
    const outputs = (r: TriggerRow) =>
      EVENTS.filter((e) => e.kind === r.event.kind).flatMap((e) => CONTEXTS.map((c) => r.event.where?.(e as never, c)));
    for (const title of [
      'Distant Exploration',
      'Hurried Departure',
      'Enrique Muniz Dependable Troubleshooter',
      'VIP Welcome',
      SELECT_AGAIN_TITLE,
      REPLACE_PICK_TITLE,
    ]) {
      const row = TRIGGER_ROWS.find((r) => r.title === title)!;
      expect([title, new Set(outputs(row))]).toEqual([title, new Set([true, false])]);
    }
    const changed = TRIGGER_ROWS.map((r) => (r.title === 'VIP Welcome' ? { ...r, event: { ...r.event, where: () => true } } : r));
    expect(() => expectSameRegistry(OLD_TRIGGER_ROWS, changed, { args: ARGS })).toThrow();
  });

  it('leaves no row list in `triggers/titles/` and none in `attemptAbilities/index.ts`', () => {
    const dir = join(process.cwd(), 'src/lib/triggers/titles');
    for (const f of readdirSync(dir))
      expect([f, /\btrigger\(|TriggerRow\[\]/.test(readFileSync(join(dir, f), 'utf-8'))]).toEqual([f, false]);
    expect(readFileSync(join(process.cwd(), 'src/lib/attemptAbilities/index.ts'), 'utf-8')).not.toMatch(/title: '/);
  });
});

// The order of the offer chips (#1999): `pendingTriggersOf` offers the rows of one event in registry order, and the
// definitions come in the order of the sets, so the registry sorts them (`inChipOrder`, #2097): by the step of
// the event's kind, by the stage of the response window, then by the `rank` of the ability.
describe('the order of the trigger chips (#1999)', () => {
  it.each<[GameEventKind, string[]]>([
    [
      'missionCompleted',
      // The mandatory rows before the optional ones (#2097); the window offers them so, so no chip moved.
      [
        'Distant Exploration',
        // A bot dilemma on the mission, overcome as it is completed (#3267), mandatory: 60S.
        'Crossroads',
        // The named personnel involved (#3276), mandatory: 60S.
        'Singular Purpose',
        // A user of the cover (#2264), mandatory: ALPU.
        'Paul Mayweather Burdened with Command',
        // A user of the cover (#2284), mandatory: BoT.
        'Rayva Bureaucratic Ally',
        // His stop when the attempt he used his ability in completes the mission (#2197).
        'Cavit Apprehensive First Officer',
        'Seska Cardassian Agent',
        // The scores of a ship at the completed mission (#2942), mandatory: DM, EM.
        'U.S.S. Enterprise-D Federation Flagship',
        'U.S.S. Enterprise-D Diplomatic Envoy',
        'U.S.S. Enterprise-D Diplomatic Envoy',
        // His mandatory score when he is in the cover (#2282): IMD.
        'Beta Cassius Treat Plague Ship',
        'Jonathan Archer Covetous Commander',
        // His mandatory removal when the attempt he is involved in ends (#2943): In.
        'Timicin Irresolute Scientist',
        'Mission Accomplished',
        // The rows that count or read the cover (#2283), mandatory, take their places by set: NE, Ctkr, RtG, Leg.
        'Solbor Faithful Attendant',
        // The rows that read the cover of the completion (#2262), mandatory, in set order: R2, WYLB.
        "Ixtana'Rax Honored Elder",
        'U.S.S. Enterprise-E Federation Envoy',
        // The random stop of a user of the cover (#2960), mandatory: SW.
        'Tolian Soran Renegade Scientist',
        // The users of the cover who score (#2264), mandatory: SW, TV.
        'Kassem Stern Operative',
        "Duran'Adar Attentive Sixth",
        // And those of #2942: SW.
        'Daneeka Reassuring Physician',
        'Kira Nerys Pious Major',
        // The return at the end of the attempt (#2815): SW.
        'Cluttering Irrelevancies',
        'Bejal Otner Wormhole Theorist',
        'Torga IV Strained Negotiations',
        'Risa Shore Leave',
        'U.S.S. Enterprise-D Explorer',
        // The shuffle of a user of the cover into the deck (#2960), mandatory: CTKR.
        'William T. Riker Surprised Witness',
        'Akritirian Detention Facility Prison Break',
        'Parada II Expose Security Threat',
        'Sha Ka Ree Quest for Infinite Knowledge',
        // Its name of a dilemma (#2862), mandatory: FTB.
        "Marayna's Nebula Inversion Mystery",
        // The bot's dilemma placed on the mission (#2263), mandatory: QP.
        'Hostile Takeover',
        "Tenak'talar Vanguard of the Occupation",
        'Hurried Departure',
        // An optional core row that reads no cover (#2507): ATtS.
        'Respect in Diversity',
        // The optional rows that read the cover (#2269, #2283), in set order: CA, WYLB, Unity.
        'Weyoun Loyal Subject of the Dominion',
        // The optional rows that read the cover (#2264, #2282, #2283), in set order with Debate Over Dinner.
        'Building a Bridge',
        "T'Pol Non-believer",
        'Pullock V Off-World Raid',
        'Kira Nerys Impassioned Major',
        "Erika Benteen Leyton's Adjunct",
        // An interrupt of the hand (#2644): LD.
        'For Cardassia!',
        "Telek R'Mor Anachronistic Visitor",
        // An interrupt of the hand (#2671): NE.
        'Indomitable',
        // The optional rows of #2943, in set order: Ph, RtS.
        'Danara Pel Ethical Hematologist',
        'Shakaar Edon First Minister of Bajor',
        'Nudios Reestablish Neural Cooperative',
        'Monac Shipyards Honor the Fallen',
        'Cardassian Outskirts Kressari Rendezvous',
        'Neelix Culinary Usurper',
        // An interrupt of the hand, in set order (#2643): SL.
        'Data Laughing',
        'Observation Drone',
        // An optional row with a stop as its cost (#2943): TITW.
        'U.S.S. Enterprise-B Ill-Prepared Successor',
        'The Celestial Temple Seek Prophetic Guidance',
        'Debate Over Dinner',
        // An optional row of a user of the cover (#2284): TUC.
        'Kes Experienced Ocampa',
        'Azetbur Visionary Chancellor',
        'Straight and Steady',
        'Miesiac Purchase Moon',
        'Sector 21396 Commandeer Prototype',
        'Arctus Baran Treasure Seeker',
        'Krem Unidentified Pirate',
        "Elder T'Pol Displaced Survivor",
        // An optional row of a user of the cover (#2284): RtG.
        'Paxton Reese Stellar Cartographer',
        "Nuu'Bari Space Liberate Photonic Servants",
      ],
    ],
    // Neutral Sector's front (#2856) comes first: it is mandatory, and the mandatory rows rank first (`inChipOrder`).
    [
      'played',
      [
        'Neutral Sector Support Gorkon Initiative',
        "K'rad",
        // Keevan's draw ranks by its response stage (#2956, `inChipOrder`), before the downloads and examines.
        'Keevan Conniving Liar',
        'Eleven of Eighteen Augmentation Drone',
        'Enrique Muniz Dependable Troubleshooter',
        'VIP Welcome',
        'Ohhhh! Nothing Happened!',
        'Noble Intentions',
        "The Viceroy Shinzon's Protector",
        'Noonien Soong Often-Wrong',
        // The play of a Replicate event (#2960): XX.
        'Sarin Charmer',
      ],
    ],
    ['turnStarted', TURN_STARTED()],
    [
      'killed',
      [
        'Li Nalas Legend of Bajor',
        "We're Everywhere",
        'William T. Riker Skilled Commander',
        'Richard Castillo Assuming Command',
        'Laavros Kreetassan Civil Servant',
        'Shri-tal',
        'Sonak Recommended Science Officer',
      ],
    ],
    // The mandatory rows first (`RESPONSE_STAGES`): the prevent before the return, which is no chip (`onRevealedCard`).
    // Adapt (#2397) and Knowledge and Experience (#2462), optional prevents, after the mandatory ones, then the return,
    // which is no chip.
    [
      'dilemmaRevealed',
      [
        ...MISSION_ROWS_SINCE,
        'Tristan Adams Deranged Psychiatrist',
        // The mandatory prevent of SW (#2827).
        ...PREVENT_14C_SINCE,
        'Adapt',
        // Donatra Honorable Commander (#2978), an optional prevent of EM, in set order.
        ...PREVENT_12A3_SINCE,
        // James T. Kirk Living Legend (#3024), an optional prevent of FT, in set order.
        KIRK_12B12,
        'Knowledge and Experience',
        // The prevent of the dilemma it named (#2862): FTB.
        "Marayna's Nebula Inversion Mystery",
        // The prevent of the dilemma he named (#2920): FTB.
        ...TWO_OF_TWO_SINCE,
        // Reyga Young Scientist (#3024), an optional prevent of FTB.
        REYGA_12B12,
        // The mandatory rows of #2916 (IMD, TSoP), then its optional ones in set order (HaD, TSoP).
        ...RANDOMLY_SELECTED_MANDATORY_SINCE,
        'Self-Replicating Roadblock',
        SELECT_AGAIN_TITLE,
        REPLACE_PICK_TITLE,
        // In set order: HaD (#2916), then IMD and In (#2917).
        'Beverly Crusher Principled Physician',
        ...REPLACE_PICK_SINCE,
        ...SELECT_AGAIN_SINCE,
        // SW (#2975), before TSoP.
        ...PICKED_PRESENT_SINCE,
        'Chalan Aroya Accessible Restaurateur',
        // Leeta Union Member (#2841), an optional row of the table, WYLB.
        'Leeta Union Member',
        // Orb of Time (#2839), an optional row of the table, RtG.
        'Orb of Time',
        // Leap of Faith (#2685), an optional chip of the hand, in set order (R2, then RtG).
        ...INTERRUPTS_13B1B_SINCE,
      ],
    ],
    // The interrupts of the hand on a solo game's 2.c (#2657), in set order (BoT, En, SL) with the bot's row.
    [
      'dilemmasDrawn',
      ['Frantic Probe', 'Unexpected Difficulties', 'Machinations', 'Second Breakfast', 'William T. Riker Stirring Confidant'],
    ],
    // The rule of the table last (#2188): the removal of damage at a headquarters.
    [
      'turnEnding',
      [
        STORIL,
        WORF,
        // The end-of-turn events (#2190) take their places by set, among the rows before them.
        'Rule of Acquisition #102',
        'Sensing a Trap',
        IKATIKA,
        'A Sight for Sore Eyes',
        'Lal Beloved',
        'Sickbay',
        'Learning Curve',
        'Neutral Sector Support Gorkon Initiative',
        'Meridian Explore Extradimensional World',
        'Meridian Explore Extradimensional World',
        'Tosk Noble Prey',
        // #2963: Eddington's kill, by set (SW).
        'Michael Eddington Loyal Leader',
        'Oo-mox',
        'Tellarite Cargo Lane Automated Repair Station',
        'Duranja',
        'Damage',
        ...PLACED_DILEMMAS_SINCE,
      ],
    ],
    // Relam's `rank` first, then in the order of the definitions (#2397, #2499, #2504, #2505, #2458, #2621, #2616, #2636,
    // #2846, #2850). Roga Danar's mandatory prevent (#2961) comes before it.
    [
      'aboutTo',
      [
        'Roga Danar Decorated Subhadar',
        'Relam',
        'Mareth',
        'Slithering Escape',
        // Forra Gegen Unorthodox Theorist (#3273), in set order.
        ...LOSE_ALL_SKILLS_COST_SINCE,
        'Accumulated Knowledge',
        "T'Pol Overbearing Observer",
        'Williams Starfleet Commander',
        'Phlox Alien Physiologist',
        'Burrows Diagnostic Tech',
        'Odo Wayward Link',
        'Elim Garak Plain, Simple Tailor',
        'The Doctor Emergency Medical Hologram',
        'Chakotay Bridge Between Two Crews',
        'Earring of Li Nalas',
        'Relentless',
        'Precautionary Measures',
        'Emergency Treatment',
        'Odo Vigilant Staffer',
        'Unyielding',
        'Medical Teams',
        'Dukat Prefect of Bajor',
        'Immoral Choice',
        'Hypospray',
        'Revised Chakotay Imposturous First Officer',
        'Beverly Crusher Battleship Doctor',
        'Brutal Experiments',
        'Borg Nanoprobes',
        'Robin Lefler Pragmatic Specialist',
        'Agonizer',
        'The Order of Things',
        'Emergency Transport Unit',
        'Telari',
        'Vorta Discipline',
        'Superior Position',
        'Phlox Damaged Doctor',
        'Julian Bashir Man of Principle',
        "Bridge Officer's Test",
        'The Die Is Cast',
        "T'Rul Guarded Attache",
        'Escape',
        'Empathic Touch',
        'Twist of Fate',
        'Julian Bashir "Frontier" Physician',
        'Tekeny Ghemor Prominent Official',
        'Delegated Assignment',
        'Ira Graves Noted Molecular Cyberneticist',
        'Ferengi Computer',
        'Odo Stalwart Ally',
        'Jean-Luc Picard Defense Counsel',
        'Ling Herculean Adjutant',
        'Rayna Kapec Developing Android',
        'U.S.S. Sao Paulo NCC-75633',
        'Kathryn Janeway Mindful Keeper',
        'Worf Chief of Security',
        'Benjamin Sisko Preserving History',
        'Gabriel Bell American Hero',
        "Worf Governor of H'atoria",
        'Dear Friends',
        'Kelby Industrious Engineer',
        'Katherine Pulaski Chief Medical Officer',
        'Gowron Sole Leader of the Empire',
        'The Central Command',
        'Genetronic Treatment',
        'Future Enterprise Displaced Starship',
        'Equinox Doctor Unethical Medical Hologram',
        'Doctor Chaotica Ruler of the Cosmos',
        'Dr. Crell Moset Medical Consultant Program',
        'Neelix "Fearless Warrior"',
        'Orb of Contemplation',
        'Julian Bashir Nostalgic Doctor',
        'Eight of Eleven Laura',
        'Sim Sacrificial Lamb',
        'Jadzia Dax Conversant Veteran',
        'Vash Duplicitous Damsel',
        'Alice 471',
        'George Primmin Starfleet Security',
        "B'Etor Romulan Conspirator",
        'Lursa Romulan Conspirator',
        'Lorian Displaced Descendant',
        'Greer',
        'Sito Jaxa Undercover "Terrorist"',
      ],
    ],
    // The chips of the attempt's start, in set order (#2949).
    [
      'attemptStarted',
      [
        // Mandatory, so ahead of the optional rows (`RESPONSE_STAGES`).
        'Wixiban Old Friend',
        'New Life',
        'Chakotay Steadfast Commander',
        'Hoshi Sato Damaged Linguist',
        'And Raise You',
        ...ATTEMPT_EXCLUDE_SINCE,
        'Alvera Tree Ritual',
        "T'Les Syrrannite",
        'Arridor "Great Sage"',
        'Accession',
        ...ATTEMPT_EXCHANGE_SINCE,
        'Kathryn Janeway Mostly Assimilated',
        ...TWO_OF_TWO_SINCE,
      ],
    ],
    ['downloaded', DOWNLOADED_SINCE],
    ['discarded', ['Tugat', ...DISCARDED_TOP_SINCE]],
    ['aboutToFaceDilemma', ABOUT_TO_FACE_SINCE],
    ['aboutToRevealDilemma', ABOUT_TO_REVEAL_SINCE],
    // In definition order: 60S, En, RTS, Sym.
    ['shipMoved', MOVED_SINCE],
  ])('%s', (kind, titles) => {
    expect(triggerRowsFor(kind).map((r) => r.title)).toEqual(titles);
  });

  // An invented card with a `turn: 'start'` row: its chip takes its place with no edit outside its definition.
  const invented = (rank?: number): CardDefinition =>
    defineCard('Invented Drone', [
      {
        ...triggered(
          { turn: 'start' },
          triggerRow('At the start of your turn, you may draw a card.', 'core', { kind: 'turnStarted' }, [draw(1)], { may: true }),
        ),
        ...(rank === undefined ? {} : { rank }),
      },
    ]);
  const turnStarted = (definitions: readonly CardDefinition[]) => inChipOrder(definitions).filter((r) => r.event.kind === 'turnStarted');

  it('puts a new card with no rank after the ranked ones of its kind, and moves no other row', () => {
    const rows = inChipOrder([...CARD_DEFINITIONS, invented()]);
    expect(turnStarted([...CARD_DEFINITIONS, invented()]).map((r) => r.title)).toEqual(TURN_STARTED(['Invented Drone']));
    expect(rows.filter((r) => r.title !== 'Invented Drone')).toEqual(TRIGGER_ROWS);
  });

  it('puts a new card ahead of the others of its kind by the rank in its definition', () => {
    // A mandatory row stays ahead of an optional one whatever its rank (`RESPONSE_STAGES`).
    expect(turnStarted([...CARD_DEFINITIONS, invented(1)]).map((r) => r.title)).toEqual(TURN_STARTED(['Invented Drone'], true));
  });

  it('puts a prevent before a mandatory row, and a mandatory row before an optional one, of one kind, whatever their ranks', () => {
    const row = (title: string, may: boolean, response: 'prevent' | 'other', rank: number) =>
      defineCard(title, [
        { ...triggered({ when: 'play.played' }, triggerRow('Invented.', 'core', { kind: 'played' }, [], { may }), response), rank },
      ]);
    const definitions = [
      row('Invented Optional', true, 'other', 1),
      row('Invented Mandatory', false, 'other', 2),
      row('Invented Prevent', true, 'prevent', 3),
    ];
    expect(inChipOrder(definitions).map((r) => r.title)).toEqual(['Invented Prevent', 'Invented Mandatory', 'Invented Optional']);
  });

  it('keeps the rows of each card in definition order: a log entry saves a row as its index among them', () => {
    for (const d of CARD_DEFINITIONS) {
      const rows = indexOf('trigger', [d]);
      expect(triggerRowsOf(d.title)).toHaveLength(rows.length);
      rows.forEach((r, i) => expect(triggerRowsOf(d.title)[i]).toBe(r));
    }
  });

  it('the trigger and cost registries hold no card title', () => {
    const sources = ['triggers/index.ts', 'costModels/registry.ts'].map((f) => readFileSync(join(__dirname, '../../lib', f), 'utf8'));
    const quoted = CARD_DEFINITIONS.flatMap((d) => [`'${d.title}'`, `"${d.title}"`, `'${d.title.replace(/'/g, "\\'")}'`]);
    expect(quoted.filter((q) => sources.some((s) => s.includes(q)))).toEqual([]);
  });
});
