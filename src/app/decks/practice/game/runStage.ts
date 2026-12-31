// One stage of an effect (#1863, #2219): `runStage` applies a stage of a play, an order, a trigger, a resolve
// or a mission spend to the table, with the player's input, and returns what the record keeps of it.

import { findInstanceAnywhere, TableAction, TableState, tableReducer } from '../tableReducer';
import { placeBeneathMissionsOf, placeShipMissionsOf, yourShipCandidates } from '../orders';
import {
  downloadTakes,
  withNamedSkill,
  Instruction,
  placeNeedsNoPick,
  beneathPickedMission,
  type CostBound,
} from '../../../../lib/effectSteps';
import { type EffectRecordStepName, type EffectStepRecord, costDiscardedIdsOf } from './record/entries';
import { cardName } from './record/entryFor';
import { moveCards } from './move';
import { exchangeRecordName, runExchange } from './exchange';
import {
  handPlaceCandidates,
  pickedFromSourceCandidates,
  placeRecordName,
  placeRevealedBeneath,
  placeOnDrawDeckTop,
  placedShipCrewCandidates,
  placedShipIdOf,
  runPlace,
  type PlacePick,
  withDrawnCount,
} from './place';
import { removeFromGame } from './removeFromGame';
import { isMovedInstruction, runnerOf } from './instructions';
import type { StageRun } from './instructions/stage';
import { downloadOntoDrawDeck } from './download';
import type { EffectStepInput, GameState } from './state';
import { type StageSubject, costRecordBound, recordsSoFar, unchosenCandidatesOf } from './pending';
import { unhandledKind } from '../../../../lib/unhandledKind';

/** The name a record gives the stage led by `step` (#1863). */
export const recordStepName = (step: Instruction): EffectRecordStepName =>
  isMovedInstruction(step)
    ? runnerOf(step).recordName(step)
    : step.kind === 'place'
      ? placeRecordName(step)
      : step.kind === 'exchange'
        ? exchangeRecordName(step)
        : // Every kind is named above (#3166); a kind the code no longer knows, from a saved game, keeps its own name.
          (unhandledKind(step) ?? (step as { kind: EffectRecordStepName }).kind);

// Applies the instructions of a stage in order (#1863), checked against the table as each per-kind reducer before it
// checked them: null when the input does not fit the stage, so a stale dispatch changes nothing. The first instruction
// reads the input; the automatic instructions after it read only what came before. A download played aboard the played
// ship (#1811) gives its charged move as `played`, which joins the play's entry.
export function runStage(
  state: GameState,
  subject: StageSubject,
  input: EffectStepInput,
): { table: TableState; record: EffectStepRecord; played?: Extract<TableAction, { type: 'move' }> } | null {
  const start = state.table;
  const completedMissions = start.missions.filter((s) => s.completed === true).length;
  const anyCompleted = completedMissions > 0;
  // The trigger's entry, which a selector reads (#2315, `game/select.ts`): none for another subject.
  const triggerEntry = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
  // Seven of Nine Part of the Greater Whole (#3052): a count the order's cost recorded.
  const orderUsed = subject.kind === 'order' ? state.log[subject.pending.entry] : undefined;
  // The state the instructions pass on (#3217, `instructions/stage.ts`): each reads what the ones before it left.
  let run: StageRun = {
    table: start,
    record: null,
    downloaded: [],
    revealedThisWay: [],
    discarded: 0,
    removedCount: 0,
    setAside: [],
    tail: {},
    start,
    state,
    subject,
    lead: true,
    anyCompleted,
    triggerEntry,
    // Read only by the instructions that need them, such as a draw, as a test's subject may leave them out.
    get at() {
      return subject.kind === 'play' ? subject.pending.at : undefined;
    },
    get sourceId() {
      return subject.kind === 'trigger' ? subject.pending.target.source : undefined;
    },
    costBound: (bound: CostBound) => (orderUsed?.kind === 'orderUsed' ? costRecordBound(orderUsed.cost, bound) : 0),
  };
  for (const [i, stageStep] of subject.stage.steps.entries()) {
    const lead = i === 0;
    run.lead = lead;
    // Jadzia Dax (#2916): a place of "the same number" of cards from hand, as many as the effect's draws drew.
    const step = withDrawnCount(stageStep, () => recordsSoFar(start, subject));
    // A moved kind (#3217) runs from its game half (`game/instructions/`).
    if (isMovedInstruction(step)) {
      const next = runnerOf(step).run(step, input, run);
      if (!next) return null;
      run = next;
      continue;
    }
    if (step.kind === 'place') {
      // The verb place (#2316, `game/place.ts`): Shran In Archer's Debt's overcome dilemma, Oo-mox's own card, the top of
      // the draw deck on this card (#2317), and the unchosen dilemmas the player picks, always the stage's lead, and
      // Akritirian Detention Facility's personnel of the bot's brig (#2318). Geordi La Forge Battleship Engineer's ship
      // (#2021, #2347), an order's, goes to the mission the player picks among those of `placeShipMissionsOf`. The cards
      // of the hand the player picks (#2354, Miracle Working, Optimism), always the stage's lead, of any subject. The cards
      // of the discard pile the player picks (#2359), Three of Nine Tactician Drone's and Duranja's, lead their stage.
      // Zek The Grand Nagus (#3042): "If it is a [Fer] personnel, draw it; otherwise, place it …": the place runs only
      // when the card the stage's reveal picked fails the test. With no card picked, it has no effect.
      if (step.unlessPicked && (!run.picked || downloadTakes({ test: step.unlessPicked }, run.picked.card))) continue;
      let pick: PlacePick | undefined;
      if (step.of.kind === 'setAside') {
        // Quantum Incursions (#2569): the cards the draw before it set aside, still in the hand, onto the top of the draw
        // deck, the first picked on top. None set aside, nothing moves.
        if (lead || step.to.kind !== 'drawDeckTop') return null;
        const moved = run.setAside.length ? placeOnDrawDeckTop(run.table, run.setAside) : run.table;
        if (!moved) return null;
        run.table = moved;
        continue;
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
        continue;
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
        continue;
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
        continue;
      }
      if (step.of.kind === 'atOneMission') {
        // Invasive Transporters (#2623): the cards, the mission and the ship the player picks, always the stage's lead.
        if (!lead) return null;
        pick = { ids: input.ids, candidates: [], at: { missionIndex: input.missionIndex, shipId: input.shipId } };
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
        if (subject.kind !== 'order' && !((subject.kind === 'trigger' || subject.kind === 'play') && step.of.kind === 'yourShip'))
          return null;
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
        pick = { ship, missions, missionIndex };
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
        run.tail.placedAtHeadquarters = { cards, ...(mission ? { mission } : {}), ...(ship ? { ship } : {}) };
      }
      // Cardassian Protectorate's place after its examine (#2439): the log names the card on the event.
      // Holding Cell's place after its name (#2696): the log names the personnel on the event.
      // Zek The Grand Nagus's place after his reveal (#3042): the log names the card beneath the mission.
      else if (ran.record.step === 'cardsBeneath' && 'cards' in ran.record && ran.record.cards.length && ran.record.mission)
        run.tail.placedBeneath = { cards: ran.record.cards, mission: ran.record.mission };
      else if ((ran.record.step === 'topOnThis' || ran.record.step === 'inPlayOnThis') && 'cards' in ran.record)
        run.tail.placedOnThis = [...(run.tail.placedOnThis ?? []), ...ran.record.cards];
      continue;
    }
    if (step.kind === 'exchange') {
      // The verb exchange (#2302, `game/exchange.ts`): a pick is always the stage's lead; The Trial Never Ended's
      // exchange, with no pick, may follow another instruction.
      if ((step.original.pick || step.replacement.pick) && !lead) return null;
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      const ran = runExchange(run.table, state.log, used, step, input, source);
      if (!ran) return null;
      run.table = ran.table;
      if (lead) run.record = ran.record;
      continue;
    }
    // Every instruction below leads its stage.
    if (!lead) return null;
    // Every kind is narrowed away by now (#3166): a new kind with no block above fails the type check here. At run time
    // a kind the code no longer knows, from a saved game, falls off the loop as before.
    unhandledKind(step);
  }
  if (run.toTop) {
    const topped = downloadOntoDrawDeck(run.table, run.toTop);
    if (!topped) return null;
    run.table = topped;
  }
  if (!run.record) return null;
  // A download writes its own `shuffled: false` when its stage does not shuffle (`game/instructions/download.ts`), and is read
  // as shuffled otherwise, so the tail adds none to it.
  const shuffledTail = run.record.step === 'download' ? {} : run.tail.shuffled ? { shuffled: true } : {};
  return {
    table: run.table,
    record: {
      ...run.record,
      ...(run.tail.drew !== undefined ? { drew: run.tail.drew } : {}),
      ...(run.tail.drewDilemmas !== undefined ? { drewDilemmas: run.tail.drewDilemmas } : {}),
      ...(run.tail.discardedTop !== undefined ? { discardedTop: run.tail.discardedTop } : {}),
      ...(run.tail.discardedTopCards !== undefined ? { discardedTopCards: run.tail.discardedTopCards } : {}),
      ...(run.tail.discardedAtRandom !== undefined ? { discardedAtRandom: run.tail.discardedAtRandom } : {}),
      ...(run.tail.drawChange !== undefined ? { drawChange: run.tail.drawChange } : {}),
      ...(run.tail.spendChange !== undefined ? { spendChange: run.tail.spendChange } : {}),
      ...(run.tail.dilemmaPileShuffled ? { dilemmaPileShuffled: true as const } : {}),
      ...(run.tail.placedOnThis ? { placedOnThis: run.tail.placedOnThis } : {}),
      ...(run.tail.placedAtHeadquarters ? { placedAtHeadquarters: run.tail.placedAtHeadquarters } : {}),
      ...(run.tail.placedBeneath ? { placedBeneath: run.tail.placedBeneath } : {}),
      ...(run.tail.scored !== undefined ? { scored: run.tail.scored } : {}),
      ...(run.tail.modified ? { modified: run.tail.modified } : {}),
      ...(run.tail.restoredRange ? { restoredRange: run.tail.restoredRange } : {}),
      ...(run.tail.flippedMission ? { flippedMission: run.tail.flippedMission } : {}),
      ...shuffledTail,
    },
    ...(run.played ? { played: run.played } : {}),
  };
}
