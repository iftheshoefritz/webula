// The game half of the instruction kind `combat` (#3226, #3167): its run, its prompt, and its records with their check
// and log text. Its data half is `src/lib/instructions/combat.ts`; the queries it shares with `join`, `preventEngagement`
// and the readers outside a stage are in `../combat.ts`.
//
// The verb begin combat of the shared interpreter (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14), the
// stages of a `combat` instruction (`CombatInstruction` in `src/lib/instructions/combat.ts`). Combat is resolved by
// hand (#2648): the table does the player's half, and the opponent's total comes in through the one input `opponentTotal`, so a modelled
// opponent (#2242) can supply it later. "Choose one of your personnel present with one or more of an opponent's
// personnel … The combat involves all of your unstopped personnel there" (p. 13): the opponent's personnel are not on
// the table, so the player's pick of the group confirms they are there.
//
// The group is one away team or one ship's crew: "If a card is aboard a ship, it is present with" only the cards on
// that ship (Other Important Rules › Present, p. 13). The begin record fixes the involved personnel by instance id, so
// a later stop or move does not change who was involved, and an undo, a redo and a reload agree.
//
// The end stops them on the set primitive of the verb stop (`setStatus`): "When combat ends, all your personnel who
// were involved are stopped." (p. 14).
//
// An engagement (#2650, Other Important Rules › Engagements, p. 14) runs on the same stages: the begin picks one staffed
// ship of the player's (`isStaffed`), its record lists the involved ships (`ships`, a list a later join can add to) and
// the personnel aboard; the total is the ships' Weapons; the end stops the ships and their personnel. "That ship is
// Weapons +1" is a change on the table's `turnTimed` that the end removes, so it holds for the engagement only.

import type { CombatInstruction } from '../../../../../lib/effectSteps';
import type { TimedChange } from '../../../../../lib/modifiers/model';
import type { ResolveStep } from '../../ResolvingPanel';
import { cannotBeStoppedOn, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import {
  beginGroupsOf,
  beginTotalOf,
  combatAddedOf,
  combatGroupText,
  combatInProgressOf,
  combatKeyOf,
  engagementShipText,
  personnelInPlay,
  shipsInPlay,
  type CombatBeginRecord,
} from '../combat';
import { resolvingTopRecord } from '../effectInProgress';
import { moveCards } from '../move';
import { recordsSoFar } from '../pending';
import { isIndex, isNames, type CombatResult, type EffectStepRecord } from '../record/entries';
import { cardName, missionName } from '../record/entryFor';
import { setStatus, setUntil } from '../stop';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The records of the stages of a combat (#2649).
 *
 * `combat`, the begin: the mission by slot and by name, the ship whose crew is the group (none for the away team), and
 * the personnel involved, fixed at the begin, by instance id and by name. An engagement's begin (#2650) lists its ships
 * by instance id in `ships`, the begun one first (a later join adds one), `ship` names the begun one, the personnel are
 * those aboard, and `weapons` is the begun ship's change for the engagement only. `compare` (#2736): the attribute the
 * combat totals, cost instead of Strength.
 *
 * `combatResult`: its mission slot, the player's total, the opponent's, and who won; a tie has no winner. A result and an
 * end name the slot, so a stage in an entry of its own (`orderEffect`) gives its event. `byHand`: the part of "If you
 * win, …" the player does by hand, on a win (#2676), or of "Otherwise, …", on a loss or a tie (#3070). `added` (#2655):
 * the additions to the player's total, which `total` holds, Vision of Violence's Strength. `engagement`: of an
 * engagement (#2650), the Weapons of the player's ships against the opponent's Shields. `involved`, `cards` and `ships`
 * (#2651): the begin's, which "When you win combat … involving …" reads; a save from before #2651 records none.
 * `returned` (#2736), of a prevented combat: the involved personnel it returned to the hand, by name. `by` (#3069): the
 * player's own card that prevented the engagement; no totals were compared, so `opponent` is 0.
 *
 * `combatEnd`: its mission slot, and the involved personnel it stopped, by name; none left: empty. `engagement`: of an
 * engagement (#2650), whose end stops the involved ships too.
 */
export type CombatRecord =
  | {
      step: 'combat';
      missionIndex: number;
      mission: string;
      ship?: string;
      involved: string[];
      cards: string[];
      ships?: string[];
      weapons?: number;
      compare?: 'cost';
    }
  | {
      step: 'combatResult';
      engagement?: true;
      missionIndex: number;
      total: number;
      opponent: number;
      result: CombatResult;
      involved?: string[];
      cards?: string[];
      ships?: string[];
      byHand?: string;
      added?: number;
      returned?: string[];
      by?: string;
    }
  | { step: 'combatEnd'; engagement?: true; missionIndex: number; cards: string[] };

/** The name of a combat stage's record (#2649), by the stage its instruction leads. */
export const combatRecordName = (step: CombatInstruction): CombatRecord['step'] =>
  step.stage === 'result' ? 'combatResult' : step.stage === 'end' ? 'combatEnd' : 'combat';

/** "The player with the higher total is the winner. If the totals are tied, there is no winner." (p. 14) */
export const combatResultOf = (total: number, opponent: number): CombatResult =>
  total > opponent ? 'won' : total < opponent ? 'lost' : 'tied';

/** The change for the engagement only of `begin` (#2650), "That ship is Weapons +1", on its first ship, by `by`. */
const engagementChangeOf = (begin: CombatBeginRecord, by: Pick<TimedChange, 'title' | 'sourceId'>): TimedChange | null =>
  begin.ships?.length && begin.weapons ? { ...by, targetId: begin.ships[0], changes: { weapons: begin.weapons } } : null;

/** The table less the additions to the total of the combat `begin` began, at its end (#2655). */
function withoutCombatAdditions(table: TableState, begin: CombatBeginRecord): TableState {
  const key = combatKeyOf(begin);
  const left = (table.combatTotals ?? []).filter((a) => a.combat !== key);
  if (left.length === (table.combatTotals ?? []).length) return table;
  const { combatTotals: _gone, ...rest } = table;
  return left.length ? { ...rest, combatTotals: left } : rest;
}

/**
 * The input of a combat stage: the group of the begin, and the opponent's total of the result; with it, of a
 * `preventable` combat the player is about to win (#2736), whether the opponent prevents it.
 */
export interface CombatInput {
  missionIndex?: number;
  shipId?: string;
  opponentTotal?: number;
  opponentPrevents?: boolean;
}

/**
 * Runs the combat stage `step` leads on `table`, with the effect's records so far: null when the input does not fit,
 * so a stale dispatch changes nothing.
 */
export function runCombat(
  table: TableState,
  step: CombatInstruction,
  input: CombatInput,
  records: readonly EffectStepRecord[],
  by?: Pick<TimedChange, 'title' | 'sourceId'>,
  costShip?: string,
  sourceId?: string,
): { table: TableState; record: CombatRecord } | null {
  if (!step.stage) {
    const group = beginGroupsOf(table, step, costShip, records, sourceId).find(
      (g) => g.missionIndex === input.missionIndex && g.shipId === input.shipId,
    );
    if (!group) return null;
    const record: CombatBeginRecord = {
      step: 'combat',
      missionIndex: group.missionIndex,
      mission: missionName(table, group.missionIndex),
      ...(group.shipId ? { ship: cardName(table, group.shipId) } : {}),
      involved: group.involved.map((c) => c.id),
      cards: group.involved.map((c) => cardName(table, c.id)),
      ...(step.compare && !step.engagement ? { compare: step.compare } : {}),
      ...(step.engagement && group.shipId
        ? { ships: [group.shipId], ...(step.engagement.weapons ? { weapons: step.engagement.weapons } : {}) }
        : {}),
    };
    const change = by ? engagementChangeOf(record, by) : null;
    return { table: change ? setUntil(table, change, true) : table, record };
  }
  const begin = combatInProgressOf(records);
  if (!begin) return null;
  if (step.stage === 'result') {
    const opponent = input.opponentTotal;
    if (typeof opponent !== 'number' || !Number.isFinite(opponent) || opponent < 0) return null;
    const total = beginTotalOf(table, begin);
    const added = combatAddedOf(table, begin);
    const won = combatResultOf(total, opponent);
    // "When you are about to win, your opponent may prevent this combat and return each personnel involved to their
    // owners' hands." (#2736): only a preventable combat the player is about to win takes the input.
    if (input.opponentPrevents !== undefined && (typeof input.opponentPrevents !== 'boolean' || !step.preventable || won !== 'won'))
      return null;
    const result: CombatResult = input.opponentPrevents ? 'prevented' : won;
    const inPlay = personnelInPlay(table);
    const returned = result === 'prevented' ? begin.involved.filter((id) => inPlay.has(id)) : [];
    const after = returned.length ? moveCards(table, returned, { to: 'hand' }) : table;
    if (!after) return null;
    return {
      table: after,
      record: {
        step: 'combatResult',
        ...(begin.ships ? { engagement: true as const } : {}),
        missionIndex: begin.missionIndex,
        total,
        // The additions to the total (#2655), which `total` holds, so the log says where the total came from.
        ...(added ? { added } : {}),
        opponent,
        result,
        // The begin's cards (#2651), so the result's event names them in an entry of its own.
        involved: begin.involved,
        cards: begin.cards,
        ...(begin.ships ? { ships: begin.ships } : {}),
        ...(result === 'won' && step.ifWinByHand ? { byHand: step.ifWinByHand } : {}),
        ...((result === 'lost' || result === 'tied') && step.otherwiseByHand ? { byHand: step.otherwiseByHand } : {}),
        ...(result === 'prevented' ? { returned: returned.map((id) => cardName(table, id)) } : {}),
      },
    };
  }
  const inPlay = personnelInPlay(table);
  // The additions to the total end with the combat (#2655).
  table = withoutCombatAdditions(table, begin);
  if (!begin.ships) {
    const ids = begin.involved.filter((id) => inPlay.has(id) && !inPlay.get(id)!.stopped && !cannotBeStoppedOn(table, id));
    return {
      table: setStatus(table, ids, { stopped: true }),
      record: { step: 'combatEnd', missionIndex: begin.missionIndex, cards: ids.map((id) => cardName(table, id)) },
    };
  }
  // An engagement's end (#2650): "all your ships and all your personnel that were involved are stopped" (p. 14), the
  // ships still in play and the personnel aboard them, those of the begin and any that came aboard since. The change for
  // the engagement only ends with it.
  const ships = shipsInPlay(table);
  const involvedShips = begin.ships.flatMap((id) => ships.get(id) ?? []);
  const personnel = [...new Set([...begin.involved, ...involvedShips.flatMap((s) => (s.crew ?? []).map((c) => c.id))])];
  const ids = [...involvedShips.map((s) => s.id), ...personnel.filter((id) => inPlay.get(id)?.card?.type === 'personnel')].filter(
    (id) => !(ships.get(id) ?? inPlay.get(id))?.stopped && !cannotBeStoppedOn(table, id),
  );
  const change = by ? engagementChangeOf(begin, by) : null;
  const at = change
    ? (table.turnTimed ?? []).findIndex(
        (c) => c.sourceId === change.sourceId && c.targetId === change.targetId && c.changes.weapons === change.changes.weapons,
      )
    : -1;
  const ended = at < 0 ? table : { ...table, turnTimed: (table.turnTimed ?? []).filter((_, i) => i !== at) };
  return {
    table: setStatus(ended, ids, { stopped: true }),
    record: { step: 'combatEnd', engagement: true, missionIndex: begin.missionIndex, cards: ids.map((id) => cardName(table, id)) },
  };
}

/**
 * Runs a combat stage that leads its stage (#2649): each of its stages leads its own, and reads the begin from the
 * effect's records so far. An engagement's change for the engagement only (#2650) is the order's, by its card.
 */
function runCombatStage(step: CombatInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead) return null;
  const { subject } = stage;
  const by = subject.kind === 'order' ? { title: subject.pending.name, sourceId: subject.pending.id } : undefined;
  // The Killers Are Here (#2737): "that ship", the one the order's cost recorded.
  const costShip = subject.kind === 'order' ? (subject.pending.ship ?? '') : undefined;
  // Metreon Cloud's "at this mission", Limara'Son's "involving this personnel" (#3068): the ability's own card.
  const source =
    subject.kind === 'trigger'
      ? subject.pending.target.source
      : subject.kind === 'order' || subject.kind === 'play'
        ? subject.pending.id
        : undefined;
  const ran = runCombat(stage.table, step, input, recordsSoFar(stage.start, subject), by, costShip, source);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The prompt of a stage that a combat leads: the begin's group chips, the result panel, and the end's confirm. */
function combatPrompt(
  step: CombatInstruction,
  { table, send, sourceId, played, pendingOrder, pendingTrigger, optionPick, setOptionPick }: PromptContext,
): ResolveStep | undefined {
  // The verb begin combat (#2649): the records of the effect so far hold its begin. An engagement
  // (#2650) offers the player's staffed ships, totals their Weapons against the opponent's Shields, and stops the
  // ships with their personnel at the end.
  const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? played?.steps ?? resolvingTopRecord(table)?.steps ?? [];
  const engagement = !!step.engagement;
  const what = engagement ? 'engagement' : 'combat';
  if (!step.stage) {
    // The groups as chips, the first chosen at first, and the personnel the chosen one involves.
    // A begin tied to its own card (#3068): the order's, the trigger's or the play's card.
    const beginSource = pendingOrder?.id ?? pendingTrigger?.target.source ?? played?.id ?? sourceId;
    const groups = beginGroupsOf(table, step, pendingOrder ? (pendingOrder.ship ?? '') : undefined, records, beginSource);
    const chosen = optionPick !== undefined && groups[optionPick] ? optionPick : 0;
    const group = groups[chosen];
    const ship = engagement && group?.shipId ? findInstanceAnywhere(table, group.shipId)?.instance : undefined;
    return {
      step: 'orderCost',
      task: engagement
        ? `Begin an engagement involving your ${step.involving.testText}, at ${
            step.source === 'atMission' ? "this mission, where an opponent's ship is" : "a mission where an opponent's ship is"
          }${step.engagement?.weapons ? `. That ship is Weapons +${step.engagement.weapons}` : ''}`
        : `Begin combat involving ${step.source === 'involved' ? 'this personnel' : `your ${step.involving.testText}`}, where an opponent's personnel are present with them`,
      action: engagement ? 'Begin engagement' : 'Begin combat',
      count: 0,
      noPick: true,
      each: true,
      cards: [...(ship ? [ship] : []), ...(group?.involved ?? [])],
      options: groups.map((g, i) => ({
        text: engagement ? engagementShipText(table, g) : combatGroupText(table, g),
        chosen: i === chosen,
        onChoose: () => setOptionPick(i),
      })),
      onPay: () => {
        if (!group) return;
        setOptionPick(undefined);
        send({ missionIndex: group.missionIndex, ...(group.shipId ? { shipId: group.shipId } : {}) });
      },
    };
  }
  const begin = combatInProgressOf(records);
  // An engagement's ships first, then the personnel the begin involved and any aboard its ships since.
  const ships = (begin?.ships ?? []).flatMap((id) => findInstanceAnywhere(table, id)?.instance ?? []);
  const ids = [...new Set([...(begin?.involved ?? []), ...ships.flatMap((s) => (s.crew ?? []).map((c) => c.id))])];
  const personnel = ids.flatMap((id) => {
    const found = findInstanceAnywhere(table, id)?.instance;
    return found && found.card?.type === 'personnel' ? [found] : [];
  });
  if (step.stage === 'result')
    return {
      step: 'combatResult',
      ...(engagement ? { engagement: true as const } : {}),
      mission: begin?.mission ?? '',
      involved: engagement ? ships : personnel,
      total: begin ? beginTotalOf(table, begin) : 0,
      ...(begin?.compare ? { compare: begin.compare } : {}),
      ...(step.preventable ? { prevent: step.preventable.text } : {}),
      onResult: (opponentTotal, opponentPrevents) => send({ opponentTotal, ...(opponentPrevents ? { opponentPrevents } : {}) }),
    };
  const result = [...records].reverse().find((r) => r.step === 'combatResult' && 'result' in r);
  const byHand = result && 'result' in result && result.byHand ? `By hand: ${result.byHand}. ` : '';
  const outcome =
    result && 'result' in result
      ? result.result === 'prevented' && result.by
        ? `${result.by} prevented the ${what}. `
        : result.result === 'prevented'
          ? `Your opponent prevented the ${what}, ${result.total} to ${result.opponent}: no winner. `
          : result.result === 'tied'
            ? `The ${what} is tied, ${result.total} to ${result.opponent}: no winner. ${byHand}`
            : `You ${result.result === 'won' ? 'won' : 'lost'} the ${what}, ${result.total} to ${result.opponent}. ${byHand}`
      : '';
  return {
    step: 'orderCost',
    task: engagement
      ? `${outcome}The engagement ends: all your ships and all your personnel that were involved are stopped`
      : result && 'result' in result && result.result === 'prevented'
        ? `${outcome}The personnel involved are back in your hand, so no one is stopped`
        : `${outcome}Combat ends: all your personnel who were involved are stopped`,
    action: engagement ? 'End engagement' : 'End combat',
    count: 0,
    noPick: true,
    each: true,
    cards: [...ships, ...personnel].filter((c) => !c.stopped),
    onPay: () => send({}),
  };
}

/** The game half of `combat`. */
export const combatRunner: InstructionRunner<CombatInstruction, CombatRecord> = {
  recordName: combatRecordName,
  leadsWithoutInput: () => false,
  run: runCombatStage,
  prompt: combatPrompt,
  records: {
    combat: {
      isValid: (s) =>
        isIndex(s.missionIndex) &&
        typeof s.mission === 'string' &&
        (s.ship === undefined || typeof s.ship === 'string') &&
        isNames(s.involved) &&
        isNames(s.cards) &&
        (s.ships === undefined || isNames(s.ships)) &&
        (s.weapons === undefined || (typeof s.weapons === 'number' && Number.isFinite(s.weapons))) &&
        (s.compare === undefined || s.compare === 'cost'),
      // Combat (#2649): "began combat at Moab IV, involving Lupaza", "won the combat, 12 to 9", "stopped Lupaza". A win
      // with a part done by hand (#2676): "won the combat, 12 to 9: by hand, randomly kill an opponent's personnel involved".
      // An engagement (#2650): "began an engagement at Moab IV with I.K.S. Lukara (Weapons +1), involving Worf", "won the
      // engagement, 9 to 7", "engagement ended: stopped I.K.S. Lukara and Worf".
      clauses: (s) => [
        s.ships
          ? `began an engagement at ${s.mission} with ${s.ship ?? 'a ship'}${s.weapons ? ` (Weapons +${s.weapons})` : ''}${
              s.cards.length ? `, involving ${cardsText(s.cards)}` : ''
            }`
          : `began combat at ${s.mission}${s.ship ? ` with the crew of ${s.ship}` : ''}, involving ${cardsText(s.cards)}`,
      ],
    },
    combatResult: {
      isValid: (s) =>
        (s.engagement === undefined || s.engagement === true) &&
        isIndex(s.missionIndex) &&
        isIndex(s.total) &&
        typeof s.opponent === 'number' &&
        Number.isFinite(s.opponent) &&
        (s.result === 'won' || s.result === 'lost' || s.result === 'tied' || s.result === 'prevented') &&
        (s.returned === undefined || isNames(s.returned)) &&
        (s.by === undefined || typeof s.by === 'string') &&
        (s.involved === undefined || isNames(s.involved)) &&
        (s.cards === undefined || isNames(s.cards)) &&
        (s.ships === undefined || isNames(s.ships)) &&
        (s.byHand === undefined || typeof s.byHand === 'string') &&
        (s.added === undefined || (typeof s.added === 'number' && Number.isFinite(s.added))),
      clauses: (s) => {
        const what = s.engagement ? 'engagement' : 'combat';
        const byHandText = s.byHand ? `: by hand, ${s.byHand}` : '';
        // The additions to the total (#2655): "won the combat, 11 to 9 (6 added to the total)".
        const addedText = s.added ? ` (${s.added} added to the total)` : '';
        return [
          s.result === 'prevented' && s.by
            ? `${s.by} prevented the ${what}`
            : s.result === 'prevented'
              ? `the opponent prevented the ${what}, ${s.total} to ${s.opponent}${addedText}: no winner${
                  s.returned?.length ? `; returned ${cardsText(s.returned)} to hand` : ''
                }`
              : s.result === 'tied'
                ? `tied the ${what}, ${s.total} to ${s.opponent}${addedText}: no winner${byHandText}`
                : `${s.result === 'won' ? 'won' : 'lost'} the ${what}, ${s.total} to ${s.opponent}${addedText}${byHandText}`,
        ];
      },
    },
    combatEnd: {
      isValid: (s) => (s.engagement === undefined || s.engagement === true) && isIndex(s.missionIndex) && isNames(s.cards),
      clauses: (s) => {
        const what = s.engagement ? 'engagement' : 'combat';
        return [s.cards.length ? `${what} ended: stopped ${cardsText(s.cards)}` : `${what} ended: stopped no one`];
      },
    },
  },
};
