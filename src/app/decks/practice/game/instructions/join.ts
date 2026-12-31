// The game half of the instruction kind `join` (#3226, #3167): its run, its prompt, and its record with its check and
// log text. Its data half is `src/lib/instructions/join.ts`.
//
// A join (#2726, `JoinInstruction`) answers the begin from another effect, a trigger: it adds a staffed ship to the `ships` of
// the begin record of the engagement in progress, and the personnel aboard to its `involved`, so the total, the end's
// stop, the `inEngagement` span, an undo and a reload read one list. The record keeps its place among its effect's
// records, so the stages that count them do not move.

import type { JoinInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import type { TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import {
  engagementShipText,
  joinCandidatesOf,
  joinableEngagementOf,
  unstoppedPersonnel,
  withEngagementRecords,
  type CombatBeginRecord,
} from '../combat';
import { isIndex, isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The record of a ship that joined the engagement in progress (#2726): the mission by slot and by name, the ship, and the
 * personnel aboard it, by name. The begin's `ships` and `involved` take its ids, so every reader of the engagement sees it.
 */
export type JoinRecord = { step: 'join'; missionIndex: number; mission: string; ship: string; cards: string[] };

/**
 * Runs the join `step` (#2726): the ship `shipId` (for `aboard`, the one candidate) joins the engagement in progress,
 * its begin record taking the ship and the unstopped personnel aboard. Null when the ship may not join.
 */
export function runJoin(
  table: TableState,
  step: JoinInstruction,
  input: { shipId?: string },
  sourceId?: string,
): { table: TableState; record: JoinRecord } | null {
  const engagement = joinableEngagementOf(table);
  const candidates = joinCandidatesOf(table, step, sourceId);
  const ship = step.ship === 'aboard' ? candidates[0] : candidates.find((c) => c.id === input.shipId);
  if (!engagement || !ship) return null;
  const { begin } = engagement;
  const crew = unstoppedPersonnel(ship.crew ?? []);
  const joined: CombatBeginRecord = {
    ...begin,
    ships: [...(begin.ships ?? []), ship.id],
    involved: [...begin.involved, ...crew.map((c) => c.id)],
    cards: [...begin.cards, ...crew.map((c) => cardName(table, c.id))],
  };
  const changed = withEngagementRecords(table, engagement, (steps) => steps.map((r) => (r === begin ? joined : r)));
  if (!changed) return null;
  return {
    table: changed,
    record: {
      step: 'join',
      missionIndex: begin.missionIndex,
      mission: begin.mission,
      ship: cardName(table, ship.id),
      cards: crew.map((c) => cardName(table, c.id)),
    },
  };
}

/**
 * Runs a join that leads a trigger's stage (#2726): a ship of the player's joins the engagement in progress of another
 * effect, the trigger's own card being the one aboard for `aboard`. Null for another subject.
 */
function runJoinStage(step: JoinInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead || stage.subject.kind !== 'trigger') return null;
  const ran = runJoin(
    stage.table,
    step,
    { ...(typeof input.shipId === 'string' ? { shipId: input.shipId } : {}) },
    stage.subject.pending.target.source,
  );
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The prompt of a stage that a join leads. */
function joinPrompt(
  step: JoinInstruction,
  { table, pendingTrigger, optionPick, setOptionPick, send }: PromptContext,
): ResolveStep | undefined {
  // The verb join (#2726): the ships that may join as chips, the first chosen at first, with the
  // personnel aboard the chosen one.
  const ships = joinCandidatesOf(table, step, pendingTrigger?.target.source);
  const chosen = optionPick !== undefined && ships[optionPick] ? optionPick : 0;
  const ship = ships[chosen];
  const engagement = joinableEngagementOf(table)?.begin;
  return {
    step: 'orderCost',
    task: `A ship of yours at ${engagement?.mission ?? 'that mission'} joins the engagement`,
    action: 'Join engagement',
    count: 0,
    noPick: true,
    each: true,
    cards: ship ? [ship, ...(ship.crew ?? []).filter((c) => c.card?.type === 'personnel' && !c.stopped)] : [],
    options: ships.map((s, i) => ({
      text: engagementShipText(table, { missionIndex: engagement?.missionIndex ?? 0, shipId: s.id }),
      chosen: i === chosen,
      onChoose: () => setOptionPick(i),
    })),
    onPay: () => {
      if (!ship) return;
      setOptionPick(undefined);
      send({ shipId: ship.id });
    },
  };
}

/** The game half of `join`. */
export const joinRunner: InstructionRunner<JoinInstruction, JoinRecord> = {
  recordName: () => 'join',
  // The ship the trigger's card is aboard joins the engagement (#2726).
  leadsWithoutInput: (step) => step.ship === 'aboard',
  run: runJoinStage,
  prompt: joinPrompt,
  records: {
    join: {
      isValid: (s) => isIndex(s.missionIndex) && typeof s.mission === 'string' && typeof s.ship === 'string' && isNames(s.cards),
      // A join (#2726): "I.K.S. Hegh'ta joined the engagement at Moab IV, with Kurn and Worf aboard".
      clauses: (s) => [`${s.ship} joined the engagement at ${s.mission}${s.cards.length ? `, with ${cardsText(s.cards)} aboard` : ''}`],
    },
  },
};
