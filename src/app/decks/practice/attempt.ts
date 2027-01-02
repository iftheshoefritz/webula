// The rules of the Attempt button (#1163), kept pure so the tests cover every mission type without
// a render. The table enforces nothing once an attempt starts: these only decide where the button
// shows and what the popup's two numbers start at.

import {
  Attempt,
  attemptingCards,
  CardInstance,
  dilemmasBeneathMissionsOf,
  FaceHookStop,
  findInstanceAnywhere,
  FIXTURE_DILEMMA_STACK,
  FIXTURE_SHIP_SLOT,
  MoveTarget,
  ResolveChange,
  ResolveNote,
  resolvableSnapshot,
  RevealSnapshot,
  TableAction,
  TableState,
  tableReducer,
} from './tableReducer';
import { cardDisplayName } from '../../../lib/cardCount';
import {
  commandedGainsOf,
  coreAttemptGainsOf,
  missionPasses,
  personnelGainsOf,
  presentEquipmentGainsOf,
  shipCrewGainsOf,
  type BotTableFacts,
} from '../../../lib/dilemmaBot/gains';
import { commandedViewCards } from '../../../lib/dilemmaBot/tableFacts';
import { attributeMeeting, groupAttributeMeetsOf } from '../../../lib/dilemmaBot/attributeMeets';
import { Rand, requirementProfileOf } from '../../../lib/dilemmaBot/simulator';
import { pileLabelOf } from '../../../lib/dilemmaBot/pile/label';
import {
  PileAction,
  PileDestination,
  PileResolveWhere,
  PileSteps,
  modifiersText,
  pileActionsText,
  pileFaceHooksOf,
  pileResolveOf,
  pileBotChoicesOf,
  pileRandomSelectsOf,
  pileRevealPicksOf,
  playModifiersOf,
  reconcile,
  stepsOf,
} from '../../../lib/dilemmaBot/pile/resolve';
import { dilemmaRequiredSkills } from '../../../lib/dilemmaBot/pile/requiresSkill';
import type { PileAttempt, PileModifiers, RequirementChange, SelectionChange } from '../../../lib/dilemmaBot/pile/model';
import { affiliationIconsOf, requirementRaiseOf } from '../../../lib/dilemmaBot/pile/model';
import { PileTableInput, attemptedMissionAt, pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { coverOf, metBranch, metBranchCovered, type CoverOptions } from '../../../lib/dilemmaBot/cover';
import { BOT_SKILLS, parseRequirementBranches, type RequirementBranch } from '../../../lib/dilemmaBot/requirements';
import type { AmountQuantity } from '../../../lib/modifiers/model';
import { SKILLS } from '../../../lib/missionRequirements';
import { REQUIREMENT_ATTRIBUTES, skillLevelsOf, type RequirementAttribute } from '../../../lib/attemptAbilities';
import { skillName } from '../../../lib/dilemmaBot/pile/play';
import { involvedPersonnel } from './completionEffects';
import { modelOf, pileTitleOf } from '../../../lib/dilemmaBot/pile/registry';
import { missionCostOf } from '../../../lib/dilemmaBot/pile/missionCost';
import { shipAttributesOf } from './attributeModels';
import { shipRangeOf } from './shipRange';
import { AttemptMissionRules, attemptMissionRules } from './attemptMissions';
import { addedRequirements, replacedRequirementsOf, requirementTextWith, type AttemptingPersonnel } from '../../../lib/requirementRules';
import { revealedDilemmaReturnOf } from './triggers';
import { returnedNamesAt, type SkillUse } from '../../../lib/triggers';
import {
  isConsume,
  modifierCardOf,
  personnelRowInPlay,
  type TableRead,
  tableReadOf,
  tableViewOf,
  tableViewOfInput,
  type TableViewInput,
} from './tableView';
import { inPlayRowOf } from './keptAffiliation';
import { ownerOf } from './playRules';
import { isHeadquarters } from '../../../lib/playPlaces/words';
import {
  PERSONNEL_QUANTITIES,
  attributeOf,
  consumeChangeAt,
  requirementAttributesReductionOf,
  skillsGainedOf,
  tableFactsOf,
  cannotBeKilledByDilemmasOf,
  cannotBeStoppedByDilemmasOf,
  facedSelectionsOf,
  timedLostSkillsOf,
  timedReducedSkillsOf,
  timedSkillsKeptOf,
  timedSkillsOf,
  timedSpeciesOf,
  withoutReducedLevels,
  type OwnGains,
} from '../../../lib/modifiers';
import { viewCardTitleOf, type TableView, type ViewMission, type ViewTableCard } from '../../../lib/tableView';
import { isCommanderOf } from '../../../lib/commander';

// The panel the Attempt button would sit in: a mission's away team, or a ship's crew.
export type AttemptPanel = { kind: 'awayTeam'; missionIndex: number } | { kind: 'crew'; shipId: string };

// The cards of the panel at its mission, or null when the panel cannot attempt there: a ship off
// the ship rows, a ship at a mission that is not a space mission, an away team at a mission that is
// not a planet mission. `parseCardData` lower-cases the card data, so `missiontype` is `s`, `p` or `h`.
function attemptCards(table: TableState, panel: AttemptPanel): { missionIndex: number; cards: CardInstance[] } | null {
  if (panel.kind === 'awayTeam') {
    const cards = attemptingCards(table, panel.missionIndex);
    return cards && { missionIndex: panel.missionIndex, cards };
  }
  const found = findInstanceAnywhere(table, panel.shipId);
  if (!found || typeof found.zone === 'string' || found.zone.zone !== 'shipRow') return null;
  const missionIndex = found.zone.missionIndex;
  const cards = attemptingCards(table, missionIndex, panel.shipId);
  return cards && { missionIndex, cards };
}

export { attemptingCards };

// The play of the revealed top card of the dilemma stack (#1519, #1588), or null: the group, as the
// snapshot of `snapshot` holds it when the snapshot is for the top card and as the table stands
// otherwise, with the attempt's spend; the card ids of the group; the cards revealed before the top
// card, from the attempt's record of the cards it revealed (#1556), whose cost counts as spent; and the
// rest of the stack, which the play faces after the top card, so a fetch counts the cost rule as the
// bot's search did. The bot's label and the Resolve both play it, so they never disagree.
function revealedPlayOf(table: TableState, snapshot: RevealSnapshot | undefined = table.attempt?.revealSnapshot) {
  const { attempt, dilemmaStack } = table;
  const top = dilemmaStack[0];
  if (!attempt || !top) return null;
  const live = pileTableInputOf(table, attempt.missionIndex, attempt.shipId);
  const read = tableReadOf(table);
  // The snapshot's personnel, each looked up wherever the card is now, with the snapshot's stopped flag,
  // and the equipment of the row as it stands, which the snapshot does not hold.
  const input: PileTableInput =
    snapshot?.dilemmaId === top.id
      ? {
          ...live,
          cards: [
            ...snapshot.personnel.map((p) => {
              const found = findInstanceAnywhere(table, p.id)?.instance;
              const row = found && personnelRowOnTable(table, read, found, personnelRowInPlay(found, table));
              return {
                // Aboard the ship it is the Commander of (#2973), as the live crew marks it: Tal Celes's partner test reads it.
                card: row && live.cards.some((c) => c.id === p.id && c.card?.commandsItsShip) ? { ...row, commandsItsShip: true } : row,
                stopped: p.stopped,
                id: p.id,
                ...(found && ownerOf(found) !== 'player' ? { notOwned: true as const } : {}),
                // A mark made after the snapshot (#2685, Leap of Faith's use on this dilemma's roll) holds as the table holds it.
                ...(live.cards.some((c) => c.id === p.id && c.cannotBeStopped) ? { cannotBeStopped: true as const } : {}),
                ...(live.cards.some((c) => c.id === p.id && c.cannotBeKilled) ? { cannotBeKilled: true as const } : {}),
                ...(found?.named ? { named: found.named } : {}),
              };
            }),
            ...live.cards.filter((c) => c.card?.type !== 'personnel'),
          ],
          ...captivesAtReveal(table, snapshot, live),
          ...aboardAtReveal(table, snapshot, live),
        }
      : live;
  const { attempt: pile, personnelIds, shipIds } = pileAttemptOf(input);
  // What earlier Resolves left (#1597): as the snapshot kept them when it is for the top card, so the
  // card's own Resolve does not count again, and the attempt's otherwise.
  const kept = snapshot?.dilemmaId === top.id ? snapshot.modifiers : attempt.modifiers;
  const built = kept ? { ...pile, modifiers: playModifiersOf(kept, personnelIds) } : pile;
  // The attempted mission's change of the cost of a revealed dilemma (#1760), in a bot game only: the
  // bot chose its stack at printed costs, and the change counts from the reveal.
  const missionCost = attempt.botSpend !== undefined ? missionCostOf(table.missions[attempt.missionIndex]?.mission?.card) : undefined;
  const priced = missionCost ? { ...built, missionCost } : built;
  // The reveal applied the placed dilemmas' 3.g hooks (#2185): the play does not run them again for the top card.
  const hooked = snapshot?.dilemmaId === top.id && snapshot.hooks ? { ...priced, hooksDone: true as const } : priced;
  // The player's changes of the top card's requirements (#2400), which its own checks read.
  const faceRequirementChanges = faceRequirementChangesOf(table, top.id);
  const changed = faceRequirementChanges.length ? { ...hooked, faceRequirementChanges } : hooked;
  // The player's changes of who makes the top card's selections (#2435), which its own selections read.
  // With the standing changes of the personnel facing it (#2827, Klag Second Officer).
  const standing = standingSelectionsOf(table, input, pile, personnelIds, top.card);
  const faceSelectionChanges = [...faceSelectionChangesOf(table, top.id), ...standing.changes];
  const selected = faceSelectionChanges.length ? { ...changed, faceSelectionChanges } : changed;
  // The personnel the player's cards left out of its random selections (#2611), by their indexes in the play.
  const faceExcluded = [
    ...faceExcludedOf(table, top.id)
      .map((id) => personnelIds.indexOf(id))
      .filter((k) => k !== -1),
    ...standing.excluded,
  ];
  const costed = faceExcluded.length ? { ...selected, faceExcluded } : selected;
  const revealedIds = attempt.botRevealed ?? [];
  const at = revealedIds.indexOf(top.id);
  return {
    top,
    // The spend in effect: the bot's, as a 2.a response may have changed it (#2151).
    attempt: attempt.botSpend !== undefined ? { ...costed, spend: attempt.spend } : costed,
    personnelIds,
    shipIds,
    revealed: (at === -1 ? revealedIds : revealedIds.slice(0, at)).map((id) => findInstanceAnywhere(table, id)?.instance.card),
    rest: dilemmaStack.slice(1).map((c) => c.card),
  };
}

// The bot's captives as the reveal of the snapshot's dilemma found them (#3189): a captive its Resolve already freed into
// the row (an applied `join`) is still one, first, as the brig held it then, and a personnel of the snapshot is none, so
// a press of a part of the list replays the dilemma as it was revealed.
function captivesAtReveal(table: TableState, snapshot: RevealSnapshot, live: PileTableInput): Pick<PileTableInput, 'botBrig'> {
  const facing = new Set(snapshot.personnel.map((p) => p.id));
  const freed = (snapshot.applied ?? [])
    .flatMap((a) => (a.op === 'join' ? a.ids : []))
    .flatMap((id) => {
      const found = findInstanceAnywhere(table, id)?.instance;
      return found ? [{ card: found.card, id }] : [];
    });
  const botBrig = [...freed, ...(live.botBrig ?? []).filter((c) => !c.id || (!facing.has(c.id) && !freed.some((f) => f.id === c.id)))];
  return { botBrig };
}

// The personnel aboard the ships at the mission as the reveal of the snapshot's dilemma found them (#3310): one its
// Resolve already brought into the row (an applied `joinFromShip`) is aboard its ship still, first, and a personnel of the
// snapshot, as one it placed aboard, is none, so a press of a part of the list replays the dilemma as it was revealed.
function aboardAtReveal(table: TableState, snapshot: RevealSnapshot, live: PileTableInput): Pick<PileTableInput, 'aboardShips'> {
  const joined = (snapshot.applied ?? []).filter((a) => a.op === 'joinFromShip');
  if (!joined.length && !live.aboardShips?.length) return {};
  const facing = new Set(snapshot.personnel.map((p) => p.id));
  const aboardShips = (live.aboardShips ?? []).map((s) => {
    const back = joined
      .filter((a) => a.ship === s.id)
      .flatMap((a) => a.ids)
      .flatMap((id) => {
        const found = findInstanceAnywhere(table, id)?.instance;
        return found ? [{ card: found.card, id }] : [];
      });
    return { ...s, crew: [...back, ...s.crew.filter((c) => !c.id || (!facing.has(c.id) && !back.some((b) => b.id === c.id)))] };
  });
  return { aboardShips };
}

// The standing changes of the selections of the faced dilemma `card` (#2827, `FacedSelection`), from each unstopped
// personnel facing it: the personnel left out of its random selections, as indexes of the play, the source itself and each
// with the skill named, and whether each random selection is the player's choice. The rows are those of the reveal's
// personnel, wherever the card is now, so the change holds until the dilemma ends.
function standingSelectionsOf(
  table: TableState,
  input: PileTableInput,
  pile: PileAttempt,
  personnelIds: ReadonlyArray<string | undefined>,
  card: CardInstance['card'],
): { changes: SelectionChange[]; excluded: number[] } {
  const view = tableViewOf(table);
  const excluded = new Set<number>();
  const changes = new Set<SelectionChange>();
  personnelIds.forEach((id, k) => {
    // A captive of the bot's brig (#3189) does not face the dilemma.
    if (k >= pile.personnel.length) return;
    const found = id === undefined ? undefined : findInstanceAnywhere(table, id)?.instance;
    if (!found) return;
    for (const row of facedSelectionsOf(view, modifierCardOf(found))) {
      if (row.mission && !missionPasses(row.mission, attemptedMissionAt(input))) continue;
      if (row.requires && !dilemmaRequiredSkills(card, pile).some((s) => row.requires!.includes(s))) continue;
      changes.add(row.to);
      if (row.to !== 'excludeChosen') continue;
      const skill = BOT_SKILLS.indexOf(row.withSkill);
      pile.personnel.forEach((p, i) => {
        if (i === k || p.skills[skill] > 0) excluded.add(i);
      });
    }
  });
  return { changes: [...changes], excluded: [...excluded] };
}

// The changes of the requirements of the dilemma `dilemmaId` the player's abilities made (#2400), in the order of use:
// the `requirement` of each timed change keyed to it, as `BOT_SKILLS` indexes. A skill the bot does not know is left out.
// An attribute change (#2609) maps to `Attr` indexes, the order of `REQUIREMENT_ATTRIBUTES`.
export function faceRequirementChangesOf(table: TableState, dilemmaId: string): RequirementChange[] {
  return (table.attempt?.timed ?? []).flatMap((t): RequirementChange[] => {
    const r = t.targetId === dilemmaId ? t.requirement : undefined;
    // Sinaren's reduction of each attribute requirement (#2919).
    if (r && 'reduceAttributes' in r) return [{ reduceAttributes: r.reduceAttributes }];
    if (r && 'attributes' in r) {
      const index = (a: string) => REQUIREMENT_ATTRIBUTES.indexOf(a as RequirementAttribute);
      const attributes = r.attributes.map(index).filter((a) => a !== -1);
      return attributes.length && index(r.with) !== -1 ? [{ attributes, with: index(r.with) }] : [];
    }
    // A level of a skill subtracted (#2977).
    if (r && 'subtract' in r) {
      const subtractSkill = BOT_SKILLS.indexOf(r.subtract.toLowerCase());
      return subtractSkill !== -1 ? [{ subtractSkill }] : [];
    }
    if (!r || !('skill' in r)) return [];
    const skill = BOT_SKILLS.indexOf(r.skill.toLowerCase());
    const by = BOT_SKILLS.indexOf(r.with.toLowerCase());
    return skill !== -1 && by !== -1 ? [{ skill, with: by, level: r.level }] : [];
  });
}

// The changes of who makes the selections of the dilemma `dilemmaId` the player's abilities made (#2435), in the order
// of use: the `selection` of each timed change keyed to it.
export function faceSelectionChangesOf(table: TableState, dilemmaId: string): SelectionChange[] {
  return selectionTimedOf(table, dilemmaId).flatMap((t) => (t.selection ? [t.selection] : []));
}

// The timed changes of the selections of the dilemma `dilemmaId`: those of the attempt keyed to it, and (#2919, Dereth
// Determined Honatta) each exclusion "until the end of this turn" on the table's `turnTimed`, which reaches every
// dilemma faced this turn. An exclusion of the attempt keyed to the personnel itself (#2950, Fennim Incisive
// Physician's "until the end of the mission attempt") reaches every dilemma of the attempt.
function selectionTimedOf(table: TableState, dilemmaId: string) {
  return [
    ...(table.attempt?.timed ?? []).filter(
      (t) => t.targetId === dilemmaId || (t.selection === 'excludeChosen' && t.excluded === t.targetId && t.untilDilemma === undefined),
    ),
    ...(table.turnTimed ?? []).filter((t) => t.selection === 'excludeChosen'),
  ];
}

// The personnel the player's abilities left out of the random selections of the dilemma `dilemmaId` (#2611), by id.
export function faceExcludedOf(table: TableState, dilemmaId: string): string[] {
  return selectionTimedOf(table, dilemmaId).flatMap((t) => (t.selection === 'excludeChosen' && t.excluded ? [t.excluded] : []));
}

// The bot's label on the revealed top card of the dilemma stack (#1519), or null. It reads the group of
// the attempt's reveal snapshot when the snapshot is for the top card (#1588), so the label and the
// Resolve read the same personnel.
// The pile attempt of the revealed top card (#1761), for `dilemmaRequiresSkill`, or null with no top card.
export function revealedPileAttemptOf(table: TableState) {
  return revealedPlayOf(table)?.attempt ?? null;
}

export function botLabelOf(table: TableState): string | null {
  const play = revealedPlayOf(table);
  const snapshot = table.attempt?.revealSnapshot;
  const picks =
    play && snapshot?.picks && snapshot.dilemmaId === play.top.id ? { personnelIds: play.personnelIds, revealPicks: snapshot.picks } : {};
  return play && pileLabelOf(play.top.card, play.attempt, { revealed: play.revealed, rest: play.rest, ...picks });
}

// Where a card of the reveal snapshot is now (#1588): in the attempting row, with its stopped flag, in a
// zone of the table, or nowhere.
function resolveWhereOf(table: TableState, id: string): PileResolveWhere {
  const { attempt } = table;
  const inRow = attempt && attemptingCards(table, attempt.missionIndex, attempt.shipId)?.find((c) => c.id === id);
  if (inRow) return { at: 'row', stopped: !!inRow.stopped };
  const found = findInstanceAnywhere(table, id);
  if (!found) return { at: 'gone' };
  return {
    at: 'zone',
    zone: typeof found.zone === 'string' ? found.zone : found.zone.zone,
    removedFromGame: !!found.instance.removedFromGame,
  };
}

// The Resolve of the revealed top card (#1588): what the dilemma does to the personnel of `snapshot`,
// reconciled with what the player did by hand since the reveal, as the changes and the log notes of a
// `resolveDilemma`, and the preview text. Every random selection plays with the roll the snapshot kept
// (#1628), so the preview and the press are the same, and `steps` holds the selection and the checks.
// A dilemma that selects at random with no kept roll has no Resolve. No Resolve, with a reason, when the
// snapshot is not for the top card or the bot cannot apply the dilemma (`pileResolveOf`). Where the
// player chooses (#1593), `selected`, the row selection, is the choice: only the personnel of the row
// count, and until it is made the Resolve is `pending`, its preview the task, with no changes.
export type BotResolve =
  | { resolvable: false; reason: string }
  | {
      resolvable: true;
      preview: string;
      changes: ResolveChange[];
      notes: ResolveNote[];
      // The selection and the checks of a dilemma with a kept roll (#1628), as card ids.
      steps?: PileSteps;
      pending?: boolean;
      // The personnel the player may choose from while pending (#2250), the pools of the short `playerChooses`
      // calls: the kept roll of a random selection, or the personnel a requirement allows. The leaned attempt's
      // choice carousel holds them. Absent when not pending, but for a choice the player may decline (#3310, an
      // exchange), which the Resolve does not wait for.
      candidates?: string[];
      // The bot's label after the player's exclusion (#2690), from the rest. Absent while pending.
      label?: string;
      // The attempt's whole modifiers after the dilemma (#1597), when it changed them.
      modifiers?: PileModifiers;
      // The clause that names what the dilemma adds to them (#1598), for the log.
      modifiersClause?: string;
      // The move of the resolved dilemma to where it goes (#1599), for the `resolveDilemma` action.
      // Absent on a pending Resolve.
      move?: ResolveMove;
      // The card a fetch puts on top of the stack (#1600), found on the table by the fetched title.
      fetchedId?: string;
      // The cards after the dilemma when it ends the stack (#1600), in stack order, for the bottom of the pile.
      restToPile?: string[];
      // The cards after the dilemma when the mission's cost change overcomes it (#1760), in stack order,
      // for beneath the mission, and the reason, "Stakoron II raised the cost past the spend".
      restUnder?: string[];
      overcome?: string;
      // The card that prevented and overcame the dilemma (#1761), by its card title:
      // no effect, and it goes beneath the mission.
      prevented?: string;
      // The card whose name returns the dilemma to the dilemma pile (#1789), the title of the source of a
      // `returnRevealedDilemma` row: no effect, and it goes to the bottom of the dilemma pile.
      returned?: string;
      // The cards of the dilemma pile its Consume places beneath the mission (#2485, `consumeOf`), on the Resolve of a
      // dilemma that applied no action yet: the first press places them. Absent with no Consume, or none to place.
      consumed?: string[];
    };

// Where the resolved dilemma goes, in table terms (#1599).
export type ResolveMove = { to: MoveTarget; position?: 'top' | 'bottom' };

// The move of a destination at the attempted mission: beneath it, face up after the dilemmas already
// there, as `endAttempt` puts them; the core; placed on the mission card, the attempting ship or a headquarters
// mission card; or the bottom (face up) or the top (face down) of the dilemma pile, as a `move` there lands. Null
// when there is no card to place on.
export function resolveMoveOf(table: TableState, destination: PileDestination): ResolveMove | null {
  const attempt = table.attempt;
  if (!attempt) return null;
  switch (destination) {
    case 'under':
      return { to: { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' } };
    case 'core':
      return { to: 'core' };
    case 'placedOn': {
      const mission = table.missions[attempt.missionIndex]?.mission;
      return mission ? { to: { zone: 'on', targetId: mission.id } } : null;
    }
    case 'pileBottom':
      return { to: 'dilemmaPile', position: 'bottom' };
    case 'pileTop':
      return { to: 'dilemmaPile', position: 'top' };
    // Nanite Attack (#2191): on the attempting ship, at a space mission.
    case 'placedOnShip':
      return attempt.shipId ? { to: { zone: 'on', targetId: attempt.shipId } } : null;
    // Instigate Dissension (#2191): on the first of the player's headquarters missions, in mission order, the bot's choice.
    case 'placedOnHeadquarters': {
      const headquarters = table.missions.find((slot) => slot.mission && isHeadquarters(slot.mission.card))?.mission;
      return headquarters ? { to: { zone: 'on', targetId: headquarters.id } } : null;
    }
  }
}

/**
 * The Consume of the revealed top card of the stack in a bot game (#2485), or null when it has no "Consume: N" keyword.
 * "Consume: X" is Outmatched's own model, not this one. Rulebook v4, Glossary › dilemmas (p. 17): "Cave-In reads: Consume:
 * 1. (Your opponent places the top card of his or her dilemma pile face up beneath this mission.) That top card is being
 * overcome as it is placed beneath the mission". `indicated` is the dilemma's N, and `count` the number to place: N plus
 * the `consume` rows at the attempted mission (Debate Over Dinner's -1), floored at 0. `ids` are the top `count` cards of
 * the table's dilemma pile, the bot's, fewer when the pile holds fewer ("X is determined by the number of cards actually
 * placed underneath the mission by this text", Glossary › Consume, p. 17). The first press of the Resolve places them
 * beneath the mission (`resolveDilemma`'s `consumed`), its first action (the decision on #2438), so a prevent of the
 * dilemma before it prevents it too. The bot's search does not value Consume.
 */
export function consumeOf(table: TableState): { indicated: number; count: number; ids: string[] } | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (table.opponent !== 'bot' || !attempt || !top || attempt.revealSnapshot?.dilemmaId !== top.id) return null;
  const match = /\bConsume:\s*(\d+)/i.exec(String(top.card?.keywords ?? ''));
  if (!match) return null;
  const indicated = Number(match[1]);
  const count = Math.max(0, indicated + consumeChangeAt(tableViewOf(table), attempt.missionIndex));
  return { indicated, count, ids: table.dilemmaPile.slice(0, count).map((c) => c.id) };
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const uncapitalized = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

// The words of a Consume in the preview, "consumes 2: places 2 from the dilemma pile beneath Moab IV".
function consumeText(table: TableState, consume: { indicated: number; count: number; ids: string[] }): string {
  const mission = table.missions[table.attempt?.missionIndex ?? -1]?.mission;
  const where = mission ? cardDisplayName(mission.card) : 'the mission';
  const changed = consume.count !== consume.indicated ? ` (${consume.indicated} indicated)` : '';
  return `consume ${consume.count}${changed}: places ${consume.ids.length} from the dilemma pile beneath ${where}`;
}

export function botResolveOf(
  table: TableState,
  snapshot: RevealSnapshot | undefined = table.attempt?.revealSnapshot,
  selected: ReadonlyArray<string> = [],
  prevented: string | null = null,
): BotResolve {
  return botResolveWithActionsOf(table, snapshot, selected, prevented).resolve;
}

// The Resolve and the dilemma's whole list of actions (#2059), the applied ones of the snapshot's progress
// first. A prevented dilemma is one overcome, and a return to the dilemma pile one return. No list while pending.
// The player's choice recorded on the snapshot (#2077, `RevealSnapshot.chosen`) takes the place of the selection.
// `rand` rolls the selects past the kept roll, for `branchPicksOf` only.
function botResolveWithActionsOf(
  table: TableState,
  snapshot: RevealSnapshot | undefined,
  selected: ReadonlyArray<string>,
  prevented: string | null,
  rand?: Rand,
): { resolve: BotResolve; actions?: PileAction[]; branchPicks?: string[][] } {
  const play = snapshot && revealedPlayOf(table, snapshot);
  if (!snapshot || !play || play.top.id !== snapshot.dilemmaId)
    return { resolve: { resolvable: false, reason: 'the snapshot is not for the revealed dilemma' } };
  // A dilemma prevented and overcome (#1761, `revealedPreventionOf` in `triggers.ts`): no effect, whatever its model, and it goes
  // beneath the mission. A prevent between its actions (#2397, Bridge Officer's Test) keeps the actions it applied before.
  if (prevented) {
    const move = resolveMoveOf(table, 'under');
    return {
      resolve: {
        resolvable: true,
        preview: `Prevented and overcome (${prevented})`,
        changes: [],
        notes: [],
        prevented,
        ...(move ? { move } : {}),
      },
      actions: [...(snapshot.applied ?? []), { kind: 'overcome', ids: [] }],
    };
  }
  // A dilemma a mandatory `returnRevealedDilemma` row returns (#1789, `revealedDilemmaReturnOf`), "When the named
  // dilemma is revealed here, return it to its owner's dilemma pile": no effect, whatever its model, and it returns
  // to the bottom of the dilemma pile, face up. The source's title names it in the preview and the log.
  const returning = revealedDilemmaReturnOf(table);
  if (returning) {
    const returned = returning.row.title;
    const move = resolveMoveOf(table, 'pileBottom');
    return {
      resolve: {
        resolvable: true,
        preview: `Named by ${returned}: no effect; returns to the dilemma pile`,
        changes: [],
        notes: [],
        returned,
        ...(move ? { move } : {}),
      },
      actions: [{ kind: 'return', ids: [] }],
    };
  }
  const row = table.attempt ? attemptingCards(table, table.attempt.missionIndex, table.attempt.shipId) : null;
  // The personnel of the row, and those aboard the ships at the mission (#3310) an exchange may bring in.
  const rowPersonnel = new Set([
    ...(row ?? []).filter((c) => c.card?.type === 'personnel').map((c) => c.id),
    ...aboardIdsOf(play.attempt, play.personnelIds),
  ]);
  const resolve = pileResolveOf(play.top.card, play.attempt, {
    personnelIds: play.personnelIds,
    shipIds: play.shipIds,
    snapshotIds: snapshot.personnel.map((p) => p.id),
    where: (id) => resolveWhereOf(table, id),
    revealed: play.revealed,
    rest: play.rest,
    // The recorded choice stays the choice when the Resolve's kill has taken a chosen personnel out of the row (#2161).
    selected: snapshot.chosen ?? selected.filter((id) => rowPersonnel.has(id)),
    ...(snapshot.chosen ? { chosen: true } : {}),
    ...(snapshot.picks ? { revealPicks: snapshot.picks } : {}),
    ...(snapshot.applied?.length ? { applied: snapshot.applied } : {}),
    ...(snapshot.preventedActions?.length ? { prevented: snapshot.preventedActions } : {}),
    ...(rand ? { rand } : {}),
  });
  if (!resolve.resolvable) return { resolve };
  const notes = resolveNotesOf(table, resolve.done, resolve.byTable);
  // The Consume acts first (#2485), before any action of the dilemma.
  const consume = !resolve.pending && !snapshot.applied?.length ? consumeOf(table) : null;
  const botResolve: BotResolve = {
    resolvable: true,
    preview: consume ? `${capitalized(consumeText(table, consume))}; ${uncapitalized(resolve.preview)}` : resolve.preview,
    ...(consume?.ids.length ? { consumed: consume.ids } : {}),
    changes: resolve.changes,
    notes,
    ...(resolve.steps ? { steps: resolve.steps } : {}),
    ...(resolve.pending ? { pending: true, candidates: resolve.pending.candidates } : {}),
    ...(resolve.optional ? { candidates: resolve.optional.candidates } : {}),
    ...(resolve.label ? { label: resolve.label } : {}),
    ...(resolve.modifiers ? { modifiers: resolve.modifiers } : {}),
    ...(resolve.modifiersClause ? { modifiersClause: resolve.modifiersClause } : {}),
    ...(() => {
      if (resolve.pending) return {};
      const move = resolve.destination ? resolveMoveOf(table, resolve.destination) : null;
      const fetchedId = resolve.fetched ? fetchedCardOf(table, resolve.fetched.title, resolve.fetched.from)?.id : undefined;
      return {
        ...(move ? { move } : {}),
        ...(fetchedId ? { fetchedId } : {}),
        ...(resolve.endsStack ? { restToPile: table.dilemmaStack.slice(1).map((c) => c.id) } : {}),
        ...(resolve.overcome ? { overcome: resolve.overcome.reason, restUnder: table.dilemmaStack.slice(1).map((c) => c.id) } : {}),
      };
    })(),
  };
  return {
    resolve: botResolve,
    ...(resolve.actions ? { actions: resolve.actions } : {}),
    ...(resolve.branchPicks ? { branchPicks: resolve.branchPicks } : {}),
  };
}

// The card ids of the personnel aboard the ships of `attempt` (#3310), which follow the attempting personnel and the
// captives in the play's group.
function aboardIdsOf(attempt: PileAttempt, personnelIds: ReadonlyArray<string | undefined>): string[] {
  const from = attempt.personnel.length + (attempt.botBrig?.length ?? 0);
  return personnelIds.slice(from).filter((id): id is string => !!id);
}

// The roll of an "if you cannot" branch (#2077): the snapshot's kept roll with each random select past it rolled with
// `rand`, or undefined when the Resolve of `table` reaches none. Only a prevent, or a mark that the subject cannot be stopped
// (#2869), makes a play reach such a select: the
// reveal rolled every select the play reached then (`revealPicksOf`). The page rolls it before the dispatch of the
// prevent (`withShuffleOrders`), which carries it to the snapshot, so an undo restores the old picks with the table;
// never at render.
export function branchPicksOf(table: TableState, rand: Rand, prevented: string | null = null): string[][] | undefined {
  const snapshot = table.attempt?.revealSnapshot;
  if (!snapshot || snapshot.resolved || !resolvableSnapshot(table, snapshot.dilemmaId)) return undefined;
  return botResolveWithActionsOf(table, snapshot, [], prevented, rand).branchPicks;
}

// The log notes of a Resolve: the personnel of each op the player already handled, then those the table took.
function resolveNotesOf(table: TableState, done: ReturnType<typeof reconcile>['done'], byTable: string[]): ResolveNote[] {
  return [
    ...done.map((d) => ({ kind: 'alreadyDone' as const, ...d })),
    ...byTable.map((id) => {
      const card = findInstanceAnywhere(table, id)?.instance.card;
      return { kind: 'byTable' as const, text: card ? cardDisplayName(card) : 'A personnel' };
    }),
  ];
}

// The `resolveDilemma` of the dilemma's actions from the snapshot's progress to the end (#2059), or null when there is
// none, so the dilemma is resolved, as one press was before #2059. The changes, the log notes and the move are the
// Resolve's, so the log reads the same. The page's press is `botResolveSplitOf`'s, which stops at a moment (#2070).
export function botResolvePressOf(
  table: TableState,
  selected: ReadonlyArray<string> = [],
  prevented: string | null = null,
): Extract<TableAction, { type: 'resolveDilemma' }> | null {
  const top = table.dilemmaStack[0];
  const snapshot = table.attempt?.revealSnapshot;
  const { resolve: pressed, actions } = botResolveWithActionsOf(table, snapshot, selected, prevented);
  if (!top || !pressed.resolvable || pressed.pending) return null;
  const applied = snapshot?.applied?.length ?? 0;
  return {
    type: 'resolveDilemma',
    dilemmaId: top.id,
    dilemma: cardDisplayName(top.card),
    changes: pressed.changes,
    notes: pressed.notes,
    ...(pressed.steps ? { steps: pressed.steps } : {}),
    ...(pressed.modifiers ? { modifiers: pressed.modifiers } : {}),
    ...(pressed.modifiersClause ? { modifiersClause: pressed.modifiersClause } : {}),
    ...(pressed.move ? { move: pressed.move } : {}),
    ...(pressed.fetchedId ? { fetchedId: pressed.fetchedId } : {}),
    ...(pressed.restToPile?.length ? { restToPile: pressed.restToPile } : {}),
    ...(pressed.overcome ? { overcome: pressed.overcome, ...(pressed.restUnder?.length ? { restUnder: pressed.restUnder } : {}) } : {}),
    ...(pressed.prevented ? { prevented: pressed.prevented } : {}),
    ...(pressed.returned ? { returned: pressed.returned } : {}),
    ...(pressed.consumed ? { consumed: pressed.consumed } : {}),
    ...(actions ? { actions: actions.slice(applied), total: actions.length } : {}),
  };
}

type ResolveDilemmaAction = Extract<TableAction, { type: 'resolveDilemma' }>;

// The press of Resolve as the moments of the dilemma split it (#2070), with its preview. A moment is the point after
// one action and before the next ("2. Execute Orders" › "Facing Dilemmas", p. 11: "you may take actions ... after each
// action of the dilemma"). The split plays the actions from the snapshot's progress one at a time through the reducer,
// and the first moment where `offeredAt` holds on the table as it would be then ends the press; with none, the press
// is `botResolvePressOf`'s, to the end. A press always applies at least one action, and the next press plays again
// from the new progress, so a skill gained at the moment counts for the actions after it.
// Each part carries the changes, the notes and the steps of its own actions only: a later part does not report the
// applied actions as done by hand, and the personnel no action targets are noted once, on the first part. The
// modifiers ride on the first part, and the end of the dilemma (the move, the stack, the overcome) on the last.
// `preview` reads "Next: " and the words of what the press applies, when it stops before the end or continues a
// progress, and the Resolve's preview otherwise.
export interface BotResolveSplit {
  press: ResolveDilemmaAction;
  stops: boolean;
  preview: string;
}

//
// A pending action (#2076) is the next action of the list after the snapshot's progress (`pendingDilemmaActionOf`).
// `pendingAnswered` says whether an "about to" response stands for the pending action of a table, and the press also
// stops before such an action: "In the case of dilemmas, "prevent" response actions can be taken before or after any
// action of the dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15). When it holds on `table` itself,
// the first action of the press is the answered one: the press then stops now, its preview names that action ("Next:
// stops Data"), and pressing applies it, so a press declines the response. With no such response, the split is the
// same as before.
export function botResolveSplitOf(
  table: TableState,
  selected: ReadonlyArray<string>,
  prevented: string | null,
  offeredAt: (table: TableState) => boolean,
  pendingAnswered: (table: TableState) => boolean = () => false,
): BotResolveSplit | null {
  const whole = botResolvePressOf(table, selected, prevented);
  const resolve = botResolveOf(table, undefined, selected, prevented);
  const snapshot = table.attempt?.revealSnapshot;
  if (!whole || !resolve.resolvable || !snapshot) return null;
  const rest = whole.actions ?? [];
  const applied = snapshot.applied ?? [];
  if (!rest.length || whole.total === undefined) return { press: whole, stops: false, preview: resolve.preview };
  // The player's choice of a dilemma that waits for it (#2077), when an "about to" response answers the action it
  // feeds: the press records the choice on the snapshot (`chosen`) and applies no action, so the response stands
  // before the chosen personnel are stopped. "Choose a personnel … to be stopped": the choice comes first, then the stop.
  if (!snapshot.chosen && !applied.length) {
    const bare = botResolveOf(table, undefined, [], prevented);
    const row = attemptingCards(table, table.attempt!.missionIndex, table.attempt!.shipId) ?? [];
    const chosen = selected.filter((id) => row.some((c) => c.id === id && c.card?.type === 'personnel'));
    const withChoice: TableState = { ...table, attempt: { ...table.attempt!, revealSnapshot: { ...snapshot, chosen } } };
    if (bare.resolvable && bare.pending && chosen.length && pendingAnswered(withChoice)) {
      const names = chosen.map((id) => {
        const card = findInstanceAnywhere(table, id)?.instance.card;
        return card?.originalName ?? cardDisplayName(card);
      });
      return {
        press: {
          type: 'resolveDilemma',
          dilemmaId: whole.dilemmaId,
          dilemma: whole.dilemma,
          changes: [],
          notes: [],
          actions: [],
          total: whole.total,
          chosen,
        },
        stops: true,
        preview: `Next: chooses ${names.join(', ')}`,
      };
    }
  }
  const all = [...applied, ...rest];
  const rolled = !!snapshot.picks;
  const targeted = new Set(all.flatMap((a) => (a.op ? a.ids : [])));
  const untargeted = snapshot.personnel.map((p) => p.id).filter((id) => !targeted.has(id));
  const end: Partial<ResolveDilemmaAction> = {
    ...(whole.move ? { move: whole.move } : {}),
    ...(whole.fetchedId ? { fetchedId: whole.fetchedId } : {}),
    ...(whole.restToPile ? { restToPile: whole.restToPile } : {}),
    ...(whole.overcome ? { overcome: whole.overcome, ...(whole.restUnder ? { restUnder: whole.restUnder } : {}) } : {}),
    ...(whole.prevented ? { prevented: whole.prevented } : {}),
    ...(whole.returned ? { returned: whole.returned } : {}),
  };
  const fresh = applied.length === 0;
  // The personnel an exchange brings in (#3310), the player's optional choice: a press that stops before the end records
  // them on the snapshot, so the next press exchanges the same ones.
  const exchanged = snapshot.chosen ? [] : rest.flatMap((a) => (a.op === 'joinFromShip' ? a.ids : []));
  const partOf = (at: TableState, part: PileAction[], first: boolean, last: boolean): ResolveDilemmaAction => {
    const r = reconcile(part, { where: (id) => resolveWhereOf(at, id), snapshotIds: first ? untargeted : [] });
    return {
      type: 'resolveDilemma',
      dilemmaId: whole.dilemmaId,
      dilemma: whole.dilemma,
      changes: r.changes,
      notes: resolveNotesOf(at, r.done, r.byTable),
      ...(rolled ? { steps: stepsOf(part) } : {}),
      ...(first && whole.modifiers ? { modifiers: whole.modifiers } : {}),
      ...(first && whole.modifiersClause ? { modifiersClause: whole.modifiersClause } : {}),
      ...(first && whole.consumed ? { consumed: whole.consumed } : {}),
      ...(first && exchanged.length ? { chosen: exchanged } : {}),
      ...(last ? end : {}),
      actions: part,
      total: whole.total,
    };
  };
  let at = table;
  let stop = -1;
  for (let i = 0; i < rest.length - 1 && stop === -1; i++) {
    at = tableReducer(at, partOf(at, [rest[i]], fresh && i === 0, false));
    if (offeredAt(at) || pendingAnswered(at)) stop = i;
  }
  const answered = pendingAnswered(table);
  if (stop === -1 && fresh && !answered) return { press: whole, stops: false, preview: resolve.preview };
  const stops = stop !== -1;
  const pressed = rest.slice(0, stops ? stop + 1 : rest.length);
  const press = partOf(table, pressed, fresh, !stops);
  const mission = table.missions[table.attempt!.missionIndex]?.mission;
  // The pile's name of a personnel, as the full preview names it.
  const nameOf = (id: string) => {
    const card = findInstanceAnywhere(table, id)?.instance.card;
    return card?.originalName ?? cardDisplayName(card);
  };
  const missionName = mission ? cardDisplayName(mission.card) : 'the mission';
  // The answered action is named (#2076), whatever the roll: the response is about those personnel.
  const words = answered
    ? [
        pileActionsText(pressed.slice(0, 1), nameOf, false, missionName),
        ...(pressed.length > 1 ? [pileActionsText(pressed.slice(1), nameOf, rolled, missionName)] : []),
      ].join('; ')
    : pileActionsText(pressed, nameOf, rolled, missionName);
  const consume = press.consumed ? consumeOf(table) : null;
  const consumed = consume ? consumeText(table, consume) : '';
  return { press, stops, preview: `Next: ${[consumed, words, press.modifiersClause].filter(Boolean).join('; ')}` };
}

/**
 * The pending action of the revealed dilemma (#2076): the next action of its list after the reveal snapshot's progress,
 * with its index, while the dilemma is unresolved and that action has personnel to apply to; null otherwise. Derived
 * from the table, never stored. A Resolve that waits for the player's choice has no list, so no pending action.
 */
export function pendingDilemmaActionOf(table: TableState, prevented: string | null = null): { index: number; action: PileAction } | null {
  const snapshot = table.attempt?.revealSnapshot;
  if (!snapshot || snapshot.resolved || !resolvableSnapshot(table, snapshot.dilemmaId)) return null;
  const { resolve, actions } = botResolveWithActionsOf(table, snapshot, [], prevented);
  if (!resolve.resolvable || resolve.pending || !actions) return null;
  const index = snapshot.applied?.length ?? 0;
  const action = actions[index];
  return action?.op && action.ids.length ? { index, action } : null;
}

/**
 * The index of the pending overcome of the revealed dilemma (#2170, part C of #2087): the next action of its list after
 * the snapshot's progress, when that action is its `overcome`, beneath the mission (4.a); null otherwise. A dilemma
 * overcome over the spend (#1760) is overcome with the rest of the stack, not by its own 4.a, and gives none. The
 * "When … about to be overcome" responses answer it (`aboutToOvercomeEventOf`).
 */
export function pendingOvercomeIndexOf(table: TableState, prevented: string | null = null): number | null {
  const snapshot = table.attempt?.revealSnapshot;
  if (!snapshot || snapshot.resolved || !resolvableSnapshot(table, snapshot.dilemmaId)) return null;
  const { resolve, actions } = botResolveWithActionsOf(table, snapshot, [], prevented);
  if (!resolve.resolvable || resolve.pending || resolve.overcome || !actions) return null;
  const index = snapshot.applied?.length ?? 0;
  return actions[index]?.kind === 'overcome' ? index : null;
}

/**
 * The index of the pending return of the revealed dilemma to the dilemma pile (#2491): the next action of its list after
 * the snapshot's progress, when that action is its own `return`; null otherwise. A dilemma a `returnRevealedDilemma` row
 * returns at its reveal (#1789, `returned`) was never faced, and gives none. A return that ends the stack (`endsStack`)
 * takes the rest of the stack with it, which a place of the dilemma alone would leave behind: it gives none either. The
 * "When … about to be returned" responses answer it (`aboutToReturnEventOf`).
 */
export function pendingReturnIndexOf(table: TableState, prevented: string | null = null): number | null {
  const snapshot = table.attempt?.revealSnapshot;
  if (!snapshot || snapshot.resolved || !resolvableSnapshot(table, snapshot.dilemmaId)) return null;
  const { resolve, actions } = botResolveWithActionsOf(table, snapshot, [], prevented);
  if (!resolve.resolvable || resolve.pending || resolve.returned || !actions) return null;
  const index = snapshot.applied?.length ?? 0;
  const action = actions[index];
  return action?.kind === 'return' && !action.endsStack ? index : null;
}

// The prompt by Done on the attempt strip (#1600), or null: in a bot game's `'face'`, once the last
// revealed dilemma is resolved, "No one left" when the attempting row holds no unstopped personnel and the
// stack still holds cards, or "Stack overcome" when that dilemma was overcome over the spend with the rest
// of the stack (#1760). Derived from the table, so a reload, an undo and a stop by hand agree. Done keeps
// its action.
export function attemptDonePromptText(table: TableState): string | null {
  const attempt = table.attempt;
  if (!attempt || attempt.botDraw === undefined || attempt.phase !== 'face') return null;
  if (attempt.revealSnapshot?.resolved && attempt.revealSnapshot.overcome) return 'Stack overcome';
  if (!attempt.revealSnapshot?.resolved || table.dilemmaStack.length === 0) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return row.some((c) => c.card?.type === 'personnel' && !c.stopped) ? null : 'No one left';
}

// Attempt done on a mission that is not completed fails the attempt (#2195, 5.c), and the fail stops the remaining
// personnel. The page asks this first when the fail would stop someone; the player completes the mission first with
// the existing control. With no one left, the fail stops no one and Done asks nothing.
export const ATTEMPT_FAIL_CONFIRM = 'Fail the attempt? Remaining personnel are stopped.';
export function attemptDoneFailsWithStop(table: TableState): boolean {
  const attempt = table.attempt;
  // A failing attempt (#2196) was confirmed at its first Attempt done.
  if (!attempt || attempt.failing || table.missions[attempt.missionIndex]?.completed) return false;
  return (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []).some((c) => c.card?.type === 'personnel' && !c.stopped);
}

// Whether the attempt strip points to Done (`attemptDonePromptText`).
export const attemptDonePrompt = (table: TableState): boolean => attemptDonePromptText(table) !== null;

// The table card a fetch takes (#1600): the first card titled `title`, matched as the registry matches
// a name, in the dilemma pile (Vault of Tomorrow) or beneath any mission slot (Talosian Trial).
export function fetchedCardOf(table: TableState, title: string, from: 'botPile' | 'underMissions') {
  const cards = from === 'botPile' ? table.dilemmaPile : table.missions.flatMap((m) => m.underMission);
  return cards.find((c) => !!c.card?.originalName && pileTitleOf(c.card.originalName) === title);
}

// The line of the modifiers of a bot attempt in `'face'` (#1598), "Abilities off \u00b7 Navigation
// blocked", or '' when none is active, or for any other attempt. Names come from the cards on the table.
export function attemptModifiersText(table: TableState): string {
  const attempt = table.attempt;
  if (!attempt || attempt.botDraw === undefined || attempt.phase !== 'face') return '';
  return modifiersText(attempt.modifiers, (id) => {
    const card = findInstanceAnywhere(table, id)?.instance.card;
    return card ? cardDisplayName(card) : 'A personnel';
  });
}

// The roll at the reveal (#1594, #1628): for a revealed top card whose own play selects at random, the
// card ids each random select of its play picks, rolled with `rand` from the group of the table's reveal
// snapshot. Undefined when the snapshot is not for the top card, or for a title with no such select. The page rolls it before the `flip` that takes the snapshot (`withShuffleOrders`), and a restore
// for the fresh snapshot it takes, never at render.
// `keep` (#2524): the old roll, which the selects of the dilemma's own text take again, so only the opponent's choice
// made random rolls.
export function revealPicksOf(table: TableState, rand: Rand, keep?: ReadonlyArray<ReadonlyArray<string>>): string[][] | undefined {
  const snapshot = table.attempt?.revealSnapshot;
  const play = snapshot && revealedPlayOf(table, snapshot);
  if (!snapshot || !play || play.top.id !== snapshot.dilemmaId) return undefined;
  return pileRevealPicksOf(play.top.card, play.attempt, {
    personnelIds: play.personnelIds,
    revealed: play.revealed,
    rest: play.rest,
    rand,
    ...(keep ? { keep } : {}),
  });
}

/**
 * The opponent's choices of the player's personnel that the revealed dilemma has still to make (#2524,
 * `pileBotChoicesOf`), each with its count and its pool as card ids: none once its Resolve applied the actions the
 * choice feeds, for a resolved dilemma, or when the reveal snapshot is not for it. A game by hand has no snapshot and
 * none. Derived from the table, never stored.
 */
export function pendingBotChoicesOf(table: TableState): { count: number; pool: string[] }[] {
  const snapshot = table.attempt?.revealSnapshot;
  if (!snapshot || snapshot.resolved || !resolvableSnapshot(table, snapshot.dilemmaId)) return [];
  const play = revealedPlayOf(table, snapshot);
  if (!play || play.top.id !== snapshot.dilemmaId) return [];
  return pileBotChoicesOf(play.top.card, play.attempt, {
    personnelIds: play.personnelIds,
    snapshotIds: snapshot.personnel.map((p) => p.id),
    where: (id) => resolveWhereOf(table, id),
    revealed: play.revealed,
    rest: play.rest,
    ...(snapshot.picks ? { revealPicks: snapshot.picks } : {}),
    ...(snapshot.applied?.length ? { applied: snapshot.applied } : {}),
    ...(snapshot.preventedActions?.length ? { prevented: snapshot.preventedActions } : {}),
  });
}

/**
 * Whether the revealed dilemma has a random selection of personnel still to make (#2690, `pileRandomSelectsOf`), before
 * its first action: false once its Resolve applied one, for a resolved dilemma, or when the reveal snapshot is not for
 * it. Lying in Wait's "When a personnel is about to be randomly selected by a dilemma" reads it. Derived, never stored.
 */
export function pendingRandomSelectionOf(table: TableState): boolean {
  const snapshot = table.attempt?.revealSnapshot;
  if (!snapshot || snapshot.resolved || snapshot.applied?.length || !resolvableSnapshot(table, snapshot.dilemmaId)) return false;
  const play = revealedPlayOf(table, snapshot);
  if (!play || play.top.id !== snapshot.dilemmaId) return false;
  return pileRandomSelectsOf(play.top.card, play.attempt, {
    personnelIds: play.personnelIds,
    snapshotIds: snapshot.personnel.map((p) => p.id),
    where: (id) => resolveWhereOf(table, id),
    revealed: play.revealed,
    rest: play.rest,
    ...(snapshot.picks ? { revealPicks: snapshot.picks } : {}),
  });
}

/**
 * The stops of the placed dilemmas' `dilemma.aboutToFace` hooks before the revealed top card is faced (#2185, step
 * 3.g), rolled with `rand` (`pileFaceHooksOf`): those on the mission and those on the attempting ship (#2187). `table` is the table
 * the reveal's `flip` leaves, with its snapshot and no roll yet. None when the snapshot is not for the top card, or
 * when `prevented` names the card that prevents the whole dilemma (3.d), which is then never faced. The page rolls it
 * before the `flip`, which applies the stops before it takes the snapshot; never at render.
 */
export function faceHooksOf(table: TableState, rand: Rand, prevented: string | null = null): FaceHookStop[] {
  const snapshot = table.attempt?.revealSnapshot;
  const play = snapshot && revealedPlayOf(table, snapshot);
  if (
    prevented ||
    !snapshot ||
    !play ||
    play.top.id !== snapshot.dilemmaId ||
    !(play.attempt.table.onMission?.length || play.attempt.table.onShip?.length)
  )
    return [];
  return pileFaceHooksOf(play.top.card, play.attempt, {
    personnelIds: play.personnelIds,
    revealed: play.revealed,
    rest: play.rest,
    rand,
  }).filter((h) => h.ids.every(Boolean));
}

const NO_OWN_GAINS: OwnGains = { gains: false };

// A personnel's row with its Integrity, Cunning and Strength on the table (#1665), the attribute
// models of #1664 added to the printed values; the row as it is for any card that is not a personnel. The attribute models read the `TableState` and its instance.
// The skills the cards on the table give it (#1836), `skillsGainedOf`, and the skills an ability made it gain for a
// time (#1958), `timedSkillsOf`, follow its printed skills, so the bot counts a skill it gains as one more level. They
// are not listed skills: `listedSkills` keeps the printed ones, for the pile's first skill.
// The personnel's own gains, its `selfGain` rows, stay out of the row (#2110): the bot counts each of them itself, from
// the rows (`personnelGainsOf`), once, and settles the partner gains again before each dilemma (#1357).
// `read` is the reader of `table`, which the caller builds once for its whole group (#3096): one per personnel made the
// bot's label rebuild the table view for every card.
function personnelRowOnTable(
  table: TableState,
  read: TableRead,
  card: CardInstance | undefined,
  row: CardInstance['card'],
): CardInstance['card'] {
  if (!card || row?.type !== 'personnel') return row;
  const { view } = read;
  const target = modifierCardOf(card);
  const gained = [...skillsGainedOf(view, target, NO_OWN_GAINS), ...timedSkillsOf(view, card.id)];
  const printed = String(row.skills ?? '').trim();
  // A personnel that lost all of its skills for a time (#2399, Stricken Dumb) has none, printed or gained, save every
  // level of each its losses keep (#3273, Forra Gegen's "except Honor").
  const keptOnly = timedSkillsKeptOf(view, card.id);
  // A skill it lost by name for a time (#2610, Reconfigure) is gone at every level, printed and gained, listed or not.
  const named = timedLostSkillsOf(view, card.id);
  // A number of levels it lost for a time (#2984, Chang Gorkon's Chief of Staff's "lose 2 Treachery"), one each.
  const reduced = timedReducedSkillsOf(view, card.id);
  const kept = (text: string) =>
    named.length || reduced.length || keptOnly
      ? withoutReducedLevels(
          skillLevelsOf(text).filter((k) => !named.includes(k) && (!keptOnly || keptOnly.includes(k))),
          reduced,
        ).join(' ')
      : text;
  const skills =
    keptOnly || gained.length || named.length || reduced.length
      ? { skills: kept([printed, ...gained].filter(Boolean).join(' ')), listedSkills: kept(printed) }
      : {};
  const attributes = Object.fromEntries(PERSONNEL_QUANTITIES.map((q) => [q, attributeOf(view, target, q, NO_OWN_GAINS)]));
  // The gains of the core's events to each attempting personnel (#2565) join its own, so the bot
  // checks their mission and table conditions as it checks an own gain's.
  const coreGains = coreAttemptGainsOf(table.core.flatMap((c) => (c.card ? [c.card] : [])));
  // The gains of the ship it is aboard to its crew (#2967), while the ship is unstopped: a stopped ship's crew
  // attempts nothing (Order – Attempt a Mission, p. 11: "your unstopped ships"), and a personnel off the ship gets none.
  const ship = view.missions.flatMap((m) => m.ships).find((s) => s.crew.some((c) => c.id === card.id));
  const viewCard = ship?.crew.find((c) => c.id === card.id);
  const shipGains = ship && viewCard && ship.row && !ship.stopped ? shipCrewGainsOf(ship.row, viewCard) : [];
  // The gains of each equipment present (#2972): in its away team or the crew of its ship ("Other Important Rules" ›
  // Present, p. 13). And the gains of each unstopped personnel the player commands to it (#2972), from outside its
  // group: a source of its group gives its gain as a grant the group step settles (`partnerGroupOf`), and a stopped
  // source's game text cannot be used (Glossary › stopped, p. 20).
  const placed = view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)]);
  const self = placed.find((c) => c.id === card.id);
  const presentGains = self
    ? placed.flatMap((c) => {
        const present = c.missionIndex === self.missionIndex && c.shipId === self.shipId;
        if (c.type === 'equipment') return present ? presentEquipmentGainsOf(c.row, self) : [];
        return c.type === 'personnel' && !present && !c.stopped ? commandedGainsOf(c.row, self) : [];
      })
    : [];
  const added = [...coreGains, ...shipGains, ...presentGains];
  return { ...row, ...attributes, ...skills, ...(added.length ? { gains: [...personnelGainsOf(row), ...added] } : {}) };
}

// A personnel's row with the species a timed change made it become (#2945, Juliana Tainer Unknowing Automaton's "become
// a species of your choice until the end of that dilemma"), as Leap of Faith's protection is read: the species replaces the printed one, so the bot's species tests read it alone.
const withTimedSpecies = (row: CardInstance['card'], species: string | undefined): CardInstance['card'] =>
  row && species !== undefined ? { ...row, species } : row;

// A personnel's row marked aboard the ship it is the Commander of (#2973, `commandsItsShip`), when its group attempts
// aboard that ship: the bot reads the own gains, and a partner test of the crew reads the mark. An away team is aboard no ship, so none of it is marked.
const withShipCommand = (row: CardInstance['card'], ship: ViewTableCard | undefined): CardInstance['card'] =>
  ship && row?.type === 'personnel' && isCommanderOf(String(row.keywords ?? ''), viewCardTitleOf(ship))
    ? { ...row, commandsItsShip: true }
    : row;

// A ship's row with its Range, Weapons and Shields on the table (#1665).
function shipRowOnTable(read: TableRead, ship: CardInstance | undefined, row: CardInstance['card']): CardInstance['card'] {
  if (!ship || !row) return row;
  return {
    ...row,
    range: shipRangeOf(read, ship),
    ...shipAttributesOf(read, ship),
  };
}

// The attempted mission's row with its requirements as the cards in play change them (#1828, Crescent
// Nebula), so the bot's search, label and Resolve read them. The printed row when nothing changes them.
// `attempting` holds the rows of the unstopped attempting personnel: an attempt by personnel of the affiliation
// a mission names replaces its requirements first (#1909, Gelyan Moon, Rura Penthe), and one by personnel of any
// affiliation the mission does not allow (#2861, Ligon II). Its points are the current ones (#2926, Bilana System), which
// a gain "attempting a mission worth 40 or more points" and a dilemma's cost (Old Differences) read.
function missionRowOnTable(
  view: TableView,
  missionIndex: number,
  attempting: readonly AttemptingPersonnel[],
): CardInstance['card'] | undefined {
  const mission = view.missions[missionIndex];
  const printed = mission?.card?.row;
  if (!printed) return printed;
  const card = mission.points === (Number(printed.points) || 0) ? printed : { ...printed, points: String(mission.points) };
  const added = addedRequirements(
    view.missions.map((m) => m.card?.row),
    view.core,
  )[missionIndex];
  const replaced = replacedRequirementsOf(card, attempting) ?? String(card.skills ?? '');
  // The reductions of its attribute requirements (#2928, Norcadia Prime): the number after each `>`, floored at 0, after
  // the Replace step (Glossary › modifications, p. 18: "2) Replace … 3) Modify … 5) Zero").
  // The raises of the dilemmas on it (#3190, Insurrection's `raisesRequirements`; #3267, Crossroads' per icon), read from the cards that lie there, so
  // the raise ends when the card leaves. "Under 32" reads the printed number, and the raise comes before the reduction
  // and its floor (the owner's ruling on #3190). Some rows of the card data write the `>` as `&gt;` (Angel I Track
  // Survivors), which `parseRequirementBranches` decodes, so both read.
  const raises = mission.placedOn.flatMap((c) => {
    const raise = c.row?.originalName ? modelOf(pileTitleOf(String(c.row.originalName)))?.raisesRequirements : undefined;
    return raise ? [raise] : [];
  });
  const reduction = requirementAttributesReductionOf(view, mission);
  const skills =
    reduction || raises.length
      ? replaced.replace(/(?:>|&gt;)\s*(\d+)/g, (_, n: string) => {
          const raised = Number(n) + requirementRaiseOf(raises, mission.points, Number(n), affiliationIconsOf(card.affiliation));
          return `>${Math.max(0, raised - reduction)}`;
        })
      : replaced;
  return added.length || skills !== String(card.skills ?? '') ? { ...card, skills: requirementTextWith(skills, added) } : card;
}

// The attempting row of the view, as `attemptingCards` reads the table: the away team at a planet
// mission with no ship, the ship's crew at a space mission, and nothing otherwise.
function attemptingViewCards(mission: ViewMission | undefined, shipId?: string): ViewTableCard[] {
  if (!mission) return [];
  if (shipId === undefined) return mission.type === 'p' ? mission.awayTeam : [];
  return mission.type === 's' ? (mission.ships.find((s) => s.id === shipId)?.crew ?? []) : [];
}

// The titles of the dilemmas with the keyword Consume among the bot's cards (#2824): the pile, the drawn ones and the stack,
// the revealed one too. "A non-Consume dilemma" is each other one.
const consumeTitlesOf = (table: TableState): string[] => [
  ...new Set(
    [...table.dilemmaPile, ...table.dilemmaHand, ...table.dilemmaStack]
      .filter((c) => isConsume(c.card))
      .map((c) => pileTitleOf(String(c.card!.originalName))),
  ),
];

// What `pileAttemptOf` reads of the table for an attempt at `missionIndex` with `shipId` (#1508): the
// bot's stack as the attempt starts, and the label of each dilemma the player faces (#1519). The
// attempting personnel and ship carry their attributes on the table (#1665), so the card text adds
// to the printed value before the dilemmas' modifiers.
// A projection of the table view (#1879): every table fact comes from `tableViewOf`, built once.
// `completions`, the missions completed this game (#2964, `gameCompletionsOf` of the log), for a start the attempt does
// not hold yet; an attempt in progress holds its own.
export function pileTableInputOf(table: TableState, missionIndex: number, shipId?: string, completions?: number[]): PileTableInput {
  // The bot builds its stack before the attempt is on the table, so the view gets the attempt here (#2926): Bilana System's
  // "While your personnel are attempting this mission" holds as the bot chooses, as it holds when the dilemmas are faced.
  // Its `began` (#2927) is the count the start will record, so System J-25's "involving ten or more personnel" holds too,
  // and its `beganBeneath` (#2928), so Terra Nova's "for each dilemma beneath your missions" does.
  const began = (attemptingCards(table, missionIndex, shipId) ?? []).filter((c) => c.card?.type === 'personnel' && !c.stopped).length;
  const completed = table.attempt?.completions ?? completions;
  const withAttempt: TableViewInput = table.attempt
    ? table
    : { ...table, attempt: { missionIndex, ...(shipId ? { shipId } : {}), began, beganBeneath: dilemmasBeneathMissionsOf(table) } };
  const view: TableView = {
    ...tableViewOfInput(withAttempt),
    ...(completed?.length ? { completions: completed } : {}),
  };
  const consumeTitles = consumeTitlesOf(table);
  const mission = view.missions[missionIndex];
  const ship = mission?.ships.find((s) => s.id === shipId);
  // The reader of the table as it stands, built once for the group and its ship, with the attempt, so a Hand Weapon used
  // as if in combat while a personnel attempts (#3272) counts in the rows the bot chooses its stack by.
  const read = tableReadOf(withAttempt);
  // The instances the attribute models read, by id.
  const instances = attemptingCards(table, missionIndex, shipId) ?? [];
  const instanceOf = (id: string) => instances.find((c) => c.id === id);
  const shipInstance = ship ? table.missions[missionIndex]?.ships.find((s) => s.id === ship.id) : undefined;
  const attempting = attemptingViewCards(mission, shipId).filter((c) => c.type === 'personnel' && !c.stopped);
  const botCommanded = (table.botCommanded ?? []).filter((c) => ownerOf(c) !== 'bot').map((c) => c.card);
  // The bot's captives (#3189): the player's personnel in the bot's brig. A card the bot owns there is no captive of its.
  const botBrig = (table.botBrig ?? []).filter((c) => ownerOf(c) === 'player').map((c) => ({ card: c.card, id: c.id }));
  // At a planet attempt (#3310), the unstopped personnel aboard the ships at the mission, whom Alice in Wonderland may
  // exchange for its selection. A space attempt's group is a crew itself.
  const aboardShips = shipId
    ? []
    : (mission?.ships ?? [])
        .map((s) => ({
          id: s.id,
          name: String(s.row?.originalName ?? ''),
          crew: s.crew.filter((c) => c.type === 'personnel' && !c.stopped).map((c) => ({ card: c.row, id: c.id })),
        }))
        .filter((s) => s.crew.length);
  return {
    cards: attemptingViewCards(mission, shipId).map((c) => ({
      id: c.id,
      card: withShipCommand(withTimedSpecies(personnelRowOnTable(table, read, instanceOf(c.id), c.row), timedSpeciesOf(view, c.id)), ship),
      stopped: c.stopped,
      ...(c.notOwned ? { notOwned: true as const } : {}),
      // Leap of Faith (#2685): "he or she cannot be stopped by dilemmas until the end of this turn"; or a standing
      // protection of the card's own (#2920, Mullibok Gnarled and Battered Old Tree).
      ...(cannotBeStoppedByDilemmasOf(view, c) ? { cannotBeStopped: true as const } : {}),
      // George Primmin Starfleet Security (#2869): "cannot be killed or stopped by dilemmas until the end of turn".
      ...(cannotBeKilledByDilemmasOf(view, c) ? { cannotBeKilled: true as const } : {}),
      ...(c.named ? { named: c.named } : {}),
    })),
    mission: missionRowOnTable(
      view,
      missionIndex,
      attempting.map((c) => c.row),
    ),
    ship: ship && shipRowOnTable(read, shipInstance, ship.row),
    placedOn: (mission?.placedOn ?? []).map((c) => c.row),
    // The cards on the attempting ship (#2187): the bot's dilemmas there act on the group aboard (Quantum Filament).
    ...(ship?.placedOn.length ? { placedOnShip: ship.placedOn.map((c) => c.row) } : {}),
    returnedHere: returnedNamesAt(mission),
    underMission: (mission?.underMission ?? []).map((c) => c.row),
    missions: view.missions.map((m, i) => ({
      mission: m.card?.row,
      completed: table.missions[i].completed,
      under: m.underMission.map((c) => c.row),
    })),
    hand: view.hand.map((c) => c.row),
    discard: view.discard.map((c) => c.row),
    turn: view.turn,
    score: view.score,
    facts: tableFactsOf(view),
    core: view.core.map((c) => c.row),
    commanded: commandedViewCards(view).map((c) => c.row),
    shipsAtMission: (mission?.ships ?? []).map((s) => ({ staffed: s.crew.some((c) => c.type === 'personnel') })),
    drawDeck: view.drawDeck.map((c) => c.row),
    // The bot's pile as it stands (#1552): in a bot game the drawn dilemmas the bot left out of the
    // stack are already at its bottom (#1299). Vault of Tomorrow names the dilemma it takes from it.
    dilemmaPile: view.dilemmaPile.map((c) => c.row),
    ...(consumeTitles.length ? { consumeTitles } : {}),
    // The bot deck's affiliations (#1520); absent for the Chula pile.
    ...(view.botPile?.affiliations ? { botAffiliations: view.botPile.affiliations } : {}),
    // The bot deck's missions and Song cards (#1846): absent for the Chula pile and a save from before.
    ...(view.botPile?.missions ? { botMissions: view.botPile.missions } : {}),
    ...(view.botPile?.songCards ? { botSongCards: view.botPile.songCards } : {}),
    // The cards the bot commands but does not own (#2460), read beside the view, which does not show the bot's hidden zone.
    ...(botCommanded.length ? { botCommanded } : {}),
    ...(botBrig.length ? { botBrig } : {}),
    ...(aboardShips.length ? { aboardShips } : {}),
  };
}

/**
 * The default cover of the completion of the mission at `missionIndex` (#2262): the personnel involved
 * (`involvedPersonnel`), each with its skills on the table, gains included, as the bot's pile attempt reads them, and
 * the mission's requirements as the cards in play change them. The cover is `coverOf`'s, the one `PlayState.skillUsers`
 * takes, over the first branch the involved personnel meet, or the first branch when none is met: the player marks a
 * completion by hand. No requirement the bot can read, or no one involved: no users.
 */
export function defaultCoverOf(table: TableState, missionIndex: number): { usedSkills: SkillUse[]; branch?: number } {
  return coverChoiceOf(table, missionIndex)?.cover ?? { usedSkills: [] };
}

/** What the cover step of a completion reads (#2269): the requirement's branches, the involved personnel's skills, the default cover. */
export interface CoverChoice {
  branches: RequirementBranch[];
  /** Each involved personnel the bot's attempt reads, with its skill levels by `BOT_SKILLS` index, gains included. */
  personnel: { id: string; skills: number[] }[];
  cover: { usedSkills: SkillUse[]; branch?: number };
  /** A dilemma on the mission limits each personnel to one skill (#2263, the model's `oneSkillEach`: Urgency). */
  oneSkillEach?: true;
}

// The skills subtracted from the requirements of the mission at `missionIndex` in the attempt in progress there (#2672),
// as `BOT_SKILLS` indexes, one per use: the `subtract` of each timed change keyed to its mission card. None outside
// that attempt, so a new attempt reads the requirements as the cards in play change them again.
function requirementSubtractionsOf(table: TableState, missionIndex: number): number[] {
  const missionId = table.missions[missionIndex]?.mission?.id;
  if (table.attempt?.missionIndex !== missionIndex || missionId === undefined) return [];
  return (table.attempt.timed ?? []).flatMap((t) => {
    const r = t.targetId === missionId ? t.requirement : undefined;
    const i = r && 'subtract' in r ? BOT_SKILLS.indexOf(r.subtract.toLowerCase()) : -1;
    return i === -1 ? [] : [i];
  });
}

// "Subtract a skill" (#2672): "When a skill is lost (subtracted), only one level of that skill is lost." (Rulebook v4,
// Glossary › skills, p. 19). One level of each subtracted skill goes from every branch that names it, and a branch that
// does not name it is left as it is: the rulebook says nothing of "or" requirements, so this reading is the table's.
const withSubtractions = (branches: RequirementBranch[], skills: number[]): RequirementBranch[] =>
  skills.length
    ? branches.map((b) => ({ ...b, skills: b.skills.map((n, i) => Math.max(0, n - skills.filter((k) => k === i).length)) }))
    : branches;

/**
 * The skills the requirements of the attempted mission name (#2672), as the cards in play and the subtractions of this
 * attempt leave them (`coverChoiceOf`), each once, spelled as `SKILLS` spells them: what "subtract a skill from those
 * requirements" may pick. None with no attempt, or no requirement the bot can read.
 */
export function requirementSubtractOptionsOf(table: TableState): string[] {
  const missionIndex = table.attempt?.missionIndex;
  const choice = missionIndex === undefined ? null : coverChoiceOf(table, missionIndex);
  return BOT_SKILLS.flatMap((_, i) => (choice?.branches.some((b) => b.skills[i] > 0) ? [SKILLS[i]] : []));
}

/**
 * The skills the requirements of the attempted mission name (#2954), over every branch, as the cards in play change them
 * (`missionRowOnTable`), each once, spelled as `SKILLS` spells them: Wixiban Old Friend's "he gains one level of each
 * skill in that mission's requirements". None with no attempt, or no requirement the bot can read.
 */
export function attemptedMissionRequirementSkillsOf(table: TableState): string[] {
  const attempt = table.attempt;
  if (!attempt) return [];
  const text = String(pileTableInputOf(table, attempt.missionIndex, attempt.shipId).mission?.skills ?? '');
  const branches = parseRequirementBranches(text) ?? [];
  return BOT_SKILLS.flatMap((_, i) => (branches.some((b) => b.skills[i] > 0) ? [SKILLS[i]] : []));
}

/**
 * `changes` with the printed span of the attempted mission added to each quantity of `quantities` (#2954, Wixiban Old
 * Friend's "add the span of that mission to his Cunning"), none of them 0. As it was with no attempt or no quantity.
 */
export function withAttemptedMissionSpan(
  changes: Partial<Record<AmountQuantity, number>>,
  quantities: readonly AmountQuantity[] | undefined,
  table: TableState,
): Partial<Record<AmountQuantity, number>> {
  const span = table.attempt && quantities?.length ? (tableViewOf(table).missions[table.attempt.missionIndex]?.span ?? 0) : 0;
  if (!span || !quantities) return changes;
  const out = { ...changes };
  for (const q of quantities) out[q] = (out[q] ?? 0) + span;
  return Object.fromEntries(Object.entries(out).filter(([, n]) => n !== 0));
}

/** The `CoverChoice` of the completion at `missionIndex`, or null with no requirement the bot can read or no one involved. */
export function coverChoiceOf(table: TableState, missionIndex: number): CoverChoice | null {
  const involved = involvedPersonnel(table, missionIndex);
  if (!involved.length) return null;
  const view = tableViewOf(table);
  const shipId = table.attempt?.missionIndex === missionIndex ? table.attempt.shipId : undefined;
  const live = pileTableInputOf(table, missionIndex, shipId);
  const read = tableReadOf(table);
  const input: PileTableInput = {
    ...live,
    // The equipment of the row stays, which a counted gain of the equipment present reads (#2965).
    cards: [
      ...involved.map((c) => ({ id: c.id, card: personnelRowOnTable(table, read, c, personnelRowInPlay(c, table)) })),
      ...live.cards.filter((c) => c.card?.type === 'equipment'),
    ],
    mission: missionRowOnTable(
      view,
      missionIndex,
      involved.map((c) => inPlayRowOf(c) ?? {}),
    ),
  };
  const { attempt, random, personnelIds } = pileAttemptOf(input);
  const branches = withSubtractions(attempt.requirements, requirementSubtractionsOf(table, missionIndex));
  if (random || !branches.length) return null;
  const profiles = attempt.personnel.map((p) => requirementProfileOf(p));
  const skills = BOT_SKILLS.map((_, i) => profiles.reduce((t, p) => t + p.skills[i], 0));
  const everyone = profiles.map((_, k) => k);
  const meets = groupAttributeMeetsOf(attempt.personnel) ?? [];
  const attrs = [0, 1, 2].map((a) =>
    attributeMeeting(
      a,
      profiles.reduce((t, p) => t + p.attrs[a], 0),
      meets,
      everyone,
      (k, by) => profiles[k].attrs[by],
    ),
  );
  // A dilemma placed on the mission that limits each personnel to one skill (#2263): the default cover respects it.
  const oneSkillEach = (attempt.table.onMission ?? []).some((title) => modelOf(title)?.oneSkillEach);
  const options: CoverOptions = oneSkillEach ? { oneSkillEach } : {};
  const pool = everyone;
  const level = (k: number, i: number) => profiles[k].skills[i];
  const met = (oneSkillEach ? metBranchCovered(branches, attrs, pool, level, options) : metBranch(branches, skills, attrs)) ?? branches[0];
  const uses = coverOf(met, pool, level, options);
  const usedSkills = uses.flatMap((u) => {
    const id = personnelIds[u.k];
    return id === undefined ? [] : [{ id, skills: u.skills.map(skillName) }];
  });
  return {
    branches,
    personnel: profiles.flatMap((p, k) => {
      const id = personnelIds[k];
      return id === undefined ? [] : [{ id, skills: [...p.skills] }];
    }),
    cover: { usedSkills, ...(branches.length > 1 ? { branch: branches.indexOf(met) } : {}) },
    ...(oneSkillEach ? { oneSkillEach: true as const } : {}),
  };
}

// What the dilemma bot's table conditions read of the table as a bot attempt starts (#1352): `tableFactsOf`, the
// keyword changes in force (#2111). A projection of the table view (#1879).
export function botTableFactsOf(table: TableState): BotTableFacts {
  return tableFactsOf(tableViewOf(table));
}

// A destination of the attempt row's Move to… list (#1341): the `move` a tap dispatches for each
// selected card, the label, and a key for the entry's `data-testid`.
export interface AttemptMoveDestination {
  key: string;
  label: string;
  to: MoveTarget;
  position?: 'top' | 'bottom';
}

// The destinations of Move to… in the facing phase (#1341, #1370), in order: the six places of the
// bottom row, then the away team of each other mission slot whose mission is a planet mission or a
// headquarters (a space mission has no away team), then the crew of every ship of the player, in
// mission order and then ship-row order, the ships at the attempted mission too. Never the
// attempting ship, the row the cards are in, never the attempted mission's away team, and nothing
// under a mission. Empty with no attempt or outside `'face'`.
export function attemptMoveDestinations(table: TableState): AttemptMoveDestination[] {
  const { attempt } = table;
  if (!attempt || attempt.phase !== 'face') return [];
  const destinations: AttemptMoveDestination[] = [
    { key: 'hand', label: 'Hand', to: 'hand' },
    { key: 'drawDeck-top', label: 'Top of the draw deck', to: 'drawDeck', position: 'top' },
    { key: 'drawDeck-bottom', label: 'Bottom of the draw deck', to: 'drawDeck', position: 'bottom' },
    { key: 'discard', label: 'Discard', to: 'discard' },
    { key: 'core', label: 'Core', to: 'core' },
    { key: 'brig', label: 'Brig', to: 'brig' },
  ];
  table.missions.forEach((slot, missionIndex) => {
    const type = slot.mission?.card?.missiontype;
    if (missionIndex === attempt.missionIndex || !slot.mission || (type !== 'p' && type !== 'h')) return;
    destinations.push({
      key: `awayTeam-${missionIndex}`,
      label: `Away team at ${cardDisplayName(slot.mission.card)}`,
      to: { zone: 'missionPile', missionIndex, pile: 'awayTeam' },
    });
  });
  table.missions.forEach((slot) => {
    if (!slot.mission) return;
    const mission = cardDisplayName(slot.mission.card);
    for (const ship of slot.ships) {
      if (ship.id === attempt.shipId) continue;
      destinations.push({
        key: `crew-${ship.id}`,
        label: `Crew of ${cardDisplayName(ship.card)} at ${mission}`,
        to: { zone: 'crew', shipId: ship.id },
      });
    }
  });
  return destinations;
}

const unstoppedPersonnel = (cards: CardInstance[]): number => cards.filter((c) => c.card?.type === 'personnel' && !c.stopped).length;

// Whether the panel shows the Attempt button: no attempt in progress, a mission card of the right
// type that is not completed, and at least one unstopped personnel in the panel.
export function canAttempt(table: TableState, panel: AttemptPanel): boolean {
  if (table.attempt) return false;
  const found = attemptCards(table, panel);
  if (!found || table.missions[found.missionIndex].completed) return false;
  return unstoppedPersonnel(found.cards) > 0;
}

// The popup's two numbers, as they start: the unstopped personnel of the panel (equipment and
// stopped personnel left out), and the dilemmas under the mission. Null when the panel cannot attempt.
export function attemptDefaults(
  table: TableState,
  panel: AttemptPanel,
): { missionIndex: number; shipId?: string; personnel: number; subtract: number } | null {
  const found = attemptCards(table, panel);
  if (!found) return null;
  return {
    missionIndex: found.missionIndex,
    ...(panel.kind === 'crew' ? { shipId: panel.shipId } : {}),
    personnel: unstoppedPersonnel(found.cards),
    subtract: table.missions[found.missionIndex].underMission.length,
  };
}

// The changes of the attempted mission to the draw and the spend (#1759), read from the cards the
// panel involves: only its unstopped personnel count.
export function attemptMissionRulesOf(table: TableState, panel: AttemptPanel): AttemptMissionRules {
  const found = attemptCards(table, panel);
  if (!found) return { offers: [] };
  const slot = table.missions[found.missionIndex];
  const rules = attemptMissionRules(slot.mission?.card, found.cards, {
    underMission: slot.underMission,
    drawDeck: table.drawDeck,
    missions: table.missions.map((s) => s.mission?.card),
    core: table.core,
  });
  // Every dilemma on the table of a bot game is the bot's (#3191), so the core's dilemmas are the bot's.
  if (table.opponent !== 'bot') return rules;
  const dilemmas = table.core.flatMap((c) =>
    c.card?.type === 'dilemma' && c.card.originalName ? [{ id: c.id, name: c.card.originalName }] : [],
  );
  return dilemmas.length ? { ...rules, botCore: { dilemmas, pileSize: table.dilemmaPile.length } } : rules;
}

// The attempt of `/decks/practice?fixture=attempt` (#1169): the `startAttempt` that Start in the
// popup would dispatch, with its default numbers, for the crew of the ship the piles deal puts at
// Bilana System. `table` is the table `resetWithPiles` dealt. Null when that deal has no ship there.
export function fixtureAttempt(table: TableState, awayTeamSlot?: number): Extract<TableAction, { type: 'startAttempt' }> | null {
  if (awayTeamSlot !== undefined) {
    const defaults = attemptDefaults(table, { kind: 'awayTeam', missionIndex: awayTeamSlot });
    return defaults ? { type: 'startAttempt', ...defaults } : null;
  }
  const ship = table.missions[FIXTURE_SHIP_SLOT]?.ships[0];
  if (!ship) return null;
  const defaults = attemptDefaults(table, { kind: 'crew', shipId: ship.id });
  return defaults ? { type: 'startAttempt', ...defaults } : null;
}

// The dilemma stack of `/decks/practice?fixture=attempt` (#1170): the moves of the top
// `FIXTURE_DILEMMA_STACK` dilemmas of the pile into the stack, in pile order. They land face down,
// as the stack takes them. `resetWithPiles` deals no stack, since the stack holds cards only during
// an attempt, so the attempt fixture fills it once the attempt has started.
export function fixtureAttemptStack(table: TableState): Extract<TableAction, { type: 'move' }>[] {
  return table.dilemmaPile.slice(0, FIXTURE_DILEMMA_STACK).map((c) => ({ type: 'move', id: c.id, to: 'dilemmaStack' }));
}

// The bot attempt of `/decks/practice?fixture=bot-label` (#1519), on the `?fixture=bot` table with a
// Well-Prepared Defenses in the dilemma pile: the attempt at Bilana System with the bot's numbers, in
// the facing phase, with no search, and a stack of that dilemma, revealed, on top of the next
// `FIXTURE_DILEMMA_STACK - 1` dilemmas of the pile, face down. So the page opens on the bot's label.
// `?fixture=bot-resolve-noeffect` (#1589) deals the same with a Conflict of Interests, whose `unless`
// check the crew meets, so its Resolve reads "No effect". `?fixture=bot-resolve-choice` (#1593) deals the
// same with a Covert Extraction, where the player chooses the personnel to stop from the row selection,
// and `?fixture=bot-resolve-pattern` (#1594) with A Pattern of Lies, whose roll the reveal keeps.
// `?fixture=bot-resolve-becalmed` (#1628) reveals Becalmed, whose roll and check the preview names.
// `?fixture=bot-resolve-modifier` (#1598) reveals Accelerated Aging, with a Dead Weight right under it.
// `?fixture=bot-resolve-overcome` (#1760) attempts Stakoron Strait in place of Bilana System, with a spend
// of 4, and reveals Conflict of Interests, a dual dilemma of cost 4 that the mission raises past it.
// `?fixture=bot-resolve-prevent` (#1761) attempts Sigma Iotia II in place of Bilana System and reveals
// Well-Prepared Defenses, which the mission prevents and overcomes.
// `?fixture=bot-resolve-60s` (#1845) reveals Urgent Search, a dual dilemma of 60S whose label names an attribute.
// `?fixture=bot-resolve-jailbreak` (#1846) reveals Jailbreak, whose Resolve puts personnel on top of the draw deck,
// over a Distraction the bot cannot resolve (#2412).
// `?fixture=bot-resolve-return` (#2492) reveals Ostensible Malfunction, which returns to the pile, for Playing by the Rules.
// `?fixture=bot-consume` (#2485) reveals Frozen in Place, a Consume dilemma, at Moab IV with Debate Over Dinner on it.
export const FIXTURE_BOT_LABEL_DILEMMA = 'Well-Prepared Defenses';

// The dilemma each revealing bot fixture adds to the bot's pile and reveals, by title and collector's info.
// `next`: a second dilemma it adds, face down right under the revealed one (#1598). `mission`: the
// collector's info of the mission that takes the attempted slot's place (#1760). `spend`: the bot's spend
// in place of N.
export interface BotRevealFixture {
  title: string;
  collectorsInfo: string;
  next?: { title: string; collectorsInfo: string };
  /** A dilemma it adds and places on the attempted mission before the stack (#2169). */
  placed?: { title: string; collectorsInfo: string };
  mission?: string;
  spend?: number;
  /** The slot attempted with its away team in place of Bilana System's crewed ship (#1761). */
  awayTeamSlot?: number;
  /** A second copy of the revealed dilemma it adds and places beneath the attempted mission, overcome there (#2397). */
  beneath?: true;
  /** The personnel of the attempting group, by title, it stops before the attempt starts (#2452). */
  stopped?: string[];
  /** A card of the player's hand, by title, it places on the attempted mission before the stack (#2485). */
  onMission?: string;
  /** A card of the player's hand, by title, that joins the attempted away team before the attempt starts (#2458). */
  joinsAwayTeam?: string;
  /** Bilana System's crewed ship moves, with its crew, to the attempted away team's mission before the attempt (#3310). */
  shipAtAwayTeam?: true;
}

// Each is a `?fixture=<key>` of the page, on the `?fixture=bot` table, in `'face'` with no search: the stack
// holds the revealed dilemma on top, face up, and the next 3 of the pile face down.
export const BOT_REVEAL_FIXTURES: Record<string, BotRevealFixture> = {
  // Well-Prepared Defenses, so the page opens on the bot's label (#1519).
  'bot-label': { title: FIXTURE_BOT_LABEL_DILEMMA, collectorsInfo: '17V017' },
  // Conflict of Interests, whose `unless` check the Bilana System crew meets: the preview reads "No effect"
  // and Resolve changes no zone (#1589).
  'bot-resolve-noeffect': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Covert Extraction: the preview reads "Choose 1 personnel to be stopped", and Resolve is disabled until one
  // personnel with Intelligence or Transporters is selected in the row (#1593).
  'bot-resolve-choice': { title: 'Covert Extraction', collectorsInfo: '38V002' },
  // Conflict of Interests, as `bot-resolve-noeffect`, with The Rite of Emergence at the end of the hand and Jadzia Dax
  // Problem Solver, a Host, at the end of Bilana System's crew (#2641, `PRACTICE_BOT_RITE_TSV`): the attempt strip offers
  // the interrupt for her.
  'bot-rite': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Conflict of Interests, as `bot-resolve-noeffect`, with Vulcan Tricorder and Jonathan Archer Headstrong Captain at the
  // end of Bilana System's crew (#2788, `PRACTICE_BOT_TRICORDER_TSV`): the revealed dilemma offers the Tricorder's gain
  // for Archer.
  'bot-tricorder': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Conflict of Interests, as `bot-resolve-noeffect`, with Soong-type Android and Lal Beloved at the end of Bilana System's
  // crew and three Androids at the end of the hand (#2962, `PRACTICE_BOT_ANDROIDS_TSV`): each offers its reveal of three
  // Androids.
  'bot-androids': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Conflict of Interests, as `bot-resolve-noeffect`, with a personnel of a counted gain at the end of Bilana System's crew
  // (#2965, `PRACTICE_BOT_COUNTED_TSV`): the gain shows in the attempt's totals.
  'bot-counted': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Conflict of Interests, as `bot-resolve-noeffect`, with two personnel of an own gain at the end of Bilana System's crew
  // (#2964, `PRACTICE_BOT_GAINS_TSV`): their gains count in the attempt's totals. The attempt applies card text, so the bot
  // counts the gain of U.S.S. Centaur, its crewed ship, to its [DS9] crew (#2967, `personnelRowOnTable`).
  'bot-gains': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Conflict of Interests, as `bot-resolve-noeffect`, with two personnel of a gain to the others present at the end of
  // Bilana System's crew (#2966, `PRACTICE_BOT_GROUP_GAINS_TSV`): their gains count in the crew's totals.
  'bot-group-gains': { title: 'Conflict of Interests', collectorsInfo: '26V002' },
  // Bynars' Password, "2 Engineer or 2 Programming", as `bot-drills`, with Silik Chameleon at the end of Bilana System's
  // crew (#2983, `PRACTICE_BOT_REQUIRED_SKILL_TSV`): the attempt strip offers his gain of a skill the dilemma requires.
  'bot-required-skill': { title: "Bynars' Password", collectorsInfo: '1C012' },
  // Bynars' Password, as `bot-required-skill`, with the two personnel of `PRACTICE_BOT_MISSION_SKILLS_TSV` at the end of
  // the crew (#2985): the attempt strip offers their gains once the score is above 0.
  'bot-mission-skills': { title: "Bynars' Password", collectorsInfo: '1C012' },
  // A Pattern of Lies: the reveal rolls three personnel and keeps them, so the preview reads "Choose 1 of the
  // selected to be stopped" (or "Stops 3" when the three share a species), the same after a reload (#1594).
  'bot-resolve-pattern': { title: 'A Pattern of Lies', collectorsInfo: '10C001' },
  // Becalmed: the kept roll of three, so the preview reads "1 of 3 has Integrity, Cunning or Strength > 6:
  // stops 1" (or "None of 3 has …: no effect"), and Resolve stops exactly the personnel its check marks (#1628).
  'bot-resolve-becalmed': { title: 'Becalmed', collectorsInfo: '36V002' },
  // Accelerated Aging, which takes away the first-listed skills, over a Dead Weight whose check the crew
  // passes only with them (#1598). The preview reads "First skill off for the rest of the attempt"; after
  // Resolve, a flip of Dead Weight previews "No effect".
  'bot-resolve-modifier': {
    title: 'Accelerated Aging',
    collectorsInfo: '11P001',
    next: { title: 'Dead Weight', collectorsInfo: '36V005' },
  },
  // Conflict of Interests, a dual dilemma of cost 4, at Stakoron Strait, which raises it to 5, past a
  // spend of 4 (#1760): the preview reads "Overcome with the 3 after it: Stakoron Strait raised the cost past
  // the spend".
  'bot-resolve-overcome': { title: 'Conflict of Interests', collectorsInfo: '26V002', mission: '33V030', spend: 4 },
  // Well-Prepared Defenses, cost 2 and no skill, at Sigma Iotia II in slot 0 with its away team of 20, which
  // prevents and overcomes it (#1761): the preview reads "Prevented and overcome (Sigma Iotia II)", no label.
  'bot-resolve-prevent': { title: FIXTURE_BOT_LABEL_DILEMMA, collectorsInfo: '17V017', mission: '23V027', awayTeamSlot: 0 },
  // Urgent Search, a dual dilemma of 60S, whose label names the attribute the most of the crew share ("Named
  // Integrity"), and whose preview names the others it stops besides its kept roll of one (#1845).
  'bot-resolve-60s': { title: 'Urgent Search', collectorsInfo: '67V020' },
  // Jailbreak, a dual dilemma of 60S, whose kept roll of 2, when neither has Physics or Cunning>13, previews
  // "… places 2 on top of the draw deck" and goes there, logged "put on top of the draw deck …" (#1846).
  // Distraction lies right under it (#2412): the player stops personnel until their costs total 4, which the bot
  // cannot choose, so a flip of it shows "Resolve by hand: …" and the reason in place of the preview and Resolve.
  'bot-resolve-jailbreak': { title: 'Jailbreak', collectorsInfo: '67V009', next: { title: 'Distraction', collectorsInfo: '13C008' } },
  // Kobayashi Maru Scenario, a dual dilemma of 60S, at Bilana System's crew, with a Ritual event and two other events at
  // the end of the core (#3309, `PRACTICE_BOT_KOBAYASHI_TSV`): its reveal offers to destroy any of them, and holds the
  // Resolve until the player destroys or skips. The Resolve then asks for one personnel to be killed per non-Ritual event left.
  'bot-kobayashi': { title: 'Kobayashi Maru Scenario', collectorsInfo: '67V011' },
  // Alice in Wonderland, a planet dilemma of 60S that selects 3 at random, at Moab IV's away team, with Bilana System's
  // crewed ship moved to Moab IV (#3310): the preview offers to exchange the three for three of its crew whose total cost
  // is no higher ("Stops 3 (or select 3 personnel aboard … to exchange)"), the carousel holds those crew, and Resolve with
  // none selected stops the three.
  'bot-alice': { title: 'Alice in Wonderland', collectorsInfo: '67V001', awayTeamSlot: 0, shipAtAwayTeam: true },
  // Hard of Heart, a planet dilemma that selects 2 at random, at Moab IV's away team, with Let's Try That
  // Again in the core and Dessert Disaster in the hand (#1847, `PRACTICE_BOT_SELECT_AGAIN_TSV`), so the preview
  // shows the controls of the kept roll.
  'bot-select-again': { title: 'Hard of Heart', collectorsInfo: '38V004', awayTeamSlot: 0 },
  // The same, with Change of Heart at the end of the hand and three [Rom] personnel at the end of Bilana System's crew
  // (#2611, `PRACTICE_BOT_CHANGE_OF_HEART_TSV`): the revealed card's "Change of Heart: select again" button rolls the
  // kept roll again and sends the interrupt to the discard pile.
  'bot-change-of-heart': { title: 'Hard of Heart', collectorsInfo: '38V004', awayTeamSlot: 0 },
  // Bynars' Password, "Unless you have a personnel who has 2 Engineer or a personnel who has 2 Programming, …", at
  // Bilana System's crew, with Security Drills at the end of the core (#1959, `PRACTICE_BOT_DRILLS_TSV`) and the two
  // [Fed] U.S.S. Relativity in the hand. The preview reads "Stops Data Lucasian Chair *VP"; after Security Drills makes
  // a personnel with Engineer or Programming gain it, "No effect". The attempt applies card text, so the bot reads it.
  'bot-drills': { title: "Bynars' Password", collectorsInfo: '1C012' },
  // Command Decisions, "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a
  // personnel to be killed.", at Bilana System's crew, with Relam and Revised Chakotay at the end of the crew, Security
  // Drills at the end of the core and Chakotay First Officer at the end of the hand (#2093,
  // `PRACTICE_BOT_RESPONSES_TSV`). Both are Officers, so the player can choose either. Choosing Relam stops the Resolve
  // before the stop with the prevents of Relam and Revised Chakotay, Relam first; choosing another personnel offers
  // Revised Chakotay's alone. A prevent of the stop reaches the "if you cannot" branch's random kill. The page adds
  // Rusot Proud Nationalist, a [Car] Officer, at the end of the crew, and Escape and The Central Command at the end of
  // the hand (#2083, `PRACTICE_BOT_INTERRUPTS_TSV`): choosing Rusot offers The Central Command from the hand before
  // the stop, and its prevent's random kill offers Escape. Shran In Archer's Debt follows Revised Chakotay in the crew
  // (#2166): choosing him overcomes the dilemma with his stop, which offers to discard a card from hand to put Command
  // Decisions from beneath Bilana System on the bottom of the dilemma pile. Lore The One follows Shran (#2167): he
  // cannot be stopped while he faces a dilemma, so the choice does not offer him. A second Command Decisions lies beneath
  // Bilana System (#2397), and the page adds Martok Soldier of the Empire at the end of the crew and Bridge Officer's Test,
  // Relentless and Adapt at the end of the hand (`PRACTICE_BOT_INTERRUPT_PREVENTS_TSV` says what each offers), then
  // Accumulated Knowledge and Unyielding in the core (#2499, `PRACTICE_BOT_STOP_PREVENTS_TSV`).
  'bot-responses': { title: 'Command Decisions', collectorsInfo: '1S017', beneath: true },
  // The Needs of the Many, "Randomly select a personnel who has [Cmd] or Science to be killed", at Bilana System's
  // crew, with Tragic Turn placed on Bilana System (#2169): the preview reads "Kills 1; overcome; kills 1", and the
  // Resolve kills the one of the kept roll, overcomes it, then kills a second, Tragic Turn's, also of the kept roll.
  'bot-tragic-turn': {
    title: 'The Needs of the Many',
    collectorsInfo: '29V013',
    placed: { title: 'Tragic Turn', collectorsInfo: '5P003' },
  },
  // Dead Weight, "No effect" at Bilana System's crew (#1598), with Programmed Compulsion placed on Bilana System (#2191):
  // after the attempt, the end of the turn offers its "If you have a staffed ship at this mission, you may remove this
  // dilemma from the game", which the crewed ship there meets. A fixture's title is its key here, so it is not Conflict
  // of Interests, `bot-resolve-noeffect`'s.
  'bot-compulsion': {
    title: 'Dead Weight',
    collectorsInfo: '36V005',
    placed: { title: 'Programmed Compulsion', collectorsInfo: '24V007' },
  },
  // Chula: Echoes, "Randomly select three personnel. If the highest Cunning among those personnel is even, all three of
  // them are stopped.", at Empok Nor Deadly Salvage in slot 0 with Moab IV's away team (#2185): step 3.g stands after
  // the reveal, with Empok Nor's mandatory offer, "When your personnel are about to face a dilemma here, randomly
  // select one of those personnel to be killed.", and the Resolve waits for it. Its use kills one of the away team at
  // random and rolls the kept three again over the group left.
  'bot-about-to-face': { title: 'Chula: Echoes', collectorsInfo: '1C015', mission: '42V005', awayTeamSlot: 0 },
  // Space Seed, "Unless you have 3 Security and Strength>40 or 2 Telepathy and Cunning>40, randomly select two
  // personnel. If this dilemma's owner commands To Rule in Hell, he or she may place those personnel in his or her core
  // …", at Moab IV's away team (#2452). The three Marris are stopped before the attempt, so the unstopped team keeps 2
  // Security and misses the "unless"; its cost, 9 - 3 per turn, is 6 at turn 1, under the spend. The preview shows the
  // take of the kept roll of 2, and Resolve takes command of them into the bot's commanded zone, which logs "taken
  // command of by the bot" and gives one `commandLost`.
  'bot-space-seed': { title: 'Space Seed', collectorsInfo: '41V003', awayTeamSlot: 0, stopped: ['Marris'] },
  // Space Seed as `bot-space-seed`, with Borg Nanoprobes from the end of the hand in Moab IV's away team (#2458,
  // `PRACTICE_BOT_NANOPROBES_TSV`). Every personnel the take selects is present with it, so Resolve stops at its offer,
  // "When you are about to lose command of a personnel present …", for either of the two. Its use destroys it and stops
  // the one it names, who stays in the away team; the bot takes command of the other. A skip lets the take of both go on.
  'bot-space-seed-nanoprobes': {
    title: 'Space Seed',
    collectorsInfo: '41V003',
    awayTeamSlot: 0,
    stopped: ['Marris'],
    joinsAwayTeam: 'Borg Nanoprobes',
  },
  // Space Seed as `bot-space-seed`, with Annexation Drone from the end of the hand in Moab IV's away team (#2457,
  // `PRACTICE_BOT_DRONE_TSV`). Every other member but Jessel, who has no Security and no Telepathy, is stopped, so the
  // random selection of two always takes the Drone and the team misses the "unless". With two personnel N is 2, so the
  // spend is 6, Space Seed's cost at turn 1. Resolve takes command of both, and
  // the Drone's "When you lose command of this personnel, remove it from the game." is offered, mandatory. Its use
  // removes the Drone from the game: out of the bot's commanded zone, into the discard pile flagged removed.
  'bot-space-seed-drone': {
    title: 'Space Seed',
    collectorsInfo: '41V003',
    awayTeamSlot: 0,
    stopped: [
      'Anthony Braxton',
      'Beverly Crusher',
      'Chakotay',
      'Daniels',
      'Data',
      'Geordi La Forge',
      'Harry Kim',
      'Icheb',
      'Jean-Luc Picard',
      'Juel Ducane',
      'Julian Bashir',
      'Kathryn Janeway',
      'Marris',
      'Miral Paris',
      'Naomi Wildman',
      'Nog',
      'Revised Doctor',
    ],
    joinsAwayTeam: 'Annexation Drone',
    spend: 6,
  },
  // Ostensible Malfunction, a no-effect space dilemma that returns to the bottom of the dilemma pile, at Bilana System's
  // crew, with Playing by the Rules at the end of the core and Altman, a [Fed] personnel, at the end of the hand (#2492,
  // `PRACTICE_BOT_RETURN_TSV`). Resolve stops at the return with Playing by the Rules' offer, "about to be returned";
  // its use discards Altman and places the dilemma beneath the non-headquarters mission the player picks, so the
  // pile's bottom does not gain it. A skip, or a press of Resolve, returns it. Essential Regrets in the hand and Tasha Yar,
  // Integrity 7, in the crew (#2621): its use stops her and places the dilemma beneath Bilana System, with no pick.
  'bot-resolve-return': { title: 'Ostensible Malfunction', collectorsInfo: '65V003' },
  // Frozen in Place, "Consume: 2.", a planet dilemma, at Moab IV's away team, with Debate Over Dinner from the end of the
  // hand placed on Moab IV (#2485, `PRACTICE_BOT_CONSUME_TSV`). Its Consume places one less: the preview reads "Consume 1
  // (2 indicated)", and Resolve puts the top card of the bot's dilemma pile beneath Moab IV before its own actions.
  'bot-consume': { title: 'Frozen in Place', collectorsInfo: '67V007', awayTeamSlot: 0, onMission: 'Debate Over Dinner' },
  // Becalmed, as `bot-resolve-becalmed`, with Overrun at the end of the core and ten [Bor] Drones at the end of Bilana
  // System's crew (#2529, `PRACTICE_BOT_OVERRUN_TSV`): Overrun is offered on the revealed Becalmed. Its use drops the
  // kept roll of three, so the Resolve waits for the player's choice of three, "Choose 3 personnel to be stopped"; one
  // undo restores the roll.
  'bot-overrun': { title: 'Becalmed', collectorsInfo: '36V002' },
  // The Oracle's Punishment, "Your opponent chooses two personnel to be stopped.", at Bilana System's crew, with Rousing
  // Reminiscence at the end of the core and three Dissidents, Damar Cardassian Liberator with 2 Leadership first, at the
  // end of the crew (#2524, `PRACTICE_BOT_ROUSING_TSV`). The bot's choice is pending, so Rousing Reminiscence is offered on
  // the revealed dilemma; its use reveals the three and makes the choice a random selection of two, which it rolls and
  // keeps, and the preview names the two stopped. One undo restores the bot's choice.
  'bot-rousing': { title: "The Oracle's Punishment", collectorsInfo: '24V011' },
  // Financial Pitfall, "Unless you have 3 Acquisition or Cunning>35, all your personnel are stopped and this dilemma
  // returns to its owner's dilemma pile.", at Bilana System's crew, with its first ten personnel stopped and five
  // Diplomacy personnel at the end of the crew, and Team of Ambassadors at the end of the hand (#2609,
  // `PRACTICE_BOT_AMBASSADORS_TSV`). The preview stops all five, Cunning 31; once Team of Ambassadors meets the Cunning
  // requirement with Integrity, 43, it reads "No effect".
  'bot-ambassadors': {
    title: 'Financial Pitfall',
    collectorsInfo: '7U005',
    stopped: [
      'Janeway',
      'Seven of Nine',
      'Simmons',
      'Tessa Omond',
      'William T. Riker',
      'Anthony Braxton',
      'Beverly Crusher',
      'Chakotay',
      'Daniels',
      'Data Lucasian Chair',
    ],
  },
  // Bio-neural Computer Core, a dual dilemma of cost 4, at Bilana System's crew (#2459). The crew leaves nine or more
  // unstopped personnel once the first selected leaves, so the preview names the two personnel taken, and Resolve takes
  // command of both into the bot's commanded zone, which logs "taken command of by the bot" and gives one `commandLost`.
  'bot-bio-neural': { title: 'Bio-neural Computer Core', collectorsInfo: '9R001' },
};

// `stops`: the fixture's stops of the attempting group (#2452), which the caller dispatches before `start`; `start`
// reads its defaults from the table they leave.
export function fixtureBotLabelAttempt(
  table: TableState,
  title: string = FIXTURE_BOT_LABEL_DILEMMA,
  spend?: number,
  awayTeamSlot?: number,
  // The fixture itself, where two share the title (#2458); by default the first of that title.
  revealFixture?: BotRevealFixture,
): {
  stops: Extract<TableAction, { type: 'setStopped' } | { type: 'move' }>[];
  start: Extract<TableAction, { type: 'startAttempt' }>;
  stack: Extract<TableAction, { type: 'move' }>[];
  revealId: string;
} | null {
  const fixture = revealFixture ?? Object.values(BOT_REVEAL_FIXTURES).find((f) => f.title === title);
  const group =
    awayTeamSlot !== undefined ? (table.missions[awayTeamSlot]?.awayTeam ?? []) : (table.missions[FIXTURE_SHIP_SLOT]?.ships[0]?.crew ?? []);
  const stoppedIds = group.filter((c) => fixture?.stopped?.some((t) => c.card?.originalName?.includes(t))).map((c) => c.id);
  // The fixture's card of the hand that joins the attempted away team (#2458), if it has one, before the stops.
  const joinsTitle = awayTeamSlot !== undefined ? fixture?.joinsAwayTeam : undefined;
  const joins = joinsTitle ? table.hand.find((c) => c.card?.originalName?.includes(joinsTitle)) : undefined;
  // The fixture's crewed ship at the attempted away team's mission (#3310), if it has one.
  const ship = awayTeamSlot !== undefined && fixture?.shipAtAwayTeam ? table.missions[FIXTURE_SHIP_SLOT]?.ships[0] : undefined;
  const stops = [
    ...(ship ? [{ type: 'move' as const, id: ship.id, to: { zone: 'shipRow' as const, missionIndex: awayTeamSlot! } }] : []),
    ...(joins
      ? [
          {
            type: 'move' as const,
            id: joins.id,
            to: { zone: 'missionPile' as const, missionIndex: awayTeamSlot!, pile: 'awayTeam' as const },
          },
        ]
      : []),
    ...(stoppedIds.length ? [{ type: 'setStopped' as const, ids: stoppedIds, stopped: true }] : []),
  ];
  const start = fixtureAttempt(stops.reduce(tableReducer, table), awayTeamSlot);
  const labelled = table.dilemmaPile.find((c) => c.card?.originalName?.includes(title));
  if (!start || !labelled) return null;
  const n = Math.max(0, start.personnel - start.subtract);
  // The fixture's second dilemma, if it has one, goes right under the revealed one (#1598).
  const nextTitle = fixture?.next?.title;
  const next = nextTitle ? table.dilemmaPile.find((c) => c.id !== labelled.id && c.card?.originalName?.includes(nextTitle)) : undefined;
  // The fixture's dilemma on the attempted mission (#2169), if it has one.
  const placedTitle = fixture?.placed?.title;
  const placed = placedTitle
    ? table.dilemmaPile.find((c) => c.id !== labelled.id && c.card?.originalName?.includes(placedTitle))
    : undefined;
  // The fixture's copy of the revealed dilemma beneath the attempted mission (#2397), if it has one.
  const copy = fixture?.beneath ? table.dilemmaPile.find((c) => c.id !== labelled.id && c.card?.originalName?.includes(title)) : undefined;
  const mission = table.missions[start.missionIndex]?.mission;
  // The fixture's card of the hand on the attempted mission (#2485), if it has one.
  const onMissionTitle = fixture?.onMission;
  const onMission = onMissionTitle ? table.hand.find((c) => c.card?.originalName?.includes(onMissionTitle)) : undefined;
  const rest = table.dilemmaPile.filter((c) => c.id !== labelled.id && c.id !== next?.id && c.id !== placed?.id && c.id !== copy?.id);
  const under = [...(next ? [next] : []), ...rest].slice(0, FIXTURE_DILEMMA_STACK - 1);
  return {
    stops,
    start: { ...start, botDraw: n, botSpend: spend ?? n },
    stack: [
      ...(placed && mission ? [{ type: 'move' as const, id: placed.id, to: { zone: 'on' as const, targetId: mission.id } }] : []),
      ...(onMission && mission ? [{ type: 'move' as const, id: onMission.id, to: { zone: 'on' as const, targetId: mission.id } }] : []),
      ...(copy
        ? [
            {
              type: 'move' as const,
              id: copy.id,
              to: { zone: 'missionPile' as const, missionIndex: start.missionIndex, pile: 'underMission' as const },
            },
          ]
        : []),
      ...[labelled, ...under].map((c) => ({ type: 'move' as const, id: c.id, to: 'dilemmaStack' as const })),
    ],
    revealId: labelled.id,
  };
}

// The cards `?fixture=attempt` and `?fixture=attempt-choose` place on Bilana System (#1180), so the
// attempt layout shows its column of the placed cards with no setup drags: the
// `FIXTURE_ATTEMPT_PLACED` dilemmas of the pile below the ones `fixtureAttemptStack` takes, then the
// first `FIXTURE_ATTEMPT_PLACED` events of the draw deck, and of the core when the draw deck has too
// few, as the fixture deck's has none. The hand keeps its cards and ids.
export const FIXTURE_ATTEMPT_PLACED = 2;

export function fixtureAttemptPlacedOn(table: TableState): Extract<TableAction, { type: 'move' }>[] {
  const mission = table.missions[FIXTURE_SHIP_SLOT]?.mission;
  if (!mission) return [];
  const to = { zone: 'on' as const, targetId: mission.id };
  const dilemmas = table.dilemmaPile.slice(FIXTURE_DILEMMA_STACK, FIXTURE_DILEMMA_STACK + FIXTURE_ATTEMPT_PLACED);
  const events = [...table.drawDeck, ...table.core].filter((c) => c.card.type === 'event').slice(0, FIXTURE_ATTEMPT_PLACED);
  return [...dilemmas, ...events].map((c) => ({ type: 'move', id: c.id, to }));
}

// The key of the view of an attempt (#1164, #1189): its identity, the mission and the ship, and not
// its phase or its count, so a change of either keeps the full table the player chose. Null with no
// attempt in progress.
export function attemptViewKey(attempt: Attempt | undefined): string | null {
  return attempt ? JSON.stringify([attempt.missionIndex, attempt.shipId ?? null]) : null;
}
