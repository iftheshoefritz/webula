// The game events of a log entry (#1903, part 1 of #1867): what one entry of the effective log did, in the
// vocabulary of the trigger rows (`GameEvent` in `src/lib/triggers/model.ts`). The events derive from the entry
// alone, and the table it left supplies the card instances, so an undo, a redo and a reload agree, as with
// `pendingPlayEffectOf`. Most entries name cards by display name; the table finds the instance again where it
// still holds it, and an event keeps the name alone where it does not.
//
// The readers of one entry are exported for `savedTargetMigration.ts` too (#3260), whose frozen copy of `entryEvents`
// calls them in the order of version 6, to convert an old save's addresses. Nothing else calls that copy.
//
// `entryEvents` asks the registry of the game halves of the event kinds (`game/events/`, #3257) and names no kind: a
// kind moved into a module reads its events there, and the rest are behind the registry's temporary entry `unmoved`,
// which calls the readers of this file.

import { cardDisplayName } from '../../../lib/cardCount';
import { rowCardTitleOf } from '../../../lib/cardTitle';
import { dilemmaRequiredSkills, dilemmaRequiresSkill, dilemmaRequirementsUnmet } from '../../../lib/dilemmaBot/pile/requiresSkill';
import {
  STEP_OF_EVENT,
  type GameEvent,
  type GameEventCard,
  type GameEventOf,
  type GameEventSegment,
  type RevealedDilemmaFacts,
} from '../../../lib/triggers/model';
import {
  costRecordStopped,
  entrySegment,
  moveEffects,
  type PlayEffectRecord,
  type RecordEntry,
  type RecordMove,
} from './game/record/entries';
import { pendingDilemmaActionOf, pendingOvercomeIndexOf, pendingReturnIndexOf, revealedPileAttemptOf } from './attempt';
import { attemptingCards, facedDilemmaOf, findInstanceAnywhere, type CardInstance, type TableState } from './tableReducer';
import { eventModules, type EntryEventsContext } from './game/events';
import { dilemmaRemoved, insteadRemoved } from './game/events/cardVerbs';
import {
  locatedCards,
  missionName,
  nameOf,
  namedCards,
  names,
  onTable,
  stoppedByPlayer,
  withAttemptInProgress,
  type Located,
} from './game/events/shared';

// The top card of the facing stack, revealed by this flip: face up, named by the entry, in `'face'`.
export function revealedEvent(table: TableState, entry: Extract<RecordEntry, { kind: 'flip' }>): GameEvent | null {
  const top = table.dilemmaStack[0];
  if (table.attempt?.phase !== 'face' || !top || top.face !== 'up') return null;
  const name = nameOf(top);
  if (!Array.isArray(entry.cards) || !entry.cards.some((c) => c?.face === 'up' && c.name === name)) return null;
  const snapshot = table.attempt.revealSnapshot;
  const picks = snapshot && snapshot.dilemmaId === top.id && Array.isArray(snapshot.picks) ? snapshot.picks.map(names) : [];
  return dilemmaRevealedEventOf(table, top, picks);
}

/** The `dilemmaRevealed` event of `top`, the revealed top card of the facing stack, with the kept `picks`, by name. */
export function dilemmaRevealedEventOf(table: TableState, top: CardInstance, picks: string[][]): GameEventOf<'dilemmaRevealed'> {
  const revealed = revealedDilemmasOf(table);
  const facing = facingPersonnelOf(table, top);
  return {
    kind: 'dilemmaRevealed',
    dilemma: { id: top.id, name: nameOf(top) },
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    picks,
    ...(top.card ? { cardTitle: rowCardTitleOf(top.card) } : {}),
    ...(table.attempt ? { missionIndex: table.attempt.missionIndex } : {}),
    ...(revealed ? { revealed } : {}),
    ...(facing ? { facing } : {}),
  };
}

// The personnel who face `top` in a bot attempt (#2141): those unstopped in its reveal snapshot, by name. A stop after
// the reveal does not take a personnel out: "Each copy of that dilemma this personnel faces". Undefined outside a bot
// attempt or with no snapshot of `top`.
function facingPersonnelOf(table: TableState, top: CardInstance): GameEventOf<'dilemmaRevealed'>['facing'] {
  const { attempt } = table;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || attempt.botSpend === undefined || !snapshot || snapshot.dilemmaId !== top.id) return undefined;
  return snapshot.personnel.flatMap((p) => {
    const instance = p.stopped ? undefined : findInstanceAnywhere(table, p.id)?.instance;
    return instance ? [{ id: p.id, name: nameOf(instance) }] : [];
  });
}

// The dilemmas a bot attempt revealed (#2140), in order (`Attempt.botRevealed`), each with its printed cost and whether
// it requires a skill, read once and only when a row asks: "a cost of 1 or more and does not require a skill" (Sigma
// Iotia II). Undefined outside a bot attempt, so a game by hand never qualifies. A dilemma that cannot be read against
// the attempt requires a skill, as it qualifies for nothing.
function revealedDilemmasOf(table: TableState): RevealedDilemmaFacts[] | undefined {
  const attempt = table.attempt;
  if (!attempt || attempt.botSpend === undefined) return undefined;
  let pileAttempt: ReturnType<typeof revealedPileAttemptOf> | null = null;
  const pileAttemptOf = () => (pileAttempt ??= revealedPileAttemptOf(table));
  return (attempt.botRevealed ?? []).flatMap((id) => {
    const card = findInstanceAnywhere(table, id)?.instance.card;
    if (!card) return [];
    const n = Number(card.cost);
    let requires: boolean | undefined;
    let skills: string[] | undefined;
    let unmet: boolean | undefined;
    return [
      {
        id,
        cost: Number.isFinite(n) ? n : 0,
        get requiresSkill() {
          if (requires === undefined) {
            const read = pileAttemptOf();
            requires = !read || dilemmaRequiresSkill(card, read);
          }
          return requires;
        },
        // Montgomery Scott Relic (#2827): a dilemma that cannot be read against the attempt requires none.
        get requiredSkills() {
          if (skills === undefined) {
            const read = pileAttemptOf();
            skills = read ? dilemmaRequiredSkills(card, read) : [];
          }
          return skills;
        },
        // James T. Kirk Living Legend (#3024): a dilemma that cannot be read against the attempt has none unmet.
        get requirementsUnmet() {
          if (unmet === undefined) {
            const read = pileAttemptOf();
            unmet = !!read && dilemmaRequirementsUnmet(card, read);
          }
          return unmet;
        },
      },
    ];
  });
}

/**
 * The moment of the dilemma the table faces (#2075), or null when it faces none (`facedDilemmaOf`): the dilemma, the
 * attempted mission's slot and the unstopped personnel of the attempting group, at step `'dilemma.action'`. The
 * "When … facing a dilemma" responses wait for it.
 */
export function facingDilemmaEventOf(table: TableState): GameEvent | null {
  const faced = facedDilemmaOf(table);
  const attempt = table.attempt;
  if (!faced || !attempt) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'facingDilemma',
    dilemma: { id: faced.id, name: nameOf(faced) },
    missionIndex: attempt.missionIndex,
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    step: STEP_OF_EVENT.facingDilemma,
  };
}

/**
 * Step 3.b of a bot attempt (#2186), or null: "b. "When . . . dilemma . . . about to (be) reveal(ed)" triggers process.
 * c. Opponent reveals the top card of the dilemma stack to Active Player. d. "When . . . reveal" triggers process."
 * (Rulebook v4, Glossary › attempting missions, p. 16). It holds while the top card of the stack is face down and not
 * yet revealed (`Attempt.botRevealed`), the attempt is not failing, and some attempting personnel is unstopped: with
 * none, the rest of the stack is overcome and nothing is revealed. The dilemma has its id and no name, as the player
 * has not seen it. A game by hand has no 3.b: the owner chose bot attempts only. Derived, never stored, so an undo and
 * a reload restore the moment; the `flip` of Reveal ends it.
 */
export function aboutToRevealEventOf(table: TableState): GameEventOf<'aboutToRevealDilemma'> | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || attempt.failing || !top || top.face !== 'down') return null;
  if (attempt.botRevealed?.includes(top.id)) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  return {
    kind: 'aboutToRevealDilemma',
    dilemma: { id: top.id, name: 'a face-down dilemma' },
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    bot: true,
    step: STEP_OF_EVENT.aboutToRevealDilemma,
  };
}

/**
 * Step 3.g of the revealed dilemma of a bot attempt (#2185), or null: "f. Check dilemma for duplication, type, and cost.
 * If it fails any of these, it is overcome. Otherwise, the dilemma's cost is deducted from the total allowed. g. "When .
 * . . about to face . . . dilemma" triggers process." (Rulebook v4, Glossary › attempting missions, p. 16). It holds
 * while the face-up top card of the stack has its reveal snapshot and no action of its Resolve has applied (no
 * `applied`, no recorded choice, not resolved), and some attempting personnel is unstopped. The table runs the cost
 * check only for the bot, so a game by hand has no 3.g. `aboutToFaceTriggersOf` also drops it for a dilemma the cost
 * check overcame, a 3.d prevent prevented or a card returned, which is never faced. `faced` counts the dilemmas faced
 * in this attempt, this one included, from `log`: a dilemma prevented, returned or overcome at its reveal was not
 * faced. Derived, never stored, so an undo and a reload restore the moment.
 */
/**
 * The dilemmas beneath the attempted mission that no attempt faced this turn (#2187), each with its `dilemmatype`
 * lowercased: a `dilemmaResolved` entry of this turn faced its instance unless it prevented, returned or overcame it at
 * the reveal. Telle Macet's Aide's "a dual dilemma beneath this mission that this personnel has not faced this turn"
 * reads it: the table does not record who faced a dilemma, so a dilemma any attempt faced this turn is left out.
 */
export function underUnfacedOf(table: TableState, log: RecordEntry[]): (GameEventCard & { dilemmaType: string })[] {
  const attempt = table.attempt;
  if (!attempt) return [];
  const faced = new Set(
    log.flatMap((e) =>
      e.kind === 'dilemmaResolved' && e.turn === table.turn && typeof e.dilemmaId === 'string' && !(e.prevented || e.returned || e.overcome)
        ? [e.dilemmaId]
        : [],
    ),
  );
  return (table.missions[attempt.missionIndex]?.underMission ?? [])
    .filter((c) => c.card?.type === 'dilemma' && !faced.has(c.id))
    .map((c) => ({ id: c.id, name: nameOf(c), dilemmaType: String(c.card?.dilemmatype ?? '').toLowerCase() }));
}

export function aboutToFaceEventOf(table: TableState, log: RecordEntry[] = []): GameEventOf<'aboutToFaceDilemma'> | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  if (!snapshot || snapshot.dilemmaId !== top.id || snapshot.resolved || snapshot.overcome || snapshot.applied?.length || snapshot.chosen)
    return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  const revealed = attempt.botRevealed ?? [];
  const before = revealed.slice(0, Math.max(0, revealed.indexOf(top.id)));
  const unfaced = new Set(
    log.flatMap((e) =>
      e.kind === 'dilemmaResolved' && !e.progress && typeof e.dilemmaId === 'string' && (e.prevented || e.returned || e.overcome)
        ? [e.dilemmaId]
        : [],
    ),
  );
  return {
    kind: 'aboutToFaceDilemma',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    faced: before.filter((id) => !unfaced.has(id)).length + 1,
    bot: true,
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    underUnfaced: underUnfacedOf(table, log),
    step: STEP_OF_EVENT.aboutToFaceDilemma,
  };
}

/**
 * The pending action of the revealed dilemma as an "about to" event (#2076), or null: the next action of its list after
 * the progress (`pendingDilemmaActionOf`), with its op, its personnel and its index, at step `'dilemma.action'`. It is
 * derived, never stored, and no log entry gives it, so no `stopped` or `killed` subscriber hears an action that has not
 * happened. Null once a prevent was used on that action: "If a card, action, or effect is prevented, no further
 * response actions to that card, action, or effect may be taken" (Rulebook v4, Glossary › actions › Response actions,
 * p. 15). `prevented`: the card that prevents the whole dilemma (`revealedPreventionOf`), which leaves it no pending action.
 */
export function aboutToEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || !top) return null;
  const pending = pendingDilemmaActionOf(table, prevented);
  // A captive freed into the attempt (#3189), or an exchange (#3310), is no action a personnel is about to suffer.
  if (
    !pending?.action.op ||
    pending.action.op === 'join' ||
    pending.action.op === 'aboard' ||
    pending.action.op === 'joinFromShip' ||
    attempt.revealSnapshot?.preventedActions?.some((p) => p.index === pending.index)
  )
    return null;
  let requires: boolean | undefined;
  return {
    kind: 'aboutTo',
    op: pending.action.op,
    cards: pending.action.ids.map((id) => {
      const instance = findInstanceAnywhere(table, id)?.instance;
      return { id, name: instance ? nameOf(instance) : '' };
    }),
    byDilemma: true,
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action: pending.index,
    dilemmaCost: Number(top.card?.cost) || 0,
    // Read once and only when a row asks (#2864), as `revealedDilemmasOf` reads it: a dilemma that cannot be read
    // against the attempt requires a skill.
    get dilemmaRequiresSkill() {
      if (requires === undefined) {
        const read = revealedPileAttemptOf(table);
        requires = !read || dilemmaRequiresSkill(top.card, read);
      }
      return requires;
    },
    step: STEP_OF_EVENT.aboutTo,
  };
}

/**
 * The pending overcome of the faced dilemma as an "about to be overcome" event (#2170, part C of #2087), or null: "4.
 * Overcoming Dilemmas a. After all dilemma actions are processed, if the Active Player has not been instructed to place
 * it somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16). The "When … about to be
 * overcome" responses answer it first, at step `'dilemma.aboutToOvercome'`. In a bot game, while the next action of
 * the revealed dilemma's Resolve is its overcome (`pendingOvercomeIndexOf`), so the stepped Resolve stops before it; in
 * a solo game, where the player moves dilemmas by hand, while the attempt faces the face-up top card of the stack,
 * before the player moves it (the owner's answer 4 on #2087). Derived, never stored.
 */
export function aboutToOvercomeEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  const bot = attempt.botSpend !== undefined;
  const action = bot ? pendingOvercomeIndexOf(table, prevented) : 0;
  if (action === null) return null;
  return {
    kind: 'aboutToOvercome',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action,
    ...(bot ? { bot: true as const } : {}),
    step: STEP_OF_EVENT.aboutToOvercome,
  };
}

/**
 * The pending return of the faced dilemma to the dilemma pile as an "about to be returned" event (#2491), or null:
 * Facing Dilemmas (p. 11), "Sometimes a dilemma will tell you to place it in a specific location, like back in your
 * opponent's dilemma pile (place such cards face up on the bottom of that pile)". The "When … about to be returned"
 * responses answer it first, at step `'dilemma.aboutToReturn'`, while the next action of the revealed dilemma's Resolve
 * is its own return (`pendingReturnIndexOf`), so the stepped Resolve stops before it. Only in a bot game: in a solo game
 * the player moves the dilemma by hand, and no return action is there to wait for. Derived, never stored.
 */
export function aboutToReturnEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.phase !== 'face' || attempt.botSpend === undefined || !top || top.face !== 'up') return null;
  const action = pendingReturnIndexOf(table, prevented);
  if (action === null) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'aboutToReturn',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action,
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    step: STEP_OF_EVENT.aboutToReturn,
  };
}

/**
 * The overcome of the dilemma a "When … about to be overcome" response exchanged for the faced one (#2170), from the
 * `exchangeDilemma` record of its use: The Trial Never Ended's "(The new dilemma is overcome.)". The faced dilemma went
 * to the dilemma pile, not beneath the mission, so it gives none.
 */
export function exchangedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const steps = Array.isArray(entry.effect?.steps) ? entry.effect.steps : [];
  return steps.flatMap((s) => {
    if (s?.step !== 'exchangeDilemma' || 'skipped' in s || typeof s.took !== 'string' || typeof s.mission !== 'string') return [];
    const { took, mission } = s;
    const missionIndex = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
    if (missionIndex < 0) return [];
    const [dilemma] = underMissionRun(table, missionIndex, [took]);
    return [overcomeEvent(dilemma, missionIndex, 'exchanged')];
  });
}

/**
 * The stops and unstops of an effect's records (#2315, #2347): one `stopped` for each record of the verb stop
 * (`game/instructions/stop.ts`), not by a dilemma, as a player's stop gives it (`stoppedByPlayer`); one `unstopped` for each record
 * of the verb unstop, each personnel found on the table. A record that stopped or unstopped no one, or skipped, gives
 * none.
 */
export function stoppedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'stopUsers') return stoppedByPlayer(table, names(s.cards));
    const cards = s.step === 'unstop' ? names(s.cards) : [];
    return cards.length ? [{ kind: 'unstopped', cards: namedCards(table, cards, onTable) }] : [];
  });
}

// The dilemma a 3.b prevent overcame before it was revealed (#2186, James T. Kirk Original Thinker), beneath the
// attempted mission, prevented by the trigger's card, as a 3.d prevent's Resolve gives it.
export function unrevealedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const steps = Array.isArray(entry.effect?.steps) ? entry.effect.steps : [];
  return steps.flatMap((s) => {
    if (
      s?.step !== 'unrevealedDilemma' ||
      'skipped' in s ||
      s.to !== 'overcome' ||
      typeof s.card !== 'string' ||
      typeof s.mission !== 'string'
    )
      return [];
    const { card, mission } = s;
    const missionIndex = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
    if (missionIndex < 0) return [];
    const [dilemma] = underMissionRun(table, missionIndex, [card]);
    return [{ ...overcomeEvent(dilemma, missionIndex, 'faced'), prevented: String(entry.card ?? '') }];
  });
}

// The events of a dilemma's Resolve: the Resolve, then each stop, kill, brig and take of command of its ops. An entry in progress
// (#2069), whose dilemma has actions left, gives only the stops, kills and brigs applied so far, so the step stays in
// the facing of the dilemma until its last action applies. Its first event is the moment it stopped at (#2075), while
// the table still faces its dilemma, so the "When … facing a dilemma" offers keep one address through its parts.
export function resolvedEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' }>): GameEvent[] {
  const facing = entry.progress ? facingDilemmaEventOf(table) : null;
  const events: GameEvent[] = entry.progress
    ? facing && facing.kind === 'facingDilemma' && facing.dilemma.id === entry.dilemmaId
      ? [facing]
      : []
    : [{ kind: 'dilemmaResolved', dilemma: { name: String(entry.dilemma ?? '') } }];
  return [...events, ...partEvents(table, entry)];
}

/**
 * The stop, kill and brig events of a `dilemmaContinued` entry (#2166): the parts of a dilemma recorded after another
 * entry came between them and its `dilemmaResolved` entry. The continuation follows that entry, whose offers stand
 * through it (`lastActionEntry`), so `pendingTriggersOf` adds these after the entry's own events. Shran In Archer's
 * Debt's stop by Command Decisions lands there once a Pass came between the choice and the stop.
 */
export function continuedEventsOf(table: TableState, entry: RecordEntry): GameEvent[] {
  return entry.kind === 'dilemmaContinued'
    ? withAttemptInProgress(table, partEvents(table, entry)).map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }))
    : [];
}

// The stops, kills, brigs and takes of command of a dilemma's entry or its continuation, and the stops of the prevents nested in it.
function partEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' | 'dilemmaContinued' }>): GameEvent[] {
  const events: GameEvent[] = [];
  // The dilemma that did it (#2166), by the instance id the entry records; a save from before #2166 may name none.
  const dilemma = typeof entry.dilemmaId === 'string' ? { dilemma: { id: entry.dilemmaId, name: String(entry.dilemma ?? '') } } : {};
  for (const op of Array.isArray(entry.ops) ? entry.ops : []) {
    const cards = names(op?.cards);
    if (!cards.length) continue;
    if (op.op === 'stop') events.push({ kind: 'stopped', cards: namedCards(table, cards, onTable), byDilemma: true, ...dilemma });
    if (op.op === 'kill')
      events.push({
        kind: 'killed',
        cards: namedCards(table, cards, (f) => f.place === 'discard'),
        byDilemma: true,
        ...dilemma,
      });
    if (op.op === 'brig')
      events.push({
        kind: 'brigged',
        cards: namedCards(table, cards, (f) => f.place === 'brig'),
        byDilemma: true,
        ...dilemma,
      });
    // Only a take of command loses command (#2452): a stop does not (Glossary › stopped, p. 19). A Resolve plays the
    // bot's pile, so the cause is the bot's.
    if (op.op === 'takeCommand')
      events.push({
        kind: 'commandLost',
        cards: namedCards(table, cards, (f) => f.place === 'commanded'),
        byDilemma: true,
        ...dilemma,
        owner: 'bot',
      });
  }
  // A prevent used between the dilemma's actions nests here, with the stop (#2083) or the kill (#2617) it did instead.
  for (const use of Array.isArray(entry.uses) ? entry.uses : [])
    if ('prevented' in use)
      events.push(
        ...stoppedByPlayer(table, insteadStopped(use.prevented)),
        ...costKills(table, insteadKilled(use.prevented)),
        ...insteadRemoved(table, use.prevented),
      );
  // A dilemma's removal from the game (#2974, Karyn Archer Displaced Descendant), each card found in the discard pile,
  // flagged. After the others, so an older save's records keep their addresses.
  for (const op of Array.isArray(entry.ops) ? entry.ops : [])
    if (op?.op === 'remove') events.push(...dilemmaRemoved(table, names(op.cards)));
  return events;
}

// The kill of a cost of the player's own personnel, of a trigger (#2397, Bridge Officer's Test) or an order (#2618, Left
// with No Choice): the verb kill's event, by the player, not by the dilemma.
export const costKills = (table: TableState, killed: unknown): GameEvent[] =>
  names(killed).length ? [{ kind: 'killed', cards: namedCards(table, names(killed), (f) => f.place === 'discard'), byDilemma: false }] : [];

// The run of dilemmas `named` beneath the mission of slot `missionIndex`, the last such run, as a move appends them, each
// with its instance id; by name alone where the table no longer holds the run.
function underMissionRun(table: TableState, missionIndex: number, named: string[]): GameEventCard[] {
  const under = table.missions[missionIndex]?.underMission ?? [];
  for (let i = under.length - named.length; i >= 0; i--) {
    if (named.every((name, k) => nameOf(under[i + k]) === name)) return named.map((name, k) => ({ id: under[i + k].id, name }));
  }
  return named.map((name) => ({ name }));
}

const overcomeEvent = (
  dilemma: GameEventCard,
  missionIndex: number,
  how: GameEventOf<'dilemmaOvercome'>['how'],
): GameEventOf<'dilemmaOvercome'> => ({
  kind: 'dilemmaOvercome',
  dilemma,
  missionIndex,
  how,
});

/**
 * The overcomes of a bot's finished Resolve (#2168, part A of #2087): the dilemma, when it went beneath the attempted
 * mission, "if the Active Player has not been instructed to place it somewhere, it is overcome" (Rulebook v4, Glossary ›
 * attempting missions, 4.a, p. 16), with the personnel its ops killed and stopped and the card that prevented it; and,
 * for an overcome over the spend (#1760), each of the `restUnder` after it, "along with any remaining dilemmas" (2.
 * Execute Orders › Facing Dilemmas, p. 12). A dilemma in progress, placed on the mission, in the core or returned to the
 * pile gives none.
 */
export function resolvedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' }>): GameEvent[] {
  if (entry.progress || typeof entry.went !== 'string' || !entry.went.startsWith('goes under ')) return [];
  const name = String(entry.dilemma ?? '');
  const snapshotId = table.attempt?.revealSnapshot?.dilemmaId;
  const slots = table.attempt ? [table.attempt.missionIndex] : table.missions.map((_, i) => i);
  // The slot and place of the dilemma beneath it: the snapshot's instance, else the last of its name.
  const found = slots
    .map((missionIndex) => {
      const under = table.missions[missionIndex]?.underMission ?? [];
      const byId = under.findIndex((c) => c.id === snapshotId);
      const at = byId >= 0 ? byId : under.findLastIndex((c) => nameOf(c) === name);
      return { missionIndex, under, at };
    })
    .find((f) => f.at >= 0);
  if (!found) return [];
  const { missionIndex, under, at } = found;
  const ops = Array.isArray(entry.ops) ? entry.ops : [];
  const by = (op: string) => ops.filter((o) => o?.op === op).flatMap((o) => names(o.cards));
  const killed = by('kill');
  const stopped = by('stop');
  const overCost = typeof entry.overcome === 'string';
  const rest = overCost && typeof entry.restUnder === 'number' ? under.slice(at + 1, at + 1 + entry.restUnder) : [];
  return [
    {
      ...overcomeEvent({ id: under[at].id, name }, missionIndex, overCost ? 'overCost' : 'faced'),
      ...(typeof entry.prevented === 'string' ? { prevented: entry.prevented } : {}),
      ...(killed.length ? { killed } : {}),
      ...(stopped.length ? { stopped } : {}),
    },
    ...rest.map((c) => overcomeEvent({ id: c.id, name: nameOf(c) }, missionIndex, 'overCost')),
  ];
}

/**
 * A solo game's overcome by hand (#2168): a move of a seen dilemma from the stack beneath the attempted mission while the
 * attempt faces dilemmas, the player's 4.a. A bot game overcomes by its Resolve, and the same move outside the facing is
 * a fix of the table.
 */
export function movedOvercomeEvents(table: TableState, move: RecordMove): GameEvent[] {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'face' || attempt.botSpend !== undefined) return [];
  if (move.from.kind !== 'dilemmaStack' || move.to.kind !== 'underMission' || move.to.mission !== missionName(table, attempt.missionIndex))
    return [];
  const seen = move.cards.filter((c): c is string => typeof c === 'string' && c !== '');
  return underMissionRun(table, attempt.missionIndex, seen).map((dilemma) => overcomeEvent(dilemma, attempt.missionIndex, 'faced'));
}

/**
 * Attempt done (#2168): the rest of the stack goes beneath the mission, each one overcome, not faced. "If all the
 * personnel you have attempting a mission are killed, stopped, or otherwise removed … the remaining dilemmas in your
 * opponent's dilemma stack are overcome" (Rulebook v4, 2. Execute Orders › Facing Dilemmas, p. 12). One action, with
 * one event per dilemma.
 */
export function endedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'attemptEnded' }>): GameEvent[] {
  const moved = names(entry.moved);
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === entry.mission);
  if (!moved.length || missionIndex < 0) return [];
  return underMissionRun(table, missionIndex, moved).map((dilemma) => overcomeEvent(dilemma, missionIndex, 'noOneLeft'));
}

// The personnel a prevent stopped in the prevented action's place (#2083, Escape): the card's stop, not the dilemma's.
export const insteadStopped = (prevented: { cards?: unknown; instead?: unknown } | undefined): string[] =>
  prevented?.instead === 'stop' ? names(prevented.cards) : [];

// The personnel a prevent killed in the prevented action's place (#2617, Twist of Fate): the card's kill, not the dilemma's.
export const insteadKilled = (prevented: { instead?: unknown; killedInstead?: unknown } | undefined): string[] =>
  prevented?.instead === 'killRandomPresent' ? names(prevented.killedInstead) : [];

// The kills of a bot dilemma's end-of-turn clause (#2191, Nanite Attack), by that dilemma, its offer's source.
export function placedDilemmaKills(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const killed = names(entry.placedDilemma?.killed);
  if (!killed.length) return [];
  const dilemma = typeof entry.target?.source === 'string' ? { dilemma: { id: entry.target.source, name: String(entry.card ?? '') } } : {};
  return [{ kind: 'killed', cards: namedCards(table, killed, (f) => f.place === 'discard'), byDilemma: true, ...dilemma }];
}

/**
 * The game events of `entry`, an entry of the effective log, read with `table`, the table it left (or one later,
 * whose instances it still finds), and `previous`, the entry before it, for the segment the turn left. A `move`
 * gives a `played` for each card it charged, and a ship's move by the order its event (each in its module,
 * `game/events/`); a Draw 7 starts the first turn. A change of segment, by the next-turn
 * button or by an attempt started in play and draw, ends the segment before it and starts the new one; the next
 * turn ends the last segment, starts the turn and its play and draw; the start of the discard segment ends the
 * turn (`turnEnding`). An entry from before a field existed gives the events it can: a move with no `plays` its
 * plays with no traits, an entry with no `segment` play and draw. Each event has its `step` (`STEP_OF_EVENT`, #2005).
 */
export function gameEventsOf(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  // Each event carries the step of the timing sequences it is (#2005).
  return withAttemptInProgress(table, entryEvents(entry, table, previous)).map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }));
}

// The events of the entry (#3257): each module of the registry's (`game/events/index.ts`), in its order, joined. A
// module reads the records of an effect the entry holds through `recordEvents`, every module's `fromRecord` joined.
function entryEvents(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  const context: EntryEventsContext = { previous, recordEvents: (effect, played) => effectRecordEventsOf(table, effect, played) };
  return eventModules().flatMap((m) => m.fromEntry(entry, table, context));
}

/** The events of an effect's records: each module's `fromRecord`, in the registry's order, joined. */
const effectRecordEventsOf = (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>): GameEvent[] =>
  eventModules().flatMap((m) => m.fromRecord?.(table, effect, played) ?? []);
