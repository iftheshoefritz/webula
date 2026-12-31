// The game half of the instruction kind `kill` (#3222, #3167): its run, its prompt, and its records with their check
// and log text. Its data half is `src/lib/instructions/kill.ts`.
//
// The verb kill of the shared interpreter (#2329), on the move primitive to the discard pile (`../toDiscardPile.ts`).
// It reads its selector (`KillOf`) and moves the personnel it gives; no card row names the move.
//
// The records keep the shapes the one-card kinds wrote before the verb, so a saved game's log, its events and its
// replays read the same: `killRandom` with the card by name (Empok Nor's `killRandom`), `kill` with the cards by name.
// `discardPileEventsOf` (`gameEvents.ts`) reads them back as game events. Ba'ku Planet's picked kill (#2347) is a
// completion's: its moves (`killMoves`) go into the completion's batch, and the `missionCompleted` record names the
// killed (`effect.killed`). The random kill of a 3.g response (#2185) rolls on the `useTrigger` action
// (`withFaceRolls`), not on a stage's, so this half has no roll.

import { downloadTakes, type KillInstruction, type KillOf, type KillPickedOf } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { ownerOf } from '../../playRules';
import type { CardInstance, TableState } from '../../tableReducer';
import { faceKillCandidatesOf } from '../../triggers';
import { cardsText } from '../../logWords';
import { abilityCardOf } from '../pending';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { commandedCardsOf } from '../select';
import { toDiscardPile } from '../toDiscardPile';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The records of a kill that leads its stage: `killRandom`, a random kill of the personnel about to face a dilemma
 * (#2185, Empok Nor), the name of the one it killed; `kill`, the personnel an order's picked kill killed (#2696, Flaw in
 * the Plan), or the ability's own card (#3043), by name, in the order picked.
 */
export type KillRecord = { step: 'killRandom'; cards: string[] } | { step: 'kill'; cards: string[] };

/** The name of a kill's record, by its selector: the record name of the one-card kind it replaced. */
export const killRecordName = (of: KillOf): KillRecord['step'] => (of.kind === 'randomAboutToFace' ? 'killRandom' : 'kill');

/**
 * The personnel an order's picked kill may take (#2696, Flaw in the Plan): those the player commands anywhere in play,
 * stopped ones too ("When your card is stopped, you do not "lose command" of that card", Glossary › stopped, p. 19),
 * that pass the test; with `owned`, only those the player owns.
 */
export const orderKillCandidatesOf = (table: TableState, of: KillPickedOf): CardInstance[] =>
  commandedCardsOf(table, { stopped: true }).filter(
    (c) =>
      String(c.card?.type ?? '').toLowerCase() === 'personnel' &&
      downloadTakes({ test: of.test }, c.card) &&
      (!of.owned || ownerOf(c) === 'player'),
  );

/** How many personnel a picked kill of `candidates` must take (#2696): exactly `upTo`, or each when fewer; else any. */
export const killPickCount = (of: KillPickedOf, candidates: number): number | undefined =>
  of.exactly ? Math.min(of.upTo, candidates) : undefined;

/**
 * Kills the personnel the page rolled for a random selector (#2185, Empok Nor Deadly Salvage), `ids`, one of those about
 * to face the dilemma (`faceKillCandidatesOf`); null for a roll that is not one of them. With none to kill the stage
 * kills no one. An order's pick of the player (`picked`, #2696, Flaw in the Plan) kills `ids`, distinct candidates of
 * `orderKillCandidatesOf`, as many as `killPickCount` asks, or up to `upTo`. A completion's pick (Ba'ku Planet) runs in
 * the completion's panel, on `killMoves`. The ability's own card (`thisCard`, #3043) is `source`, killed while it is in
 * play; otherwise the stage kills no one.
 */
export function runKill(
  table: TableState,
  of: KillOf,
  ids: readonly string[],
  source?: string,
): { table: TableState; record: KillRecord } | null {
  if (of.kind === 'thisCard') {
    const here = source !== undefined && commandedCardsOf(table, { stopped: true }).some((c) => c.id === source);
    return { table: here ? toDiscardPile(table, [source]) : table, record: { step: 'kill', cards: here ? [cardName(table, source)] : [] } };
  }
  if (of.kind === 'picked') {
    const candidates = orderKillCandidatesOf(table, of).map((c) => c.id);
    const picked = [...new Set(ids)];
    const wanted = killPickCount(of, candidates.length);
    if (
      picked.length !== ids.length ||
      (wanted === undefined ? picked.length > of.upTo : picked.length !== wanted) ||
      !picked.every((id) => candidates.includes(id))
    )
      return null;
    return { table: toDiscardPile(table, picked), record: { step: 'kill', cards: picked.map((id) => cardName(table, id)) } };
  }
  const candidates = faceKillCandidatesOf(table);
  if (!candidates.length) return { table, record: { step: 'killRandom', cards: [] } };
  if (ids.length !== 1 || !candidates.includes(ids[0])) return null;
  return { table: toDiscardPile(table, ids), record: { step: 'killRandom', cards: [cardName(table, ids[0])] } };
}

/**
 * The stage's run of a kill (#2329): Empok Nor Deadly Salvage's random selector (#2185), the personnel the page rolled;
 * an order's pick (#2696, Flaw in the Plan), the personnel the player picked; the ability's own card (#3043).
 */
function runKillStage(step: KillInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const ran = runKill(stage.table, step.of, Array.isArray(input.ids) ? input.ids : [], abilityCardOf(stage.subject));
  if (!ran) return null;
  return { ...stage, table: ran.table, ...(stage.lead ? { record: ran.record } : {}) };
}

/** The prompt of a stage that a kill leads. */
function killPrompt(step: KillInstruction, { table, send, pendingOrder }: PromptContext): ResolveStep | undefined {
  // Yassim Vocal Martyr's order (#3043): the ability's own card, a confirm.
  if (step.of.kind === 'thisCard')
    return {
      step: 'orderCost',
      task: 'Kill this personnel',
      action: 'Kill',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  // Flaw in the Plan's order (#2696): exactly `upTo` of the candidates, or each when fewer; a confirm with none.
  if (step.of.kind !== 'picked' || !pendingOrder) return undefined;
  const of = step.of;
  const cards = orderKillCandidatesOf(table, of);
  const wanted = killPickCount(of, cards.length);
  return {
    step: 'orderCost',
    task: `Kill ${of.exactly ? of.upTo : `up to ${of.upTo}`} ${of.testText}`,
    action: 'Kill',
    count: wanted ?? of.upTo,
    ...(wanted === undefined ? { upTo: true as const } : {}),
    ...(cards.length ? {} : { noPick: true as const }),
    cards,
    onPay: (ids) => send({ ids }),
  };
}

/** The game half of `kill`. */
export const killRunner: InstructionRunner<KillInstruction, KillRecord> = {
  recordName: (step) => killRecordName(step.of),
  // A random kill (#2185, Empok Nor), with the personnel the `useTrigger` action carries.
  leadsWithoutInput: (step) => step.of.kind === 'randomAboutToFace',
  run: runKillStage,
  prompt: killPrompt,
  records: {
    kill: {
      isValid: (s) => isNames(s.cards),
      // Flaw in the Plan's order (#2696): "killed Invented Officer and Invented Medic".
      clauses: (s) => [`killed ${s.cards.length ? cardsText(s.cards) : 'no one'}`],
    },
    killRandom: {
      isValid: (s) => isNames(s.cards),
      clauses: (s) => [`killed ${s.cards.length ? cardsText(s.cards) : 'no one'} at random`],
    },
  },
};
