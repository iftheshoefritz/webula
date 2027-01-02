// The run of the game half of `place` (#3231): the record name of a place (`placeRecordName`), its run on the table
// (`runPlace`), which hands each pair of selector and destination to the module of its selector, and its run in a stage
// (`runPlaceStage`), which reads the player's pick and what the instructions before it left (`StageRun`).

import {
  beneathPickedMission,
  downloadTakes,
  type PlaceInstruction,
  placeNeedsNoPick,
  withNamedSkill,
} from '../../../../../../lib/effectSteps';
import type { RuleWarning } from '../../../playRules';
import { placeBeneathMissionsOf, placeShipMissionsOf, yourShipCandidates } from '../../../orders';
import { type CardInstance, findInstanceAnywhere, type TableState } from '../../../tableReducer';
import { moveCards } from '../../move';
import { recordsSoFar, unchosenCandidatesOf } from '../../pending';
import { handPlaceCandidates, placedShipIdOf } from '../../placeTo';
import { costDiscardedIdsOf, type EffectRecordStepName, type EffectStepRecord, type RecordEntry } from '../../record/entries';
import { cardName } from '../../record/entryFor';
import type { EffectStepInput } from '../../state';
import type { StageRun } from '../stage';
import { runAtOneMissionPlace } from './atOneMission';
import { placeOnDrawDeckTop, runDeckTopPlace } from './deckTop';
import { placeRevealedBeneath, runDilemmasPlace } from './dilemmas';
import { runHandPlace, withDrawnCount } from './hand';
import { runInPlayPlace } from './inPlay';
import { runShipsPlace } from './ships';
import { runShipToShipPlace } from './shipToShip';
import { pickedFromSourceCandidates, placedShipCrewCandidates, runSourcePlace } from './source';

/** The name a record gives a place stage: the shape its selector and destination wrote before the verb. */
export const placeRecordName = (
  step: PlaceInstruction,
): Extract<
  EffectRecordStepName,
  | 'beneath'
  | 'overcomeToPile'
  | 'topOnThis'
  | 'handOnThis'
  | 'unchosenOnThis'
  | 'fromBotBrig'
  | 'place'
  | 'bottom'
  | 'fromDiscard'
  | 'atHeadquarters'
  | 'inPlayOnThis'
  | 'inPlayToDiscard'
  | 'inPlayToDeck'
  | 'dilemmasBeneath'
  | 'cardsBeneath'
> =>
  step.of.kind === 'pickedFromSource' && step.to.kind === 'shipRow'
    ? 'place'
    : step.of.kind === 'pickedFromSource' && step.to.kind === 'discardPile'
      ? 'inPlayToDiscard'
      : step.of.kind === 'fromHand' && step.to.kind === 'onThis'
        ? 'handOnThis'
        : (step.of.kind === 'fromHand' || step.of.kind === 'drawDeckTop') && step.to.kind === 'beneathMission' && 'title' in step.to
          ? 'cardsBeneath'
          : step.to.kind === 'beneathEventMission' || step.of.kind === 'dilemmaPileTop'
            ? 'dilemmasBeneath'
            : step.of.kind === 'selected' && step.to.kind !== 'headquarters' && step.to.kind !== 'aboardShipThere'
              ? step.to.kind === 'discardPile'
                ? 'inPlayToDiscard'
                : step.to.kind === 'drawDeck' || step.to.kind === 'drawDeckBottom'
                  ? 'inPlayToDeck'
                  : 'inPlayOnThis'
              : step.to.kind === 'headquarters' ||
                  step.to.kind === 'aboardShipThere' ||
                  step.to.kind === 'aboardOtherShip' ||
                  (step.of.kind === 'fromHand' && (step.to.kind === 'aboardShip' || step.to.kind === 'aboardThis')) ||
                  (step.of.kind === 'pickedFromSource' && (step.to.kind === 'aboardShip' || step.to.kind === 'presentWithThis'))
                ? 'atHeadquarters'
                : step.of.kind === 'pickedFromSource' || step.of.kind === 'placedShipCrew'
                  ? 'fromDiscard'
                  : step.to.kind === 'shipRow'
                    ? 'place'
                    : step.to.kind === 'drawDeckBottom' || (step.of.kind === 'fromHand' && step.to.kind === 'drawDeckTop')
                      ? 'bottom'
                      : step.to.kind === 'beneathMission'
                        ? 'beneath'
                        : step.to.kind === 'dilemmaPileBottom'
                          ? 'overcomeToPile'
                          : step.to.kind === 'aboardShipHere'
                            ? 'fromBotBrig'
                            : step.of.kind === 'unchosenDilemmas'
                              ? 'unchosenOnThis'
                              : 'topOnThis';

/**
 * The player's pick of a place whose selector waits for one (`placeNeedsNoPick`): the ids sent, and the cards it may
 * take; or, for the cost's ship (#2347), the ship the cost recorded, the mission slots it may go to
 * (`placeShipMissionsOf`) and the slot sent.
 */
export type PlacePick =
  | { ids: unknown; candidates: CardInstance[]; at?: { missionIndex?: unknown; shipId?: unknown }; fromShip?: string }
  | { ship: string | undefined; missions: number[]; missionIndex: unknown; ruleWarnings?: RuleWarning[] }
  | { beneath: number[]; missionIndex: unknown };

/**
 * What `runPlace` hands the module of the place's selector: its own arguments, and the pair of the selector's kind and the
 * destination's, `of>to`, on which each module's run branches.
 */
export interface PlaceArgs {
  table: TableState;
  used: RecordEntry | undefined;
  source: string | undefined;
  step: PlaceInstruction;
  pick: PlacePick | undefined;
  picks: number;
  pair: string;
}

/** The table after a place, and its record. */
export type PlaceRan = { table: TableState; record: EffectStepRecord };

/**
 * Runs a place stage on `table`: the table after it and its record, or null when the stage does not fit. `used` is the
 * trigger entry of a trigger's stage, which names the event's dilemma; `source` is the trigger's own card, none for
 * another subject. `pick` is the player's pick of the unchosen dilemmas, among the candidates of `unchosenCandidatesOf`
 * (`game/pending.ts`).
 */
export function runPlace(
  table: TableState,
  used: RecordEntry | undefined,
  source: string | undefined,
  step: PlaceInstruction,
  pick?: PlacePick,
  picks = 0,
): PlaceRan | null {
  const args: PlaceArgs = { table, used, source, step, pick, picks, pair: `${step.of.kind}>${step.to.kind}` };
  switch (step.of.kind) {
    case 'fromHand':
      return runHandPlace(args);
    case 'fromSource':
    case 'pickedFromSource':
    case 'placedShipCrew':
      return runSourcePlace(args);
    case 'selected':
      return runInPlayPlace(args);
    case 'overcomeDilemma':
    case 'dilemmaPileTop':
    case 'unchosenDilemmas':
    case 'revealedThisWay':
      return runDilemmasPlace(args);
    case 'costShip':
    case 'yourShip':
      return runShipsPlace(args);
    case 'thisCard':
    case 'drawDeckTop':
    case 'setAside':
      return runDeckTopPlace(args);
    case 'atOneMission':
      return runAtOneMissionPlace(args);
    case 'shipToShip':
      return runShipToShipPlace(args);
  }
}

/**
 * Applies a place to the stage (`runStage`, #2316): the state for the instructions after it, or null when the input does
 * not fit. A place of "the same number" of cards (#2916, Jadzia Dax) reads the effect's draws so far.
 */
export function runPlaceStage(placeStep: PlaceInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const { lead, start, state, subject, triggerEntry } = stage;
  const run: StageRun = { ...stage };
  const step = withDrawnCount(placeStep, () => recordsSoFar(start, subject));
  // The verb place (#2316): Shran In Archer's Debt's overcome dilemma, Oo-mox's own card, the top of
  // the draw deck on this card (#2317), and the unchosen dilemmas the player picks, always the stage's lead, and
  // Akritirian Detention Facility's personnel of the bot's brig (#2318). Geordi La Forge Battleship Engineer's ship
  // (#2021, #2347), an order's, goes to the mission the player picks among those of `placeShipMissionsOf`. The cards
  // of the hand the player picks (#2354, Miracle Working, Optimism), always the stage's lead, of any subject. The cards
  // of the discard pile the player picks (#2359), Three of Nine Tactician Drone's and Duranja's, lead their stage.
  // Zek The Grand Nagus (#3042): "If it is a [Fer] personnel, draw it; otherwise, place it …": the place runs only
  // when the card the stage's reveal picked fails the test. With no card picked, it has no effect.
  if (step.unlessPicked && (!run.picked || downloadTakes({ test: step.unlessPicked }, run.picked.card))) return run;
  let pick: PlacePick | undefined;
  if (step.of.kind === 'setAside') {
    // Quantum Incursions (#2569): the cards the draw before it set aside, still in the hand, onto the top of the draw
    // deck, the first picked on top. None set aside, nothing moves.
    if (lead || step.to.kind !== 'drawDeckTop') return null;
    const moved = run.setAside.length ? placeOnDrawDeckTop(run.table, run.setAside) : run.table;
    if (!moved) return null;
    run.table = moved;
    return run;
  }
  if (step.to.kind === 'onPlacedShip') {
    // Exceed Engine Output (#2559): "then place this event on that ship", the ship the place before it placed, onto
    // its `placedOn`. With no ship placed, or the card no longer in the core, it stays where it is.
    const source = subject.kind === 'order' ? subject.pending.id : undefined;
    if (step.of.kind !== 'thisCard' || !source) return null;
    if (run.placedShip && run.table.core.some((c) => c.id === source)) {
      const moved = moveCards(run.table, [source], { to: { zone: 'on', targetId: run.placedShip } });
      if (!moved) return null;
      const name = cardName(run.table, source);
      run.table = moved;
      if (run.record?.step === 'place') run.record = { ...run.record, eventOnShip: name };
    }
    return run;
  }
  if (step.of.kind === 'revealedThisWay' && step.to.kind === 'drawDeckTop') {
    // Benjamin Finney Bitter Records Officer (#3090): each card the stage's reveal revealed that passes the test, with
    // the skill the played card named, onto the top of the draw deck. None passes, none moves.
    if (lead || run.record?.step !== 'revealHand' || subject.kind !== 'play') return null;
    const of = step.of;
    const named = findInstanceAnywhere(run.table, subject.pending.id)?.instance.named;
    const test = of.namedSkill ? withNamedSkill({ test: of.test ?? [] }, named) : { test: of.test ?? [] };
    const ids = run.revealedThisWay.filter((c) => downloadTakes(test, c.card)).map((c) => c.id);
    const moved = ids.length ? placeOnDrawDeckTop(run.table, ids) : run.table;
    if (!moved) return null;
    run.record = { ...run.record, toDeckTop: ids.map((id) => cardName(run.table, id)) };
    run.table = moved;
    return run;
  }
  if (step.of.kind === 'revealedThisWay') {
    // Field Studies (#2548): the cards the stage's reveal revealed, beneath the mission the input names, the first
    // candidate by default. The reveal's record names them.
    if (lead || run.record?.step !== 'revealDilemmas' || !beneathPickedMission(step.to)) return null;
    const ran = placeRevealedBeneath(
      run.table,
      run.revealedThisWay,
      placeBeneathMissionsOf(run.table, step.to),
      input.missionIndex,
      step.of,
    );
    if (!ran) return null;
    run.table = ran.table;
    run.record = { ...run.record, beneath: ran.cards, ...(ran.mission ? { mission: ran.mission } : {}) };
    return run;
  }
  if (step.of.kind === 'atOneMission') {
    // Invasive Transporters (#2623): the cards, the mission and the ship the player picks, always the stage's lead.
    if (!lead) return null;
    pick = { ids: input.ids, candidates: [], at: { missionIndex: input.missionIndex, shipId: input.shipId } };
  } else if (step.of.kind === 'shipToShip') {
    // Central Plexus (#3275): the cards and the ship they go aboard, which the player picks, always the stage's lead.
    if (!lead) return null;
    pick = { ids: input.ids, candidates: [], at: { shipId: input.shipId } };
  } else if (step.of.kind === 'fromSource' && step.to.kind === 'headquarters') {
    // Rescue Captives (#2548): the headquarters destination the player picks, the first by default.
    pick = { ids: [], candidates: [], at: { missionIndex: input.missionIndex, shipId: input.shipId } };
  } else if (step.of.kind === 'fromHand') {
    if (!lead) return null;
    pick = {
      ids: input.ids,
      candidates: handPlaceCandidates(run.table, step),
      // Common Ground (#2547): the headquarters destination the player picks, the first by default.
      ...(step.to.kind === 'headquarters' ? { at: { missionIndex: input.missionIndex, shipId: input.shipId } } : {}),
    };
  } else if (step.to.kind === 'shipRow' && step.of.kind !== 'pickedFromSource') {
    // Warp Speed Transfer (#2674): a trigger's place of the player's ship, which comes from `yourShip`, never a cost;
    // Hikaru Sulu Experienced Helmsman (#2903): a played card's.
    if (subject.kind !== 'order' && !((subject.kind === 'trigger' || subject.kind === 'play') && step.of.kind === 'yourShip')) return null;
    let ship = subject.kind === 'order' ? subject.pending.ship : undefined;
    if (step.of.kind === 'yourShip') {
      // Exceed Engine Output (#2559): the ship the player picks among their ships with a personnel of the test
      // aboard; with none, the place has no effect.
      const ships = yourShipCandidates(run.table, step.of).map((c) => c.id);
      if (ships.length && (typeof input.shipId !== 'string' || !ships.includes(input.shipId))) return null;
      ship = ships.length ? (input.shipId as string) : undefined;
    }
    const missions = placeShipMissionsOf(run.table, step.to, ship);
    // The attempted mission (#2674) is the one candidate, with no pick.
    const missionIndex = step.to.attempted && input.missionIndex === undefined ? missions[0] : input.missionIndex;
    pick = { ship, missions, missionIndex, ...(input.ruleWarnings?.length ? { ruleWarnings: input.ruleWarnings } : {}) };
  } else if (beneathPickedMission(step.to)) {
    // Playing by the Rules (#2491): the faced dilemma beneath the mission the player picks; Ja'chuq (#2734): the top of
    // the dilemma pile.
    // "beneath this mission" (#2841, Assimilated Transport): the mission the order's own card is at, `here`.
    // An order's place of the top of the dilemma pile picks too (#3070, Omnipotent Armament).
    const picks = subject.kind === 'trigger' || (subject.kind === 'order' && step.of.kind === 'dilemmaPileTop');
    if (!lead || (!picks && !step.to.here)) return null;
    const beneath = placeBeneathMissionsOf(
      run.table,
      step.to,
      subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined,
    );
    // "overcome that dilemma" (#2621): the attempted mission, the one candidate, with no pick; so is `here`.
    const missionIndex = (step.to.attempted || step.to.here) && input.missionIndex === undefined ? beneath[0] : input.missionIndex;
    pick = { beneath, missionIndex };
  } else if (step.of.kind === 'placedShipCrew') {
    // Warp Speed Transfer (#2674): one unstopped personnel the player picks from the crew of the ship the effect's
    // place to a ship row placed, in this stage or an earlier one (its record's `shipId`).
    if (!lead) return null;
    const shipId = run.placedShip ?? placedShipIdOf(recordsSoFar(start, subject));
    pick = { ids: input.ids, candidates: placedShipCrewCandidates(run.table, shipId), ...(shipId ? { fromShip: shipId } : {}) };
  } else if (step.of.kind === 'pickedFromSource') {
    if (!lead) return null;
    pick = {
      ids: input.ids,
      candidates: pickedFromSourceCandidates(
        run.table,
        step.of,
        step.to,
        costDiscardedIdsOf(recordsSoFar(start, subject)),
        subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined,
      ),
      // Ambitious Intellect (#2637): the headquarters destination the player picks, the first by default.
      ...(step.to.kind === 'headquarters' ? { at: { missionIndex: input.missionIndex, shipId: input.shipId } } : {}),
    };
  } else {
    if (!placeNeedsNoPick(step) && (!lead || subject.kind !== 'trigger')) return null;
    pick =
      !placeNeedsNoPick(step) && subject.kind === 'trigger'
        ? { ids: input.ids, candidates: unchosenCandidatesOf({ ...state, table: run.table }, subject.pending) }
        : // Emergency Transport Unit (#2881): the ship the player picks when several are there.
          step.to.kind === 'aboardShipThere'
          ? { ids: [], candidates: [], at: { shipId: input.shipId } }
          : undefined;
  }
  // The ability's own card: the trigger's, the order's (#2516, Watch Dog's place on this event), or the played card's
  // (#2696, Holding Cell's place of the named personnel on itself).
  const source =
    subject.kind === 'trigger'
      ? subject.pending.target.source
      : subject.kind === 'order' || subject.kind === 'play'
        ? subject.pending.id
        : // Kes Curious Ocampa (#3099): the state effect's own card.
          subject.kind === 'state'
          ? subject.id
          : // Waken Superior Sleeper (#3072): "shuffle this event into your deck", the resolving event itself.
            subject.kind === 'resolving' && step.of.kind === 'thisCard'
            ? subject.event.id
            : undefined;
  const ran = runPlace(run.table, triggerEntry, source, step, pick, run.discarded);
  if (!ran) return null;
  run.table = ran.table;
  // Robin Lefler Mission Specialist (#3056): the cards a beam moved, for a discard "for each personnel beamed this way".
  if ((step.of.kind === 'pickedFromSource' || step.of.kind === 'atOneMission') && pick && 'ids' in pick && Array.isArray(pick.ids))
    run.removedCount = pick.ids.length;
  // The ship a place to a ship row placed (#2559), for "that ship" of a place after it.
  if (pick && 'ship' in pick && ran.record.step === 'place' && 'ship' in ran.record && ran.record.ship) run.placedShip = pick.ship;
  if (lead) run.record = ran.record;
  // Rescue Captives' place after its discard (#2548): the log names the cards and the headquarters.
  else if (ran.record.step === 'atHeadquarters' && 'cards' in ran.record) {
    const { cards, mission, ship } = ran.record;
    run.tail = { ...run.tail, placedAtHeadquarters: { cards, ...(mission ? { mission } : {}), ...(ship ? { ship } : {}) } };
  }
  // Cardassian Protectorate's place after its examine (#2439): the log names the card on the event.
  // Holding Cell's place after its name (#2696): the log names the personnel on the event.
  // Zek The Grand Nagus's place after his reveal (#3042): the log names the card beneath the mission.
  else if (ran.record.step === 'cardsBeneath' && 'cards' in ran.record && ran.record.cards.length && ran.record.mission)
    run.tail = { ...run.tail, placedBeneath: { cards: ran.record.cards, mission: ran.record.mission } };
  else if ((ran.record.step === 'topOnThis' || ran.record.step === 'inPlayOnThis') && 'cards' in ran.record)
    run.tail = { ...run.tail, placedOnThis: [...(run.tail.placedOnThis ?? []), ...ran.record.cards] };
  return run;
}
