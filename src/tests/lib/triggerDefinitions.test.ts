import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { tableViewOf } from '../../app/decks/practice/tableView';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilitiesOfTitle, type AttemptAbility } from '../../lib/attemptAbilities';
import { indexOf } from '../../lib/cards';
import { PERSONNEL_PLUS } from '../../lib/cards/actionAbilities';
import { discardFromHand, discardTopByDownloadedCost, download, draw, score, shuffle } from '../../lib/effectSteps';
import { personnel, requiresSkill, shipWithCommanderAt, type ViewCard } from '../../lib/tableView';
import {
  inChipOrder,
  REPLACE_PICK_TITLE,
  SELECT_AGAIN_TITLE,
  trigger,
  TRIGGER_ROWS,
  triggerRowsFor,
  UNEXPECTED_DIFFICULTIES,
  type GameEvent,
  type GameEventKind,
  type TriggerContext,
  type TriggerRow,
} from '../../lib/triggers';
import { isNebula } from '../../lib/triggers/titles/completion';
import { playedPersonnel } from '../../lib/triggers/titles/play';
import { replaceable, rolled } from '../../lib/triggers/titles/reveal';
import { COST_4_OR_MORE } from '../../lib/triggers/titles/turnStart';
import { ONCE_EACH_TURN } from '../../lib/useLimit';
import { expectSameRegistry } from '../fixtures/registryEquality';

// Issue #1999: the trigger rows and the attempt abilities moved from `triggers/titles/` and `attemptAbilities/index.ts`
// into the card definitions. The "before" lists are the rows as those files wrote them, with invented cards on the
// table for the functions of the rows.

const STORIL = 'Storil Courageous Captain';
const WORF = 'Worf Honorable Explorer';
const IKATIKA = "Ikat'ika Honorable Warrior";

// The delayed kill that `titles/delayed.ts` derived from each attempt ability with `killAtEndOfTurn`.
const delayed = (title: string): TriggerRow => ({
  ...trigger(title, 'If you do this, he is killed at the end of this turn.', 'table', { kind: 'turnEnding' }, [], { useCost: { kind: 'killSelf' } }),
  afterAbility: 0,
});

const OLD_TRIGGER_ROWS: TriggerRow[] = [
  trigger(
    'Distant Exploration',
    'When you complete a mission that has a different quadrant icon than this mission, score 5 points.',
    'missionCard',
    { kind: 'missionCompleted', where: (event, { sourceSlot }) => !!sourceSlot && event.quadrant !== sourceSlot.quadrant },
    [score(5)]
  ),
  trigger(
    'Mission Accomplished',
    'When you complete a mission, if you command a staffed ship at that mission with its Commander aboard, score 5 points.',
    'core',
    { kind: 'missionCompleted' },
    [score(5)],
    { condition: shipWithCommanderAt() }
  ),
  trigger(
    'Hurried Departure',
    'When you complete a Nebula mission, you may destroy this event to score 10 points.',
    'core',
    { kind: 'missionCompleted', where: (event, { view }) => isNebula(view.missions[event.missionIndex]) },
    [score(10)],
    { may: true, useCost: { kind: 'destroySelf' } }
  ),
  trigger(
    'Debate Over Dinner',
    'When a player completes this mission, he or she may score 5 points.',
    'missionCard',
    { kind: 'missionCompleted', where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
    [score(5)],
    { may: true }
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
    [score(5)]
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
    [score(10)]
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
    { may: true, limit: ONCE_EACH_TURN }
  ),
  trigger(
    'VIP Welcome',
    'When a player plays a personnel who costs 3 or more, he or she may draw a card.',
    'core',
    { kind: 'played', where: (event, { view }) => (playedPersonnel(event, view)?.cost ?? 0) >= 3 },
    [draw(1, { may: true })],
    { may: true }
  ),
  trigger(
    'Quintessence',
    'At the start of your turn, you may download a [Bor] personnel or [Bor] ship.',
    'core',
    { kind: 'turnStarted' },
    [
      download(1, 'a [Bor] personnel or [Bor] ship', [
        { types: ['personnel'], icons: ['[bor]'] },
        { types: ['ship'], icons: ['[bor]'] },
      ]),
      shuffle(),
      discardTopByDownloadedCost(),
    ],
    { may: true }
  ),
  trigger(
    'Six of Ten Invalidation Drone',
    'At the start of each of your turns, you may discard a card from hand that has a cost of 4 or more to download a card that has a cost of 4 or more.',
    'table',
    { kind: 'turnStarted' },
    [discardFromHand(1, true, COST_4_OR_MORE), download(1, 'a card that has a cost of 4 or more', COST_4_OR_MORE), shuffle()],
    { may: true }
  ),
  trigger('Li Nalas Legend of Bajor', 'When this personnel is killed, you must discard a card from hand.', 'self', { kind: 'killed', self: true }, [
    discardFromHand(1),
  ]),
  trigger(
    'Sonak Recommended Science Officer',
    'When this personnel is killed, you may download a [TOS] personnel.',
    'self',
    { kind: 'killed', self: true },
    [download(1, 'a [TOS] personnel', [{ types: ['personnel'], icons: ['[tos]'] }]), shuffle()],
    { may: true }
  ),
  trigger(
    SELECT_AGAIN_TITLE,
    'When any number of personnel are randomly selected by a planet dilemma, you may destroy this event to ignore its results and select again.',
    'core',
    { kind: 'dilemmaRevealed', where: (event) => event.dilemmaType === 'p' && rolled(event) },
    [{ kind: 'selectAgain' }],
    { may: true, useCost: { kind: 'destroySelf' } }
  ),
  trigger(
    REPLACE_PICK_TITLE,
    'When your personnel who does not have a staffing icon is randomly selected by a dilemma, you may replace him or her with one of your [Stf] personnel present.',
    'hand',
    { kind: 'dilemmaRevealed', where: (event, context) => rolled(event) && replaceable(event, context) },
    [{ kind: 'replacePick' }],
    { may: true, useCost: { kind: 'discardSelf' } }
  ),
  trigger(
    UNEXPECTED_DIFFICULTIES,
    'When you have drawn dilemmas, you may destroy this event to return them to your dilemma pile and draw an equal number of dilemmas.',
    'botDeck',
    { kind: 'dilemmasDrawn', where: (event) => event.bot === true },
    [{ kind: 'botRedrawDilemmas' }],
    { may: true, useCost: { kind: 'destroySelf' } }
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
    cost: { kind: 'placeFromHandOnThis', test: [{ affiliations: ['federation'] }], text: 'a [Fed] card from hand' },
    steps: [{ kind: 'gainSkill', target: 'chosenPersonnel' }],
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
  ...VIEW.missions.slice(0, 4).map(
    (m): GameEvent => ({ kind: 'missionCompleted', missionIndex: m.index, quadrant: m.quadrant, type: m.type, requirements: m.requirements, involved: [] })
  ),
  ...[DS9_HUMAN, DS9_ALIEN, PLAIN].map((c): GameEvent => ({ kind: 'played', card: { id: c.id, name: c.id }, type: 'personnel', place: 'awayTeam' })),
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

// The rows of cards modelled after the move, which no old row matches: the "about to" prevents of #2082.
const ADDED_SINCE = ['Relam', 'Revised Chakotay Imposturous First Officer'];

describe('the registries hold the same rows after their move into the card definitions (#1999)', () => {
  it('the trigger rows, the order included', () => {
    expectSameRegistry(OLD_TRIGGER_ROWS, TRIGGER_ROWS.filter((r) => !ADDED_SINCE.includes(r.title)), { args: ARGS });
  });

  it('the attempt abilities', () => {
    expectSameRegistry(OLD_ATTEMPT_ABILITIES, ATTEMPT_ABILITIES, {
      orderFree:
        'every reader looks an ability up by title (`attemptAbilitiesOfTitle`), in `index` order, and the model backlog reads `ATTEMPT_ABILITY_TITLES` as a set',
    });
    expect(attemptAbilitiesOfTitle(WORF).map((a) => a.label)).toEqual(['Attributes +2']);
  });

  it('every row comes from the definitions', () => {
    expect(TRIGGER_ROWS).toHaveLength(indexOf('trigger').length);
    expect(ATTEMPT_ABILITIES).toEqual(indexOf('attemptAbility'));
  });

  it('the functions of the rows give both answers on the invented table, and the harness sees a changed one', () => {
    const outputs = (r: TriggerRow) =>
      EVENTS.filter((e) => e.kind === r.event.kind).flatMap((e) => CONTEXTS.map((c) => r.event.where?.(e as never, c)));
    for (const title of ['Distant Exploration', 'Hurried Departure', 'Enrique Muniz Dependable Troubleshooter', 'VIP Welcome', SELECT_AGAIN_TITLE, REPLACE_PICK_TITLE]) {
      const row = TRIGGER_ROWS.find((r) => r.title === title)!;
      expect([title, new Set(outputs(row))]).toEqual([title, new Set([true, false])]);
    }
    const changed = TRIGGER_ROWS.map((r) => (r.title === 'VIP Welcome' ? { ...r, event: { ...r.event, where: () => true } } : r));
    expect(() => expectSameRegistry(OLD_TRIGGER_ROWS, changed, { args: ARGS })).toThrow();
  });

  it('leaves no row list in `triggers/titles/` and none in `attemptAbilities/index.ts`', () => {
    const dir = join(process.cwd(), 'src/lib/triggers/titles');
    for (const f of readdirSync(dir)) expect([f, /\btrigger\(|TriggerRow\[\]/.test(readFileSync(join(dir, f), 'utf-8'))]).toEqual([f, false]);
    expect(readFileSync(join(process.cwd(), 'src/lib/attemptAbilities/index.ts'), 'utf-8')).not.toMatch(/title: '/);
  });
});

// The order of the offer chips (#1999): `pendingTriggersOf` offers the rows of one event in registry order, and the
// definitions come in the order of the set files, so the registry sorts them (`inChipOrder`).
describe('the order of the trigger chips (#1999)', () => {
  it.each<[GameEventKind, string[]]>([
    [
      'missionCompleted',
      [
        'Distant Exploration',
        'Mission Accomplished',
        'Hurried Departure',
        'Debate Over Dinner',
        'U.S.S. Enterprise-E Federation Envoy',
        'U.S.S. Enterprise-D Explorer',
      ],
    ],
    ['played', ['Enrique Muniz Dependable Troubleshooter', 'VIP Welcome']],
    ['turnStarted', ['Quintessence', 'Six of Ten Invalidation Drone']],
    ['killed', ['Li Nalas Legend of Bajor', 'Sonak Recommended Science Officer']],
    ['dilemmaRevealed', [SELECT_AGAIN_TITLE, REPLACE_PICK_TITLE]],
    ['dilemmasDrawn', [UNEXPECTED_DIFFICULTIES]],
    ['turnEnding', [STORIL, WORF, IKATIKA]],
    ['aboutTo', ADDED_SINCE],
  ])('%s', (kind, titles) => {
    expect(triggerRowsFor(kind).map((r) => r.title)).toEqual(titles);
  });

  it('puts a title it does not list after the listed ones of its kind, and keeps the order of the rest', () => {
    const row = (title: string, kind: 'played' | 'killed') => trigger(title, 'Invented.', 'core', { kind }, []);
    const rows = [row('Invented Late', 'played'), row('Invented Kill', 'killed'), row('VIP Welcome', 'played'), row('Invented Later', 'played')];
    expect(inChipOrder(rows).map((r) => r.title)).toEqual(['VIP Welcome', 'Invented Late', 'Invented Later', 'Invented Kill']);
  });
});
