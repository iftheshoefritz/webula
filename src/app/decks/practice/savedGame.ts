// A saved practice game (#975, part of #950): a snapshot of the table that survives a reload.
// These helpers are pure. They read no localStorage and call no Drive API; the practice page
// does both.
//
// A saved card instance holds the `DeckList` key of its row in the dealt deck instead of the
// full card row, so the save stays small. The key is unique inside one deck, where a card
// database column such as `collectorsinfo` or `imagefile` is not.

import { DeckList } from '../../../types';
import { SKILLS } from '../../../lib/missionRequirements';
import { REQUIREMENT_ATTRIBUTES, type RequirementAttribute } from '../../../lib/attemptAbilities';
import {
  CardInstance,
  FlatZone,
  MissionSlot,
  TableState,
  Zone,
  ZONE_FACE,
  initialTableState,
  TURN_SEGMENTS,
  revealSnapshotOf,
  revealedTopCard,
  pruneDilemmaTimed,
  pruneOutOfPlay,
} from './tableReducer';
import { GameState, RedoStep } from './game/state';
import { isRecordEntry, RecordEntry } from './game/record/entries';
import { revealPicksOf } from './attempt';
import { isPileAction, isPreventedAction } from '../../../lib/dilemmaBot/pile/resolve';
import { SELECTION_CHANGES, SelectionChange } from '../../../lib/dilemmaBot/pile/model';
import { migratedBotPile } from '../../../lib/dilemmaBot/botPiles';
import { OVERWHELMED } from '../../../lib/dilemmaBot/pile/titles/championshipBatch2';
import { drawSpend } from './drawSpend';
import { rebuildSavedHistory, savedHistoryJson } from './gameHistory';
import { withSavedEffects } from './savedEffectMigration';
import { withSavedTargets } from './savedTargetMigration';

export const SAVED_GAME_VERSION = 7;

export type SavedGameSource = 'builder' | 'drive';

export type SavedCardInstance = Omit<CardInstance, 'card' | 'crew' | 'placedOn'> & {
  key: string;
  crew?: SavedCardInstance[];
  placedOn?: SavedCardInstance[];
};

export type SavedMissionSlot = {
  mission: SavedCardInstance | null;
  ships: SavedCardInstance[];
  awayTeam: SavedCardInstance[];
  underMission: SavedCardInstance[];
  // Absent in a save made before #991, which loads as not complete.
  completed?: boolean;
  // The personnel involved in the last attempt here (#1757). Absent before #1757.
  involved?: string[];
};

export type SavedTable = Omit<TableState, Zone | 'missions'> &
  Record<FlatZone, SavedCardInstance[]> & { missions: SavedMissionSlot[]; resolving?: SavedCardInstance[] | SavedCardInstance | null };

export interface SavedGame {
  version: number;
  savedAt: string;
  source: SavedGameSource;
  driveFileId?: string;
  // The Drive file of the dilemmas when they come from another deck than the missions and draw
  // deck (#1114). Absent in a save of one deck.
  dilemmaDriveFileId?: string;
  // The name of the dealt Drive deck (#1407), so Edit current deck opens the file under its own
  // name after a restore. Absent in a save made before #1407.
  driveFileName?: string;
  dealtDeck: DeckList;
  // In a bot game, the dealt deck with the deck's own dilemmas in place of the bot's pile (#2120),
  // so a restored bot game can still be made available offline with its plain game. Absent in a
  // plain game and in a save from before #2120.
  plainDeck?: DeckList;
  table: SavedTable;
  // The entries of the game log (#1400), as they are: plain data with display names and no card
  // ids. Absent in a save made before #1400, which loads with an empty log.
  log?: RecordEntry[];
}

export interface RestoredGame {
  table: TableState;
  dealtDeck: DeckList;
  plainDeck?: DeckList;
  source: SavedGameSource;
  driveFileId?: string;
  dilemmaDriveFileId?: string;
  driveFileName?: string;
  log: RecordEntry[];
  // The undo and redo histories (#1401), empty when the save has none or they do not fit it.
  undo: TableState[];
  redo: RedoStep[];
  // The largest N of the restored `card-N` IDs, for `seedInstanceIds`.
  maxInstanceId: number;
}

const FLAT_ZONES = Object.keys(ZONE_FACE) as FlatZone[];

// Applies `f` to every card instance at the top level of the table: the flat zones, the resolving
// zone (#1727, a list since #2594) and the four places of each mission slot. `f` handles a card's own `crew` and `placedOn`.
const mapTable = <A, B>(table: any, f: (c: A) => B): any => ({
  ...table,
  ...Object.fromEntries(FLAT_ZONES.filter((zone) => zone in table).map((zone) => [zone, table[zone].map(f)])),
  ...('resolving' in table ? { resolving: Array.isArray(table.resolving) ? table.resolving.map(f) : [] } : {}),
  ...(table.missions
    ? {
        missions: table.missions.map((slot: any) => ({
          ...slot,
          mission: slot.mission ? f(slot.mission) : null,
          ships: slot.ships.map(f),
          awayTeam: slot.awayTeam.map(f),
          underMission: slot.underMission.map(f),
        })),
      }
    : {}),
});

// A dealt card is a copy of its deck row (`expandPile`), and a mission copy may carry the
// `backimagefile` that `withBackImageFiles` filled in, so that field is left out of the match.
const matchesRow = (card: any, row: any): boolean =>
  Object.keys(row).every((field) => field === 'backimagefile' || card?.[field] === row[field]);

const keyFor = (card: any, dealtDeck: DeckList): string | undefined =>
  Object.keys(dealtDeck).find((key) => matchesRow(card, dealtDeck[key].row));

// The key of a card row, kept per row object (#1401): an instance keeps its row through every move,
// so a save after each action looks up only the rows it has not seen.
const keyCaches = new WeakMap<DeckList, WeakMap<object, string>>();
const cachedKeyFor = (card: any, dealtDeck: DeckList): string => {
  if (typeof card !== 'object' || card === null) return keyFor(card, dealtDeck) ?? '';
  let cache = keyCaches.get(dealtDeck);
  if (!cache) keyCaches.set(dealtDeck, (cache = new WeakMap()));
  let key = cache.get(card);
  if (key === undefined) cache.set(card, (key = keyFor(card, dealtDeck) ?? ''));
  return key;
};

// A card instance in its saved form, the key of its row in place of the row. `onCard` sees each
// card row with its key.
export function saveInstance(instance: CardInstance, dealtDeck: DeckList, onCard?: (card: any, key: string) => void): SavedCardInstance {
  const { card, crew, placedOn, ...rest } = instance;
  const key = cachedKeyFor(card, dealtDeck);
  onCard?.(card, key);
  return {
    ...rest,
    key,
    ...(crew ? { crew: crew.map((c) => saveInstance(c, dealtDeck, onCard)) } : {}),
    ...(placedOn ? { placedOn: placedOn.map((c) => saveInstance(c, dealtDeck, onCard)) } : {}),
  };
}

export function toSavedGame(
  table: TableState,
  dealtDeck: DeckList,
  source: SavedGameSource,
  driveFileId?: string,
  dilemmaDriveFileId?: string,
  log: RecordEntry[] = [],
  driveFileName?: string,
  plainDeck?: DeckList | null,
): SavedGame {
  // The saved deck takes the `backimagefile` of a dealt mission (#765), so a restore needs no
  // card database to repair it.
  const savedDeck: DeckList = { ...dealtDeck };
  const keepBackImage = (card: any, key: string) => {
    const entry = savedDeck[key];
    if (entry && entry.row.backimagefile === undefined && card?.backimagefile !== undefined) {
      savedDeck[key] = { ...entry, row: { ...entry.row, backimagefile: card.backimagefile } };
    }
  };
  const savedTable: SavedTable = mapTable(table, (instance: CardInstance) => saveInstance(instance, dealtDeck, keepBackImage));
  return {
    version: SAVED_GAME_VERSION,
    savedAt: new Date().toISOString(),
    source,
    ...(driveFileId ? { driveFileId } : {}),
    ...(dilemmaDriveFileId ? { dilemmaDriveFileId } : {}),
    ...(driveFileName ? { driveFileName } : {}),
    dealtDeck: savedDeck,
    ...(plainDeck ? { plainDeck } : {}),
    table: savedTable,
    log,
  };
}

// The undo and redo histories of `game` as the JSON of the history key (#1401), with the newest
// `keepUndo` undo steps, and the redo steps unless `keepRedo` is false.
export const toSavedHistory = (game: GameState, dealtDeck: DeckList, keepUndo = Infinity, keepRedo = true): string =>
  savedHistoryJson(game, (instance) => saveInstance(instance, dealtDeck), keepUndo, keepRedo);

// The deck's cards as sorted `key:count` pairs. A key with no copies left is not part of it.
export const fingerprint = (deck: DeckList): string =>
  Object.entries(deck)
    .filter(([, entry]) => (entry?.count ?? 0) > 0)
    .map(([key, entry]) => `${key}:${entry.count}`)
    .sort()
    .join('\n');

// One step per version, each taking a save of that version to the next one. A new version adds
// its step here, the same way `withCurrentPiles` (#837) and `withBackImageFiles` (#765) repair
// an older deck on load.
const MIGRATIONS: Record<number, (save: any) => any> = {
  // Version 2 (#1289) adds `table.opponent`. A save of version 1 has none, which is a game of one player.
  1: (save) => ({ ...save, version: 2 }),
  // Version 3 (#2220) adds `table.effect`, the effect in progress. A save of version 2 has none, so once restored it
  // takes the one the record holds (`withSavedEffects`, the only walk of the record for it).
  2: (save) => ({ ...save, version: 3 }),
  // Version 4 (#2220) adds `table.effect.trigger`, the trigger in progress, which a save of version 3 takes the same way.
  3: (save) => ({ ...save, version: 4 }),
  // Version 5 (#2220) adds `table.effect.plays`, the plays of the segment with their "when you play" effects, which a
  // save of version 4 takes the same way.
  4: (save) => ({ ...save, version: 5 }),
  // Version 6 (#2594) makes `table.resolving` a list, and adds `table.effect.resolving`, each resolving card's play and
  // progress. The restore reads a single card or null as a list (`restoreResolving`), as the saved history's deltas
  // still hold it, and the card takes its record from the log (`withSavedEffects`).
  5: (save) => ({ ...save, version: 6 }),
  // Version 7 (#3260) addresses an offer's event by its kind and its index among the events of that kind
  // (`TriggerEventAddress`), in place of its position in the list of the entry's events. The conversion reads the
  // restored table and the list as version 6 built it, so it runs once restored (`withSavedTargets`, the frozen order).
  6: (save) => ({ ...save, version: 7 }),
};

const migrate = (save: any): SavedGame | null => {
  let current = save;
  while (current.version !== SAVED_GAME_VERSION) {
    const step = MIGRATIONS[current.version];
    if (!step) return null;
    current = step(current);
  }
  return current;
};

const isObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value);

class MissingKeyError extends Error {}

const instanceNumber = (id: string): number => {
  const match = /^card-(\d+)$/.exec(id);
  return match ? Number(match[1]) : 0;
};

const isCount = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isIdList = (value: unknown): boolean => Array.isArray(value) && value.every((id) => typeof id === 'string');

const isValidAttempt = (table: TableState): boolean => {
  const attempt: unknown = table.attempt;
  if (!isObject(attempt)) return false;
  const {
    missionIndex,
    shipId,
    personnel,
    subtract,
    phase,
    drawn,
    draw,
    spend,
    botDraw,
    botSpend,
    botChoseNone,
    botStack,
    botRevealed,
    cardText,
  } = attempt;
  return (
    Number.isInteger(missionIndex) &&
    !!table.missions[missionIndex]?.mission &&
    (shipId === undefined || typeof shipId === 'string') &&
    isCount(personnel) &&
    isCount(subtract) &&
    // A save from before #1189 has no `phase` and no `drawn`.
    (phase === undefined || phase === 'choose' || phase === 'face') &&
    (drawn === undefined || isCount(drawn)) &&
    // Every attempt's draw and spend (#1759); a save from before has neither.
    (draw === undefined || isCount(draw)) &&
    (spend === undefined || isCount(spend)) &&
    // A bot game's draw and spend (#1291).
    (botDraw === undefined || isCount(botDraw)) &&
    (botSpend === undefined || isCount(botSpend)) &&
    // A bot attempt that started with an empty stack (#1536).
    (botChoseNone === undefined || botChoseNone === true) &&
    // A bot attempt's record of its stack (#1556).
    (botStack === undefined || isIdList(botStack)) &&
    (botRevealed === undefined || isIdList(botRevealed)) &&
    // The setting "Apply card text to attributes" a bot attempt froze (#1665), which #3096 removed: a save from
    // before still holds it, and it loads, unread, so the check stays rather than a strip in `repairTable`.
    (cardText === undefined || cardText === true)
  );
};

// A bot attempt's reveal snapshot (#1587).
const isValidRevealSnapshot = (snapshot: unknown): boolean =>
  isObject(snapshot) &&
  typeof snapshot.dilemmaId === 'string' &&
  Array.isArray(snapshot.personnel) &&
  snapshot.personnel.every((p: unknown) => isObject(p) && typeof p.id === 'string' && typeof p.stopped === 'boolean') &&
  (snapshot.resolved === undefined || snapshot.resolved === true) &&
  (snapshot.overcome === undefined || snapshot.overcome === true) &&
  // The roll at the reveal (#1594).
  (snapshot.picks === undefined || (Array.isArray(snapshot.picks) && snapshot.picks.every(isIdList)));

// The changes an ability made for the rest of the attempt (#1835): ids, a title and numbers, and the skills it gained
// (#1958), each spelled as `SKILLS` spells it.
const TIMED_QUANTITIES = ['integrity', 'cunning', 'strength', 'range', 'weapons', 'shields'];
// The additions to the total of a combat in progress (#2655): each with its card, its combat's key and a finite amount.
const isValidCombatTotals = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (a: unknown) =>
      isObject(a) &&
      typeof a.title === 'string' &&
      typeof a.sourceId === 'string' &&
      typeof a.combat === 'string' &&
      typeof a.amount === 'number' &&
      Number.isFinite(a.amount),
  );

const isValidTimed = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (t: unknown) =>
      isObject(t) &&
      typeof t.title === 'string' &&
      typeof t.sourceId === 'string' &&
      typeof t.targetId === 'string' &&
      (t.untilDilemma === undefined || typeof t.untilDilemma === 'string') &&
      (t.skills === undefined ||
        (Array.isArray(t.skills) && t.skills.every((k: unknown) => typeof k === 'string' && SKILLS.includes(k)))) &&
      (t.keywords === undefined || (Array.isArray(t.keywords) && t.keywords.every((k: unknown) => typeof k === 'string' && k !== ''))) &&
      (t.losesSkills === undefined || t.losesSkills === true) &&
      (t.keptSkills === undefined ||
        (Array.isArray(t.keptSkills) && t.keptSkills.every((k: unknown) => typeof k === 'string' && SKILLS.includes(k)))) &&
      (t.species === undefined || (typeof t.species === 'string' && t.species !== '')) &&
      (t.lostSkills === undefined ||
        (Array.isArray(t.lostSkills) && t.lostSkills.every((k: unknown) => typeof k === 'string' && SKILLS.includes(k)))) &&
      (t.lostKeywords === undefined ||
        (Array.isArray(t.lostKeywords) && t.lostKeywords.every((k: unknown) => typeof k === 'string' && k !== ''))) &&
      (t.reducedSkills === undefined ||
        (Array.isArray(t.reducedSkills) && t.reducedSkills.every((k: unknown) => typeof k === 'string' && SKILLS.includes(k)))) &&
      (t.cannotUse === undefined || t.cannotUse === true) &&
      (t.hostUsed === undefined || t.hostUsed === true) &&
      (t.cannotBeStoppedByDilemmas === undefined || t.cannotBeStoppedByDilemmas === true) &&
      (t.cannotBeStopped === undefined || t.cannotBeStopped === true) &&
      (t.cannotBeKilledByDilemmas === undefined || t.cannotBeKilledByDilemmas === true) &&
      (t.cannotBeAttempted === undefined || t.cannotBeAttempted === true) &&
      (t.cannotBeginCombat === undefined || t.cannotBeginCombat === true) &&
      (t.mayExcludeFromRandomSelections === undefined || t.mayExcludeFromRandomSelections === true) &&
      (t.requirement === undefined ||
        (isObject(t.requirement) &&
          SKILLS.includes(t.requirement.skill as string) &&
          SKILLS.includes(t.requirement.with as string) &&
          typeof t.requirement.level === 'number' &&
          Number.isInteger(t.requirement.level) &&
          t.requirement.level > 0) ||
        (isObject(t.requirement) &&
          Array.isArray(t.requirement.attributes) &&
          t.requirement.attributes.length > 0 &&
          t.requirement.attributes.every((a: unknown) => REQUIREMENT_ATTRIBUTES.includes(a as RequirementAttribute)) &&
          REQUIREMENT_ATTRIBUTES.includes(t.requirement.with as RequirementAttribute)) ||
        (isObject(t.requirement) && SKILLS.includes(t.requirement.subtract as string)) ||
        (isObject(t.requirement) && isWhole(t.requirement.reduceAttributes))) &&
      (t.selection === undefined || SELECTION_CHANGES.includes(t.selection as SelectionChange)) &&
      (t.excluded === undefined || (typeof t.excluded === 'string' && t.excluded !== '')) &&
      isObject(t.changes) &&
      Object.entries(t.changes).every(([q, n]) => TIMED_QUANTITIES.includes(q) && typeof n === 'number' && Number.isFinite(n)),
  );

const isFlag = (value: unknown) => value === undefined || value === true;
const isWhole = (value: unknown) => typeof value === 'number' && Number.isInteger(value);
const isTriple = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(isWhole);

// The modifiers of a bot attempt (#1597), on the attempt or on its reveal snapshot.
const isValidModifiers = (m: unknown): boolean =>
  isObject(m) &&
  isFlag(m.abilitiesOff) &&
  isFlag(m.firstSkillOff) &&
  (m.stopsSkillUsers === undefined || (typeof m.stopsSkillUsers === 'string' && m.stopsSkillUsers !== '')) &&
  (m.blockedSkills === undefined ||
    (Array.isArray(m.blockedSkills) && m.blockedSkills.every((i: unknown) => isWhole(i) && (i as number) >= 0))) &&
  (m.attrBonus === undefined || isWhole(m.attrBonus)) &&
  (m.attrLoss === undefined || (isObject(m.attrLoss) && Object.values(m.attrLoss).every(isWhole))) &&
  (m.requirements === undefined ||
    (Array.isArray(m.requirements) &&
      m.requirements.every((b: unknown) => isObject(b) && Array.isArray(b.skills) && b.skills.every(isWhole) && isTriple(b.attrs))));

export const isValidBotPile = (botPile: unknown): boolean =>
  isObject(botPile) &&
  typeof botPile.id === 'string' &&
  typeof botPile.name === 'string' &&
  (botPile.affiliations === undefined ||
    (Array.isArray(botPile.affiliations) && botPile.affiliations.every((a: unknown) => typeof a === 'string'))) &&
  (botPile.triggers === undefined || (Array.isArray(botPile.triggers) && botPile.triggers.every((t: unknown) => typeof t === 'string'))) &&
  (botPile.unexpectedDifficulties === undefined || botPile.unexpectedDifficulties === true) &&
  (botPile.missions === undefined || (isObject(botPile.missions) && isWhole(botPile.missions.planet) && isWhole(botPile.missions.space))) &&
  (botPile.songCards === undefined || isWhole(botPile.songCards));

const isValidRangeUsed = (rangeUsed: unknown): boolean =>
  typeof rangeUsed === 'object' &&
  rangeUsed !== null &&
  !Array.isArray(rangeUsed) &&
  Object.values(rangeUsed).every((used) => Number.isInteger(used) && (used as number) >= 0);

// A saved log (#1400) loads only when every entry is an object with a numeric turn and a kind the
// log knows. A bad log loads as an empty one and never drops the table.
const restoredLog = (log: unknown): RecordEntry[] => {
  const entries = Array.isArray(log) ? log.map(migratedSavedEntry) : null;
  return entries && entries.every(isRecordEntry) ? entries : [];
};

// Only for saves from before #2098: a `missionSpend` entry named its mission's kind, `spend: 'earth'` with the
// cards it `drew`, or `spend: 'nimbus'` with the card it `downloaded` into the away team (and shuffled the draw
// deck). It reads as the generic entry, the steps of its records, so its line, its chip and its use read as before.
// Nothing writes the old fields. The old kinds are read from `PRE_2098_SPEND`, never by a card title (#2105).
const PRE_2098_SPEND = { draw: 'earth', download: 'nimbus' } as const;

export function migratedSavedEntry(entry: unknown): unknown {
  if (!isObject(entry) || entry.kind !== 'missionSpend' || Array.isArray(entry.steps)) return entry;
  const { spend, drew, downloaded, ...rest } = entry;
  if (spend === PRE_2098_SPEND.draw) return { ...rest, steps: [{ step: 'draw', count: isWhole(drew) ? drew : 0 }] };
  if (spend === PRE_2098_SPEND.download) {
    return {
      ...rest,
      steps: [{ step: 'download', cards: typeof downloaded === 'string' ? [downloaded] : [], placed: 'into its away team' }],
    };
  }
  return entry;
}

// Only for saves from before #2102: the modifier `overwhelmed: true` named its card. It reads as the modifier
// named by its effect, with Overwhelmed as its source, so its text and its stops read as before. Nothing
// writes the old field.
export function migratedModifiers<M>(m: M): M {
  if (!isObject(m) || m.overwhelmed === undefined) return m;
  const { overwhelmed, ...rest } = m;
  return (overwhelmed === true && rest.stopsSkillUsers === undefined ? { ...rest, stopsSkillUsers: OVERWHELMED } : rest) as M;
}

// The repairs of a restored table, the current one and each one of its histories (#1401). `table`
// is a new object, and the repairs change it in place.
function repairTable(table: TableState): TableState {
  // A malformed record of the personnel involved in a mission's last attempt (#1757) drops alone.
  table.missions = table.missions.map((slot) => {
    if (slot.involved === undefined || (Array.isArray(slot.involved) && slot.involved.every((id) => typeof id === 'string'))) return slot;
    const repaired = { ...slot };
    delete repaired.involved;
    return repaired;
  });
  // An attempt (#1163) loads only when its numbers are sound and its slot still holds a mission card.
  if (!isValidAttempt(table)) delete table.attempt;
  // An attempt saved before #1189 opened in the layout of facing dilemmas, so it restores in that
  // phase, with no dilemma drawn. One from before #1759 has no draw and spend: they are the bot's
  // numbers in a bot game, else N.
  else {
    const a = table.attempt!;
    const n = drawSpend(a.personnel, a.subtract);
    table.attempt = {
      ...a,
      phase: a.phase ?? 'face',
      drawn: a.drawn ?? 0,
      draw: a.draw ?? a.botDraw ?? n,
      spend: a.spend ?? a.botSpend ?? n,
    };
  }
  // A malformed reveal snapshot (#1587) drops alone, and the attempt stays.
  if (table.attempt && table.attempt.revealSnapshot !== undefined && !isValidRevealSnapshot(table.attempt.revealSnapshot)) {
    delete table.attempt.revealSnapshot;
  }
  // Malformed timed changes (#1835) drop alone, and the attempt stays.
  if (table.attempt && table.attempt.timed !== undefined && !isValidTimed(table.attempt.timed)) {
    delete table.attempt.timed;
  }
  // A failing attempt (#2196) keeps its state when sound: an object, with `notStopped` a list of ids or absent.
  // A malformed one drops alone, and the attempt stays.
  const failing: unknown = table.attempt?.failing;
  if (
    table.attempt &&
    failing !== undefined &&
    !(isObject(failing) && (failing.notStopped === undefined || isIdList(failing.notStopped)))
  ) {
    delete table.attempt.failing;
  }
  // The personnel stopped as the attempt began (#2671): a list of ids, or it drops alone.
  if (table.attempt && table.attempt.stoppedAtStart !== undefined && !isIdList(table.attempt.stoppedAtStart)) {
    delete table.attempt.stoppedAtStart;
  }
  if (table.attempt?.modifiers !== undefined) table.attempt = { ...table.attempt, modifiers: migratedModifiers(table.attempt.modifiers) };
  if (table.attempt?.revealSnapshot?.modifiers !== undefined) {
    const snapshot = table.attempt.revealSnapshot;
    table.attempt = { ...table.attempt, revealSnapshot: { ...snapshot, modifiers: migratedModifiers(snapshot.modifiers) } };
  }
  // Malformed modifiers (#1597) drop alone, from the attempt or from its snapshot, and the attempt stays.
  if (table.attempt && table.attempt.modifiers !== undefined && !isValidModifiers(table.attempt.modifiers)) {
    delete table.attempt.modifiers;
  }
  const kept = table.attempt?.revealSnapshot;
  if (kept && kept.modifiers !== undefined && !isValidModifiers(kept.modifiers)) {
    const repaired = { ...kept };
    delete repaired.modifiers;
    table.attempt = { ...table.attempt!, revealSnapshot: repaired };
  }
  // A malformed progress of the Resolve (#2059) drops alone, and reads as nothing applied: the snapshot
  // and its kept roll stay, so the repair rolls no new picks.
  const progressed = table.attempt?.revealSnapshot;
  if (progressed && progressed.applied !== undefined && !(Array.isArray(progressed.applied) && progressed.applied.every(isPileAction))) {
    const repaired = { ...progressed };
    delete repaired.applied;
    table.attempt = { ...table.attempt!, revealSnapshot: repaired };
  }
  // A malformed record of the prevented actions (#2076) drops alone, and reads as none prevented.
  const preventing = table.attempt?.revealSnapshot;
  if (
    preventing &&
    preventing.preventedActions !== undefined &&
    !(Array.isArray(preventing.preventedActions) && preventing.preventedActions.every(isPreventedAction))
  ) {
    const repaired = { ...preventing };
    delete repaired.preventedActions;
    table.attempt = { ...table.attempt!, revealSnapshot: repaired };
  }
  // A malformed record of the whole dilemma's prevention (#2140) drops alone, and reads as no prevent used.
  const prevented = table.attempt?.revealSnapshot;
  if (prevented && prevented.preventedBy !== undefined && typeof prevented.preventedBy !== 'string') {
    const repaired = { ...prevented };
    delete repaired.preventedBy;
    table.attempt = { ...table.attempt!, revealSnapshot: repaired };
  }
  // A malformed record of the player's choice (#2077) drops alone, and the selection is the choice again.
  const choosing = table.attempt?.revealSnapshot;
  if (
    choosing &&
    choosing.chosen !== undefined &&
    !(Array.isArray(choosing.chosen) && choosing.chosen.every((id) => typeof id === 'string'))
  ) {
    const repaired = { ...choosing };
    delete repaired.chosen;
    table.attempt = { ...table.attempt!, revealSnapshot: repaired };
  }
  // A bot attempt whose face-up top card has no snapshot, a save from before #1587 too, takes one from
  // the table as it stands. A snapshot of a card that is not the top card stays: `resolveDilemma`
  // ignores it.
  const top = revealedTopCard(table);
  if (top && table.attempt!.revealSnapshot?.dilemmaId !== top.id) {
    table.attempt = { ...table.attempt!, revealSnapshot: revealSnapshotOf(table, top.id) };
  }
  // A snapshot of the top card whose dilemma selects at random and has no roll, a fresh one or a save
  // from before #1594 or #1628, rolls it here, outside the reducer, once (#1594): the next save
  // keeps it.
  const snapshot = table.attempt?.revealSnapshot;
  if (top && snapshot?.dilemmaId === top.id && !snapshot.picks && !snapshot.resolved) {
    const picks = revealPicksOf(table, Math.random);
    if (picks) table.attempt = { ...table.attempt!, revealSnapshot: { ...snapshot, picks } };
  }
  // A bot game (#1289) is the only opponent.
  if (table.opponent !== 'bot') delete table.opponent;
  // The bot's pile (#1520) loads only in a bot game and only when sound. Absent: the Chula pile.
  if (table.opponent !== 'bot' || !isValidBotPile(table.botPile)) delete table.botPile;
  // The boolean pile flag of a save from before #1906 loads as the titles of its rows (#2113).
  else table.botPile = migratedBotPile(table.botPile!);
  // A save from before #2113 kept the bot's once-a-game redraw (#1563) as `botUsedUnexpectedDifficulties`. The log
  // holds the same use, as the `redrew` of its `botAttempt` entry, and an undo of that entry restored a table without
  // the flag, so the count from the log (`botRedrawUseOf`) agrees with it: the flag is dropped.
  delete (table as { botUsedUnexpectedDifficulties?: unknown }).botUsedUnexpectedDifficulties;
  // The pending opening hand (#1736) loads only as `'pending'`; absent means drawn.
  if (table.openingHand !== 'pending') delete table.openingHand;
  // The segment of the turn (#1605): a save from before it, or one with a value the table does not
  // know, restores in play and draw.
  if (!TURN_SEGMENTS.includes(table.segment)) table.segment = 'playAndDraw';
  // The range the ships used this turn (#1634) loads only as a map of whole numbers of 0 or more.
  if (!isValidRangeUsed(table.rangeUsed)) delete table.rangeUsed;
  // The "once each turn" span reductions of the turn (#2957) load only as a list of strings.
  if (table.spanOnce !== undefined && !(Array.isArray(table.spanOnce) && table.spanOnce.every((k) => typeof k === 'string')))
    delete table.spanOnce;
  // The order of the completed missions (#2968) loads only as a list of whole numbers.
  if (table.completions !== undefined && !(Array.isArray(table.completions) && table.completions.every((i) => Number.isInteger(i))))
    delete table.completions;
  // Malformed changes until the end of the turn (#2398) drop alone.
  if (table.turnTimed !== undefined && !isValidTimed(table.turnTimed)) delete table.turnTimed;
  // So do malformed additions to the total of a combat (#2655).
  if (table.combatTotals !== undefined && !isValidCombatTotals(table.combatTotals)) delete table.combatTotals;
  // The hand limit of the turn (#2640) loads only as `'any'`; absent means the limit of seven.
  if (table.handLimit !== 'any') delete table.handLimit;
  // A malformed pending play (#2057) drops alone, and reads as none pending.
  const heldPlay: unknown = table.heldPlay;
  if (
    heldPlay !== undefined &&
    !(
      typeof heldPlay === 'object' &&
      heldPlay !== null &&
      Array.isArray((heldPlay as { moves?: unknown }).moves) &&
      (heldPlay as { moves: unknown[] }).moves.length > 0 &&
      (heldPlay as { moves: unknown[] }).moves.every(
        (m) =>
          typeof m === 'object' &&
          m !== null &&
          (m as { type?: unknown }).type === 'move' &&
          typeof (m as { id?: unknown }).id === 'string',
      )
    )
  )
    delete table.heldPlay;
  // The dilemma stack holds cards only during an attempt (#1170). A save with stack cards and no
  // attempt, such as one from before #1170, sends them to the bottom of the dilemma pile, face down.
  if (!table.attempt && table.dilemmaStack.length) {
    table.dilemmaPile = [
      ...table.dilemmaPile,
      ...table.dilemmaStack.map((c) => ({ ...c, face: ZONE_FACE.dilemmaPile, stopped: undefined })),
    ];
    table.dilemmaStack = [];
  }
  // A timed change keyed to a dilemma (#1956) loads only while that dilemma is faced.
  return pruneOutOfPlay(pruneDilemmaTimed(table));
}

// Turns saved tables back into tables, with the card rows of `dealtDeck`. A saved zone or mission
// slot that two saved tables share turns into one object, so the restored undo and redo tables
// share their unchanged fields as the tables in memory did. Throws `MissingKeyError` for a key that
// is not in the deck, and a `TypeError` for a table of the wrong shape.
function tableRestorer(dealtDeck: DeckList) {
  let maxInstanceId = 0;
  const restore = (saved: SavedCardInstance): CardInstance => {
    const { key, crew, placedOn, named, keptAffiliation, ...rest } = saved;
    const entry = dealtDeck[key];
    if (!entry?.row) throw new MissingKeyError();
    maxInstanceId = Math.max(maxInstanceId, instanceNumber(saved.id));
    return {
      ...rest,
      card: { ...entry.row },
      ...(crew ? { crew: crew.map(restore) } : {}),
      ...(placedOn ? { placedOn: placedOn.map(restore) } : {}),
      // The name a card named (#1789): kept when it is a title, dropped alone otherwise.
      ...(typeof named === 'string' && named ? { named } : {}),
      // The affiliation a card became (#2025): kept when it is a word of the card data, dropped alone otherwise; the
      // table's prune drops it from a card outside play.
      ...(typeof keptAffiliation === 'string' && /^[a-z][a-z' -]*$/.test(keptAffiliation) ? { keptAffiliation } : {}),
    };
  };
  const restoreResolvingCard = (saved: unknown): CardInstance[] => {
    if (!isObject(saved) || typeof saved.id !== 'string' || typeof saved.key !== 'string') return [];
    try {
      return [restore(saved as SavedCardInstance)];
    } catch (error) {
      if (error instanceof MissingKeyError || error instanceof TypeError) return [];
      throw error;
    }
  };
  // The resolving zone (#2594): a list, or one card or null as a save before version 6 and its history's deltas hold it.
  const restoreResolving = (saved: unknown): CardInstance[] =>
    Array.isArray(saved) ? saved.flatMap(restoreResolvingCard) : restoreResolvingCard(saved);
  const zones = new WeakMap<object, CardInstance[]>();
  const slots = new WeakMap<object, MissionSlot>();
  const cached = <S extends object, T>(cache: WeakMap<object, T>, saved: S, convert: (s: S) => T): T => {
    let value = cache.get(saved);
    if (value === undefined) cache.set(saved, (value = convert(saved)));
    return value;
  };
  const restoreTable = (saved: SavedTable): TableState => {
    const restored: any = { ...saved };
    for (const zone of FLAT_ZONES) {
      if (zone in saved) restored[zone] = cached(zones, saved[zone], (cards) => cards.map(restore));
    }
    // The resolving zone (#1727, #2594): a malformed card, or one whose key is not in the deck, drops alone and the
    // rest of the save stays. A save from before #1727 has none.
    if ('resolving' in saved) restored.resolving = restoreResolving(saved.resolving);
    if (saved.missions) {
      restored.missions = saved.missions.map((slot) =>
        cached(slots, slot, (s) => mapTable({ missions: [s] }, restore).missions[0] as MissionSlot),
      );
    }
    // A top-level field that an older save lacks takes its default.
    return repairTable({ ...initialTableState, ...restored });
  };
  return { restoreTable, maxInstanceId: () => maxInstanceId };
}

// Returns the restored game, or null when the save must be dropped: bad JSON, an unknown
// version, a builder save whose deck no longer matches `currentDeck`, or a card whose key is not
// in the saved deck. A Drive save is trusted as it is, with no Drive call.
// `historyJson` is the saved undo and redo histories (#1401). A history that does not fit the save is
// dropped, and the game restores with empty histories, as a save with no history does.
export function fromSavedGame(json: string, currentDeck: DeckList, historyJson?: string | null): RestoredGame | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObject(parsed)) return null;
  const save = migrate(parsed);
  if (!save || !isObject(save.table) || !isObject(save.dealtDeck)) return null;
  if (save.source !== 'builder' && save.source !== 'drive') return null;
  if (save.source === 'builder' && fingerprint(save.dealtDeck) !== fingerprint(currentDeck ?? {})) return null;

  const dealtDeck = save.dealtDeck;
  const restorer = tableRestorer(dealtDeck);
  let table: TableState;
  try {
    table = restorer.restoreTable(save.table);
  } catch (error) {
    if (error instanceof MissingKeyError || error instanceof TypeError) return null;
    throw error;
  }
  const log = restoredLog(save.log);

  let undo: TableState[] = [];
  let redo: RedoStep[] = [];
  const history = historyJson ? rebuildSavedHistory(save.table, historyJson, log, migratedSavedEntry) : null;
  if (history) {
    try {
      undo = history.undo.map(restorer.restoreTable);
      redo = history.redo.map((step) => ({ entry: step.entry, table: restorer.restoreTable(step.table) }));
    } catch (error) {
      if (!(error instanceof MissingKeyError || error instanceof TypeError)) throw error;
      undo = [];
      redo = [];
    }
  }
  // A save before version 7 (#3260) takes the addresses of version 7 first; then a save of version 2 to 5 (#2220,
  // #2594) takes the effects in progress it lacks from the record, which it finds by those addresses.
  const version = typeof parsed.version === 'number' ? parsed.version : SAVED_GAME_VERSION;
  const addressed = version < 7 ? withSavedTargets({ table, log, undo, redo }) : { table, log, undo, redo };
  const game = version < 6 ? withSavedEffects(addressed, version) : addressed;
  return {
    table: game.table,
    dealtDeck,
    ...(isObject(save.plainDeck) ? { plainDeck: save.plainDeck as DeckList } : {}),
    source: save.source,
    ...(save.driveFileId ? { driveFileId: save.driveFileId } : {}),
    ...(save.dilemmaDriveFileId ? { dilemmaDriveFileId: save.dilemmaDriveFileId } : {}),
    ...(typeof save.driveFileName === 'string' && save.driveFileName ? { driveFileName: save.driveFileName } : {}),
    log: game.log,
    undo: game.undo,
    redo: game.redo,
    maxInstanceId: restorer.maxInstanceId(),
  };
}
