import { AttemptedMission, BotTableFacts, attemptedMissionOf, grantsStopImmunityOf } from '../gains';
import { RequirementBranch, parseRequirementBranches } from '../requirements';
import { partnerGroupOf } from '../simulator';
import { affiliationIconsOf, PileAttempt, PileShip } from './model';
import { pileHandPersonnelOf, pilePersonnelOf, pilePrintedSkillsOf } from './pile';
import { pileTitleOf } from './registry';

// The `PileAttempt` of a bot attempt on the practice table (#1508). It
// reads card rows and table facts, not the table, so this file imports nothing from the practice
// table (#1298): the page hands it the cards. The mission, the ship and `missionSkills` read the rows
// as `makeScenario` of the pilots does (`scripts/dilemmaBotPileScenarios.ts`).

/** A personnel row of the card data, lowercased by `parseCardData`, as the pile bot reads it. */
export type PilePersonnelRow = Parameters<typeof pilePersonnelOf>[0] & { type?: string };

/** Any other row, as the builder reads it. */
export interface PileCardRow extends AttemptedMission {
  type?: string;
  name?: string;
  originalName?: string;
  skills?: string | number;
  keywords?: string | number;
  span?: string | number;
  cunning?: string | number;
  strength?: string | number;
  range?: string | number;
  weapons?: string | number;
  shields?: string | number;
  staff?: string | number;
  cost?: string | number;
  affiliation?: string | number;
}

type Row = PileCardRow | null | undefined;

/** What the table hands the builder. */
export interface PileTableInput {
  /**
   * The attempting cards: the away team, or the crew of the attempting ship. `notOwned`: a card the player commands
   * but does not own (#2462); absent, the player's own. `cannotBeStopped`: a card that cannot be stopped by dilemmas for
   * a time (#2685, `TimedChange.cannotBeStoppedByDilemmas`); absent, only its own text decides. `cannotBeKilled`: one
   * that cannot be killed by dilemmas for a time (#2869, `TimedChange.cannotBeKilledByDilemmas`).
   */
  cards: ReadonlyArray<{
    card: PilePersonnelRow | null | undefined;
    stopped?: boolean;
    id?: string;
    notOwned?: boolean;
    cannotBeStopped?: true;
    cannotBeKilled?: true;
    /** The dilemma its order named (#2024). */
    named?: string;
  }>;
  /** The attempted mission's row. */
  mission: Row;
  /** The attempting ship's row, at a space mission. */
  ship?: Row;
  /** The rows placed on the attempted mission. */
  placedOn: ReadonlyArray<Row>;
  /** The rows placed on the attempting ship, at a space mission (#2187). Absent: none. */
  placedOnShip?: ReadonlyArray<Row>;
  /** The dilemma titles that return to the dilemma pile when revealed at the attempted mission (#1789, `returnedNamesAt` of the trigger rows). Absent: none. */
  returnedHere?: ReadonlyArray<string>;
  /** The rows beneath the attempted mission. */
  underMission: ReadonlyArray<Row>;
  /** Every mission slot of the table, with the dilemmas beneath it (Talosian Trial). */
  missions: ReadonlyArray<{ mission: Row; completed?: boolean; under?: ReadonlyArray<Row> }>;
  hand: ReadonlyArray<Row>;
  discard: ReadonlyArray<Row>;
  turn: number;
  /** The player's score. Absent: 0. */
  score?: number;
  facts?: BotTableFacts;
  /** The bot's side (#1520): the affiliations of its deck's personnel. Absent: unknown, as for the Chula pile. */
  botAffiliations?: string[];
  /** The bot's side (#1846): the planet and the space missions of its deck. Absent: none, as for the Chula pile. */
  botMissions?: { planet: number; space: number };
  /** The different Song cards of the bot deck's `Deck:` section (#1846). Absent: none. */
  botSongCards?: number;
  /** The cards the bot commands but does not own (#2460): only the personnel are read. Absent: none. */
  botCommanded?: ReadonlyArray<Row>;
  /** The player's cards in the bot's brig (#3189), its captives: only the personnel are read. Absent: none. */
  botBrig?: ReadonlyArray<{ card: Row; id?: string }>;
  /**
   * At a planet attempt (#3310), the player's ships at the attempted mission, each with its card id, its name and the
   * unstopped personnel of its crew (Alice in Wonderland's exchange): only the personnel are read. Absent: none.
   */
  aboardShips?: ReadonlyArray<{ id: string; name: string; crew: ReadonlyArray<{ card: Row; id?: string }> }>;
  /** The events in the player's core (Compromised Experiment reads their Decay and the title of the one it chooses, Zero Hour counts them). Absent: none. */
  core?: ReadonlyArray<Row>;
  /** Every card the player commands on the table, away teams and crews, equipment too (Trellium-D). Absent: none. */
  commanded?: ReadonlyArray<Row>;
  /** The ships at the attempted mission, each with whether it has a crew (Galileo Grounded, Revealed, Mr. Tricorder). Absent: unknown. */
  shipsAtMission?: ReadonlyArray<{ staffed: boolean }>;
  /** The player's draw deck (Reflections). Absent: unknown. */
  drawDeck?: ReadonlyArray<Row>;
  /** The titles of the bot's dilemmas with the keyword Consume, wherever they are (#2824). Absent: none known. */
  consumeTitles?: ReadonlyArray<string>;
  /** The bot's dilemma pile, top first (Vault of Tomorrow, Outmatched, #1552). Absent: unknown. */
  dilemmaPile?: ReadonlyArray<Row>;
}

/** The Decay number of an event, from its keywords ("Decay: 3."), or 0. */
const decayOf = (row: Row): number => Number(/decay:\s*(\d+)/.exec(String(row?.keywords ?? '').toLowerCase())?.[1] ?? 0);

const isNebula = (row: PileCardRow): boolean =>
  /nebula/.test(String(row.keywords ?? '').toLowerCase()) || /nebula/.test(String(row.name ?? '').toLowerCase());

/** Whether a row has `keyword` among its keywords, lowercased, such as `'song'`. */
const hasKeyword = (row: Row, keyword: string): boolean =>
  String(row?.keywords ?? '')
    .toLowerCase()
    .split('.')
    .some((w) => w.trim() === keyword);

const titleOf = (row: Row): string | null => (row?.originalName ? pileTitleOf(row.originalName) : null);

/** The skill indexes a mission's requirements name, over every branch. */
const skillsOf = (branches: RequirementBranch[]) =>
  Array.from(new Set(branches.flatMap((b) => b.skills.flatMap((n, i) => (n ? [i] : [])))));

/**
 * The attempted mission of `input` for the conditions of the gains: its fields, with the facts of the table at it: the
 * dilemmas beneath it (#2964, Joe Carey's "if there are three or less dilemmas beneath that mission"; #2965, Rossi's "for
 * each dilemma beneath this mission"), whether a staffed ship of the player's is there (Kasidy Yates's "if your staffed
 * ship is at this mission"), staffed when it has a crew, as `shipsAtMission` reads it, and the equipment of the attempting
 * group (#2965, Glossary › equipped with, p. 17).
 */
export function attemptedMissionAt(input: PileTableInput): AttemptedMission {
  return {
    ...attemptedMissionOf(input.mission ?? {}),
    beneath: input.underMission.filter((row) => row?.type === 'dilemma').length,
    ...(input.shipsAtMission ? { staffedShip: input.shipsAtMission.some((s) => s.staffed) } : {}),
    equipment: input.cards.filter((c) => c.card?.type === 'equipment').length,
  };
}

/**
 * The `PileAttempt` of an attempt on the table: the unstopped personnel of `cards` (equipment and every
 * other type left out), each with the gains it has at the mission, the requirements, the mission, the
 * ship at a space mission, and the player's table with the dilemmas placed on the mission (`onMission`).
 * `random` is true when the requirements cannot be read: the caller then chooses a legal stack at
 * random, and the attempt, with no requirements, still gives the costs and the kind of the mission.
 * `personnelIds` holds the card id of each entry of `attempt.personnel`, in the same order (#1579), then of each of
 * `attempt.botBrig` (#3189), then of each personnel of `attempt.aboardShips` (#3310): undefined where the input card has
 * none. `shipIds` holds the card id of each ship of `attempt.aboardShips`.
 */
export function pileAttemptOf(input: PileTableInput): {
  attempt: PileAttempt;
  random: boolean;
  personnelIds: (string | undefined)[];
  shipIds: string[];
} {
  const mission: PileCardRow = input.mission ?? {};
  const requirements = parseRequirementBranches(String(mission.skills ?? ''));
  const attempted = attemptedMissionAt(input);
  const kind = mission.missiontype === 's' ? 'space' : 'planet';
  const affiliationIcons = affiliationIconsOf(mission.affiliation);
  const ship: PileShip | undefined =
    kind === 'space' && input.ship
      ? {
          name: String(input.ship.originalName ?? ''),
          ...(input.ship.affiliation ? { affiliation: String(input.ship.affiliation).toLowerCase() } : {}),
          range: Number(input.ship.range) || 0,
          weapons: Number(input.ship.weapons) || 0,
          shields: Number(input.ship.shields) || 0,
          ...(input.ship.staff
            ? {
                staffing:
                  String(input.ship.staff)
                    .toLowerCase()
                    .match(/\[[a-z0-9]+\]/g) ?? [],
              }
            : {}),
        }
      : undefined;
  const slots = input.missions.filter((s): s is { mission: PileCardRow; completed?: boolean; under?: ReadonlyArray<Row> } => !!s.mission);
  const events = (input.core ?? []).filter((row) => row?.type === 'event');
  const completed = slots.filter((s) => s.completed);
  const copies = new Map<string, number>();
  for (const title of input.discard.map(titleOf)) if (title) copies.set(title, (copies.get(title) ?? 0) + 1);
  const discardCopiesMax = Math.max(0, ...copies.values());
  // The first title, in discard order, that reaches the most copies (Identity Theft's label, #1575).
  const discardCopiesTitle = Array.from(copies.entries()).find(([, n]) => n === discardCopiesMax)?.[0];
  const eventDecayMax = Math.max(0, ...events.map(decayOf));
  // The first core event, in core order, of the highest Decay (Compromised Experiment's label, #1575).
  const eventDecayTitle = titleOf(events.find((row) => decayOf(row) === eventDecayMax)) ?? undefined;
  const attempting = input.cards.filter(
    (
      c,
    ): c is {
      card: PilePersonnelRow;
      stopped?: boolean;
      id?: string;
      notOwned?: boolean;
      cannotBeStopped?: true;
      cannotBeKilled?: true;
      named?: string;
    } => c.card?.type === 'personnel' && !c.stopped,
  );
  // An unstopped attempting personnel that grants each attempting personnel the player commands but does not own its
  // immunity to a stop (#2462, `grantsStopImmunityOf`). A stopped one grants nothing (#1942): `attempting` holds none.
  const notOwnedCannotBeStopped = attempting.some((c) => grantsStopImmunityOf(c.card));
  const botCommanded = (input.botCommanded ?? [])
    .filter((row): row is PileCardRow => row?.type === 'personnel' && titleOf(row) !== null)
    .map((row) => ({ title: titleOf(row)!, skills: pilePrintedSkillsOf(row) }));
  // The captives, with no gain of the attempt: they are not at the mission (#3189).
  const captives = (input.botBrig ?? []).filter((c): c is { card: PilePersonnelRow; id?: string } => c.card?.type === 'personnel');
  const botBrig = captives.map((c) => pilePersonnelOf(c.card));
  // The personnel aboard the ships at the mission (#3310), with no gain of the attempt, as the captives: a ship with none
  // is left out.
  const ships = (input.aboardShips ?? [])
    .map((s) => ({
      ...s,
      crew: s.crew.filter((c): c is { card: PilePersonnelRow; id?: string } => c.card?.type === 'personnel'),
    }))
    .filter((s) => s.crew.length);
  const aboardShips = ships.map((s) => ({ name: s.name, personnel: s.crew.map((c) => pilePersonnelOf(c.card)) }));
  const attempt: PileAttempt = {
    // `partnerGroupOf` keeps the order, so `personnelIds` lines up with `attempt.personnel`.
    ...partnerGroupOf(
      attempting.map((c) => {
        const p = pilePersonnelOf(c.card, attempted, input.facts);
        const stop = (notOwnedCannotBeStopped && c.notOwned) || c.cannotBeStopped ? { cannotBeStopped: true as const } : {};
        return { ...p, ...stop, ...(c.cannotBeKilled ? { cannotBeKilled: true as const } : {}), ...(c.named ? { named: c.named } : {}) };
      }),
    ),
    requirements: requirements ?? [],
    mission: {
      kind,
      points: Number(mission.points) || 0,
      span: Number(mission.span) || 0,
      nebula: isNebula(mission),
      // The bracketed icons only (#1846): a mission whose game text lets any affiliation attempt it has none.
      ...(affiliationIcons ? { affiliationIcons } : {}),
    },
    ship,
    table: {
      headquarters: slots.filter((s) => s.mission.missiontype === 'h').length,
      completedMissions: completed.length,
      completedSpaceMission: completed.some((s) => s.mission.missiontype === 's'),
      completedPlanetMission: completed.some((s) => s.mission.missiontype === 'p'),
      handSize: input.hand.length,
      hand: input.hand.filter((row): row is PileCardRow => row?.type === 'personnel').map(pileHandPersonnelOf),
      handHasCunning7Or11: input.hand.some((row) => row?.type === 'personnel' && [7, 11].includes(Number(row.cunning))),
      discardCopiesMax,
      ...(discardCopiesTitle ? { discardCopiesTitle } : {}),
      missionSkills: slots
        .filter((s) => s.mission.missiontype !== 'h')
        .flatMap((s) => {
          const branches = parseRequirementBranches(String(s.mission.skills ?? ''));
          return branches ? [skillsOf(branches)] : [];
        }),
      underMission: input.underMission.map(titleOf).filter((t): t is string => t !== null),
      ...(input.consumeTitles?.length ? { consumeTitles: [...input.consumeTitles] } : {}),
      turn: input.turn,
      score: input.score ?? 0,
      // The facts the Championship titles read (#1515, #1516, #1517), filled from the table.
      persistentUnderMission: input.underMission.filter((row) => /\bpersistent\b/.test(String(row?.keywords ?? '').toLowerCase())).length,
      completedSpan4Mission: completed.some((s) => (Number(s.mission.span) || 0) >= 4),
      eventDecayMax,
      ...(eventDecayTitle ? { eventDecayTitle } : {}),
      commanded: (input.commanded ?? []).map(titleOf).filter((t): t is string => t !== null),
      ...(input.hand.length ? { handCostMax: Math.max(0, ...input.hand.map((row) => Number(row?.cost) || 0)) } : {}),
      onMission: input.placedOn.map(titleOf).filter((t): t is string => t !== null),
      ...(ship && input.placedOnShip?.length ? { onShip: input.placedOnShip.map(titleOf).filter((t): t is string => t !== null) } : {}),
      ...(input.returnedHere?.length ? { returnedHere: [...input.returnedHere] } : {}),
      headquartersOtherQuadrant: slots.some(
        (s) => s.mission.missiontype === 'h' && String(s.mission.quadrant ?? '') !== String(mission.quadrant ?? ''),
      ),
      ...(input.shipsAtMission
        ? { shipAtMission: input.shipsAtMission.length > 0, staffedShipAtMission: input.shipsAtMission.some((s) => s.staffed) }
        : {}),
      ...(input.drawDeck
        ? {
            drawDeck: {
              size: input.drawDeck.length,
              eventsAndInterrupts: input.drawDeck.filter((row) => row?.type === 'event' || row?.type === 'interrupt').length,
            },
          }
        : {}),
      coreEvents: events.length,
      // The facts of #1518.
      nebulaMission: slots.some((s) => s.mission !== input.mission && isNebula(s.mission)),
      underPlayerMissions: slots.flatMap((s) => (s.under ?? []).map(titleOf).filter((t): t is string => t !== null)),
      // The facts of #1846.
      planetMissions: slots.filter((s) => s.mission.missiontype === 'p').length,
      spaceMissions: slots.filter((s) => s.mission.missiontype === 's').length,
      songsUnderMissions: new Set(
        slots.flatMap((s) => (s.under ?? []).filter((row) => hasKeyword(row, 'song')).map(titleOf)).filter((t): t is string => t !== null),
      ).size,
      coreNonRitualEvents: events.filter((row) => !hasKeyword(row, 'ritual')).length,
    },
    equipment: input.cards
      .filter((c) => !c.stopped && c.card?.type === 'equipment')
      .map((c) => ({
        name: String(c.card?.originalName ?? ''),
        keywords: String((c.card as PileCardRow).keywords ?? '')
          .toLowerCase()
          .split('.')
          .map((w) => w.trim())
          .filter(Boolean),
      })),
    choice: 'best',
    ...(input.botAffiliations ? { botAffiliations: [...input.botAffiliations] } : {}),
    ...(input.botMissions ? { botMissions: { ...input.botMissions } } : {}),
    ...(input.botSongCards ? { botSongCards: input.botSongCards } : {}),
    ...(botCommanded.length ? { botCommanded } : {}),
    ...(botBrig.length ? { botBrig } : {}),
    ...(aboardShips.length ? { aboardShips } : {}),
    ...(input.dilemmaPile ? { botPile: drawnPileTitles(input.dilemmaPile) } : {}),
  };
  // The captives' ids follow those of the attempting personnel, as the play's group does (#3189), so each index stays,
  // then those aboard the ships (#3310).
  return {
    attempt,
    random: !requirements,
    personnelIds: [...attempting.map((c) => c.id), ...captives.map((c) => c.id), ...ships.flatMap((s) => s.crew.map((c) => c.id))],
    shipIds: ships.map((s) => s.id),
  };
}

/** The title of each drawn row, in draw order, duplicates included. A row with no name is left out. */
export function drawnPileTitles(drawn: ReadonlyArray<Row>): string[] {
  return drawn.map(titleOf).filter((t): t is string => t !== null);
}

/**
 * The map back from the bot's stack of titles to the drawn cards: each title of `stack`, in order,
 * takes the first drawn card of that title not taken yet. Returns the ids of the cards taken, in stack
 * order. A title with no drawn card left is skipped.
 */
export function pileStackCardIds(drawn: ReadonlyArray<{ id: string; card: Row }>, stack: ReadonlyArray<string>): string[] {
  const taken = new Set<string>();
  const ids: string[] = [];
  for (const title of stack) {
    const found = drawn.find((c) => !taken.has(c.id) && titleOf(c.card) === title);
    if (!found) continue;
    taken.add(found.id);
    ids.push(found.id);
  }
  return ids;
}
