// One stage of an effect (#1863, #2219): `runStage` applies a stage of a play, an order, a trigger, a resolve
// or a mission spend to the table, with the player's input, and returns what the record keeps of it.

import { CardInstance, facedDilemmaOf, findInstanceAnywhere, TableAction, TableState, tableReducer } from '../tableReducer';
import { printedCost } from '../../../../lib/playCost';
import { SKILLS } from '../../../../lib/missionRequirements';
import { skillLevelsOf } from '../../../../lib/attemptAbilities';
import { skillsNowOf, skillsOfItsMissionOf } from '../attemptAbilities';
import {
  chooseAffiliationOptions,
  chooseSkillOptions,
  nameCardTitles,
  discardPileCards,
  destroyEventCandidates,
  placeBeneathMissionsOf,
  placeShipMissionsOf,
  yourShipCandidates,
  commandedShipsOf,
  completedMissionSlots,
  namedDilemmaCopies,
  scoreStepPoints,
  unstopCandidates,
} from '../orders';
import {
  downloadMayTakeNone,
  downloadPlayCost,
  downloadTakes,
  withNamedSkill,
  downloadMost,
  downloadTakesCount,
  EffectStage,
  Instruction,
  examinesDrawDeck,
  handCount,
  drawToSpendCount,
  type ChooseValueOf,
  type DownloadRoute,
  downloadPickAllows,
  type DownloadTest,
  pairedPickFits,
  coverUsers,
  placeNeedsNoPick,
  beneathPickedMission,
  eventsCostBoundOf,
  type CostBound,
  eventsInPlayTest,
  type CombatInstruction,
  fromHandWithCount,
  missionsCounted,
  readsDownloadedCost,
  modifyChangesOf,
  pickedAttributeChangesOf,
} from '../../../../lib/effectSteps';
import { downloadCopyOf, personnelCandidateGroups } from '../personnelChoice';
import { dilemmasBeneathMissionsTitles, nameableRegions } from '../dilemmaTitles';
import { costFactsOf } from '../costFacts';
import {
  type EffectRecordStepName,
  type EffectStepRecord,
  type EffectStepTail,
  costDiscardedIdsOf,
  discardedCountOf,
  downloadedCostOf,
  isIndex,
} from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { moveCards } from './move';
import { exchangeRecordName, runExchange } from './exchange';
import { shownCardsOf } from './show';
import { gainsSkillsCandidates, modifyPickCandidates, playAsIfInHandCandidates, selectedCardsOf, sourceCardsOf } from './select';
import {
  runForbid,
  runLose,
  runRequirementAttributesChange,
  runStop,
  runSubtractRequirement,
  runUnstop,
  setStatus,
  setUntil,
  stopRecordName,
} from './stop';
import { attemptedMissionRequirementSkillsOf, withAttemptedMissionSpan } from '../attempt';
import { killRecordName, runDestroy, runDiscard, runDiscardFromHand, runDiscardRandom, runKill } from './toDiscardPile';
import { runTake } from './take';
import {
  downloadHeadquartersTakes,
  handPlaceCandidates,
  pickedFromSourceCandidates,
  placeDownloaded,
  placeRecordName,
  placeRevealedBeneath,
  placeOnDrawDeckTop,
  placedShipCrewCandidates,
  placedShipIdOf,
  runPlace,
  type PlacePick,
  withDrawnCount,
} from './place';
import { runRemoveDamage } from './removeDamage';
import { beginGroupsOf, ownAttributeOf, runCombat, runJoin, runPreventEngagement, strengthCombatOf, withCombatAddition } from './combat';
import { resolvingTopRecord } from './effectInProgress';
import { tableViewOf } from '../tableView';
import { costStepsPaid } from './costs';
import { removeFromGame, removeOrderCard, runRemoveFromGame } from './removeFromGame';
import { runSearchDilemmaPile } from './searchDilemmaPile';
import { runDraw } from './draw';
import type { StageRun } from './instructions/stage';
import { runShuffle } from './shuffle';
import {
  downloadAboard,
  downloadIntoAwayTeam,
  downloadIntoHand,
  downloadOntoDrawDeck,
  downloadedShipOf,
  INTO_ITS_AWAY_TEAM,
  ON_TOP_OF_THE_DRAW_DECK,
} from './download';
import {
  examineRecordName,
  removedThisWay,
  revealRecordName,
  runDrawDeckExamine,
  runExamineInPlace,
  runReveal,
  withExamineCount,
} from './examine';
import { returnPersonnelCandidates, runReturn, runReturnRandom, runReturnSelected } from './returnToHand';
import type { EffectStepInput, GameState } from './state';
import {
  type EffectSubject,
  costRecordBound,
  orderLeftPresent,
  costRecordDiscardedCost,
  downloadPlaceShipsOf,
  unchosenCandidatesOf,
  triggerUnstopCandidatesOf,
  eventDownloadOf,
} from './pending';
import { unhandledKind } from '../../../../lib/unhandledKind';

// What `runStage` runs: an effect's stage, a stage of a mission's spend of counters (#2098) at the mission `slot`, or
// the instructions of a state effect (#3099, `stateEffects.ts`) of the card `id`.
type StageSubject = EffectSubject | { kind: 'spend'; slot: number; stage: EffectStage } | { kind: 'state'; id: string; stage: EffectStage };

// The name a record of a `chooseValue` keeps (#2330): the names of the instructions it replaced, so a save from before loads.
const chooseValueRecordName = (of: ChooseValueOf): EffectRecordStepName => (of.kind === 'skill' ? 'choose' : 'affiliation');

// The name of a combat stage's record (#2649), by the stage its instruction leads.
const combatRecordName = (step: CombatInstruction): EffectRecordStepName =>
  step.stage === 'result' ? 'combatResult' : step.stage === 'end' ? 'combatEnd' : 'combat';

/** The name a record gives the stage led by `step` (#1863). */
export const recordStepName = (step: Instruction): EffectRecordStepName =>
  step.kind === 'discard'
    ? 'discard'
    : step.kind === 'chooseValue'
      ? chooseValueRecordName(step.of)
      : step.kind === 'nameCard'
        ? 'name'
        : step.kind === 'take'
          ? 'fromDiscard'
          : step.kind === 'destroy'
            ? 'destroy'
            : step.kind === 'kill'
              ? killRecordName(step.of)
              : step.kind === 'removeFromGame'
                ? 'remove'
                : step.kind === 'takeNamedDilemmas'
                  ? 'takeDilemmas'
                  : step.kind === 'chooseOne'
                    ? 'option'
                    : step.kind === 'changeDraw' || step.kind === 'changeSpend'
                      ? 'attemptChange'
                      : step.kind === 'place'
                        ? placeRecordName(step)
                        : step.kind === 'exchange'
                          ? exchangeRecordName(step)
                          : step.kind === 'examine'
                            ? examineRecordName(step)
                            : step.kind === 'reveal'
                              ? revealRecordName(step)
                              : step.kind === 'searchDilemmaPile'
                                ? 'searchDilemmas'
                                : step.kind === 'stop'
                                  ? stopRecordName(step.of)
                                  : step.kind === 'lose'
                                    ? 'lose'
                                    : step.kind === 'combat'
                                      ? combatRecordName(step)
                                      : step.kind;

// The records of the effect a stage belongs to, before the stage: a combat's result and end read its begin (#2649).
function recordsSoFar(table: TableState, subject: StageSubject): EffectStepRecord[] {
  if (subject.kind === 'order' || subject.kind === 'trigger' || subject.kind === 'play') return subject.pending.steps;
  if (subject.kind === 'resolving') return resolvingTopRecord(table)?.steps ?? [];
  return [];
}

// Whether the player commands a personnel that passes `test`, stopped or not, never the brig (#2152): "If you command a
// [Fut] or [Pa] personnel".
export const commandsPersonnel = (table: TableState, test: DownloadTest[]): boolean =>
  personnelCandidateGroups(table).some((g) => g.cards.some((c) => downloadTakes({ test }, c.card.card)));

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
    if (step.kind === 'draw') {
      // Quantum Incursions (#2569): any number of distinct cards of the hand, none included, set aside for the place after.
      if (step.count.kind === 'setAsideFromHand') {
        const ids = Array.isArray(input.ids) ? input.ids : [];
        if (!lead || new Set(ids).size !== ids.length || !ids.every((id) => run.table.hand.some((c) => c.id === id))) return null;
        run.setAside = ids;
      }
      // A draw of dilemmas (#2657) follows the instruction whose picks it counts.
      if (step.from === 'dilemmaPile' && lead) return null;
      // The verb draw (#2355, `game/draw.ts`), on the move primitive.
      const picks = step.count.kind === 'setAsideFromHand' ? run.setAside.length : run.removedCount;
      const { at, sourceId, costBound } = run;
      const drawn = runDraw(run.table, step, input, {
        start,
        anyCompleted,
        picked: run.picked,
        triggerEntry,
        picks,
        at,
        sourceId,
        costBound,
      });
      if (!drawn) return null;
      run.table = drawn.table;
      run.picked = drawn.picked;
      // "Make each player draw a card" (#2175, U.S.S. Oberth): the bot has no hand or draw deck, so its draw has no effect.
      const botNoEffect = step.eachPlayer && run.table.opponent === 'bot' ? { botNoEffect: true as const } : {};
      const noneChosen = drawn.noneChosen ? { noneChosen: true as const } : {};
      const aside = step.count.kind === 'setAsideFromHand' ? { setAside: run.setAside.length } : {};
      if (step.from === 'dilemmaPile') {
        run.tail.drewDilemmas = (run.tail.drewDilemmas ?? 0) + drawn.count;
        if (drawn.reshuffled) run.tail.dilemmaPileShuffled = true;
        continue;
      }
      if (lead) run.record = { step: 'draw', count: drawn.count, ...(drawn.personnel ?? {}), ...botNoEffect, ...noneChosen, ...aside };
      // A draw after a pick (#1746) names no draw when the pick failed its test.
      // A draw of the picked card's cost (#2547) names none when no card was picked or it cost 0.
      // A draw of as many as the removal took (#2543) names none when it took none.
      // A draw of the cards a source held (#2639) names none when it counted none.
      else if (
        (step.count.kind !== 'ifPicked' &&
          step.count.kind !== 'pickedCost' &&
          step.count.kind !== 'perPick' &&
          step.count.kind !== 'perSourceCard') ||
        drawn.wanted > 0
      )
        run.tail.drew = drawn.count;
      continue;
    }
    if (step.kind === 'reveal') {
      // The verb reveal (#2307, `game/examine.ts`): Briori Sector's hand (#2175), named in the log; Joachim's top of the
      // dilemma pile (#2308).
      run.revealedThisWay = shownCardsOf(run.table, step.of);
      // Rata Profiteer (#2874): one card of the top of the draw deck is the stage's pick, for an `ifPicked` draw after it.
      if (step.of.kind === 'drawDeckTop' && run.revealedThisWay.length === 1) run.picked = run.revealedThisWay[0];
      const ran = runReveal(run.table, step, input);
      if (!ran) return null;
      run.table = ran.table;
      // A reveal of the dilemma pile's top whose stage neither shuffles the pile nor places a card (#2645, And Raise You's
      // "Then replace those dilemmas in the same order"): a reveal moves no card, so they stay on top as they were.
      const inPlace = !subject.stage.steps.some((s) => (s.kind === 'shuffle' && s.pile === 'dilemmaPile') || s.kind === 'place');
      if (lead) run.record = ran.record.step === 'revealDilemmas' && inPlace ? { ...ran.record, inPlace: true } : ran.record;
      continue;
    }
    if (step.kind === 'shuffle') {
      // The verb shuffle (#2356, `game/shuffle.ts`): "If you do not reveal an interrupt, you may shuffle your hand into
      // your deck" (#2175, Briori Sector) is refused while the hand holds one, and the player ends the stage; "Shuffle
      // your hand into your deck" (#2148) moves the hand into the draw deck before the shuffle.
      const ran = runShuffle(run.table, step, input.order);
      if (!ran) return null;
      run.table = ran.table;
      const hand = ran.hand;
      // A reveal of the dilemma pile's top (#2308, Joachim) names the shuffle of its pile in its own record.
      if (step.pile) {
        if (run.record?.step !== 'revealDilemmas') run.tail.dilemmaPileShuffled = true;
      }
      // The record of a shuffle with the hand says it.
      else if (!step.withHand) run.tail.shuffled = true;
      if (lead) run.record = { step: 'shuffle', ...(hand !== undefined ? { hand } : {}) };
      continue;
    }
    if (step.kind === 'changeDraw' && step.upTo) {
      // I Don't Like to Lose (#2152, #2333): k from 0 to -`n`, capped at the draw, off the draw; the `perDrawLost`
      // change of the spend after it adds the same k.
      if (!lead || typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
      const attempt = run.table.attempt;
      const k = attempt ? drawToSpendCount(-step.n, input.count, attempt.draw) : 0;
      if (attempt && k > 0) {
        run.table = { ...run.table, attempt: { ...attempt, draw: attempt.draw - k } };
        run.tail.drawChange = (run.tail.drawChange ?? 0) - k;
      }
      run.record = { step: 'attemptChange' };
      continue;
    }
    if (step.kind === 'changeSpend' && step.perDrawLost) {
      const lost = -(run.tail.drawChange ?? 0);
      const attempt = run.table.attempt;
      if (attempt && lost > 0) {
        run.table = { ...run.table, attempt: { ...attempt, spend: Math.max(0, attempt.spend + step.n * lost) } };
        run.tail.spendChange = (run.tail.spendChange ?? 0) + step.n * lost;
      }
      if (lead) run.record = { step: 'attemptChange' };
      continue;
    }
    if (step.kind === 'changeDraw' || step.kind === 'changeSpend') {
      // Temporal Delineation (#2152): "If you command a [Fut] or [Pa] personnel, you may also spend one extra": with no
      // such personnel the stage is refused, and the player ends it.
      if (step.kind === 'changeSpend' && step.ifCommands && !commandsPersonnel(run.table, step.ifCommands)) return null;
      // "plus or minus any modifiers, minimum 0" (Glossary › attempting missions, 2.b, p. 16). With no attempt in
      // progress the instruction has no effect.
      const attempt = run.table.attempt;
      if (attempt) {
        const field = step.kind === 'changeDraw' ? 'draw' : 'spend';
        run.table = { ...run.table, attempt: { ...attempt, [field]: Math.max(0, attempt[field] + step.n) } };
        if (step.kind === 'changeDraw') run.tail.drawChange = (run.tail.drawChange ?? 0) + step.n;
        else run.tail.spendChange = (run.tail.spendChange ?? 0) + step.n;
      }
      if (lead) run.record = { step: 'attemptChange' };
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
    if (step.kind === 'examine' && !examinesDrawDeck(step)) {
      // The verb examine on a dilemma selector (#2307, `game/examine.ts`): Math is Just Another Language's dilemma stack
      // (#2187), Cold Calculations' unchosen dilemmas (#2177). Nothing moves, and the record counts the cards shown.
      // Improved Scenery's top of the dilemma pile (#2604): as many as the printed cost of the card its cost discarded.
      if (!lead) return null;
      const orderUsed = subject.kind === 'order' ? state.log[subject.pending.entry] : undefined;
      const ran = runExamineInPlace(
        run.table,
        subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined,
        step,
        orderUsed?.kind === 'orderUsed' ? costRecordDiscardedCost(orderUsed.cost) : 0,
      );
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'removeFromGame') {
      // The verb remove from the game (#2297, `game/removeFromGame.ts`): a pick (#2013, Borg Nanoprobes) and the top of
      // the dilemma pile (#2284, Rayva) lead their stage; the cards revealed this way (#2308, Joachim) follow the reveal,
      // whose record names them.
      // Each card of a source (#2639, Cultist Attack) needs no pick, so it may follow another instruction too.
      // An order's own card after its exchange (#3043) is the third.
      const ownAfter = step.of.kind === 'thisCard' && subject.kind === 'order';
      if (step.of.kind !== 'revealedThisWay' && step.of.kind !== 'eachFromSource' && !ownAfter && !lead) return null;
      // The interrupt an order played (#2697, Historical Monitor): out of the game at once, as its record names it.
      if (ownAfter) {
        // After an exchange of the card itself (#3043, Borum Selfless Hero) the exchange's record names it.
        const exchanged =
          !lead && run.record?.step === 'exchangeDiscard' && 'into' in run.record && run.record.into === 'play' ? run.record : undefined;
        if (!lead && !exchanged) return null;
        const ran = removeOrderCard(run.table, subject.pending.id);
        if (!ran) return null;
        run.table = ran.table;
        run.record = exchanged ? { ...exchanged, removed: ran.removed } : { step: 'remove', ownCard: ran.removed };
        run.removedCount = ran.removed.length;
        continue;
      }
      // The resolving event's own removal (#2545) ends its model, whose end removes it.
      if (step.of.kind === 'thisCard' && (subject.kind !== 'resolving' || !subject.last)) return null;
      // The trigger's own card (#2457, Annexation Drone), wherever it now is.
      const source = subject.kind === 'trigger' ? subject.pending.target.source : undefined;
      const ran = runRemoveFromGame(run.table, step, input.ids, run.revealedThisWay, triggerEntry, source, input.roll);
      if (!ran) return null;
      run.table = ran.table;
      // The card removed at random (#2689, Warrior's Resolve), for a modify of its cost after it.
      if (step.of.kind === 'randomFromSource') run.picked = ran.picked;
      if (ran.record) run.record = ran.record;
      else if (run.record?.step === 'revealDilemmas') run.record = { ...run.record, removed: ran.removed };
      run.removedCount = ran.removed.length;
      continue;
    }
    if (step.kind === 'discard') {
      if (step.of.kind === 'fromHand') {
        // The verb discard on the hand's pick (#2353, `discardFromHand`): the cards the input names.
        if (!lead || !Array.isArray(input.ids)) return null;
        // Rescue Captives (#2548): any number of cards, up to as many as the source holds.
        const most = step.of.upToSource
          ? sourceCardsOf(run.table, step.of.upToSource).length
          : step.of.anyNumber
            ? // Amaros Freedom Fighter (#2877): any number of the cards that pass the test.
              run.table.hand.length
            : undefined;
        // Allies on the Inside (#2603): as many as the printed cost of the card the order's download took; Drapanas
        // Outbreak Historian (#2875): two for each completed mission.
        const of = fromHandWithCount(step.of, {
          downloadedCost: subject.kind === 'order' ? downloadedCostOf(subject.pending.steps ?? []) : 0,
          completedMissions,
          // Rhomboid Dronegar Sector (#2863): one for each headquarters mission.
          missionsCounted: (test) => missionsCounted(tableViewOf(run.table), test),
        });
        const ran = runDiscardFromHand(run.table, of, input.ids, subject.stage.steps.length > 1, most);
        if (!ran) return null;
        run.table = ran.table;
        run.record = ran.record;
        run.discarded = 'cards' in ran.record ? (ran.record.cards?.length ?? 0) : 0;
        continue;
      }
      if (step.of.kind === 'randomFromHand') {
        // The verb discard on the page's roll (#2531, Disruptive Presence): one card of the hand at random.
        const ran = runDiscardRandom(run.table, input.roll);
        if (!ran) return null;
        run.table = ran.table;
        if (lead) run.record = { step: 'discard', cards: ran.cards };
        else run.tail.discardedAtRandom = ran.cards;
        continue;
      }
      // The verb discard (#2329): Quintessence's top of the draw deck (#1904), as the draw deck holds. A cost (#2872,
      // Broca "Leader" of the Cardassian Union) is paid in full or refused.
      // Kira Nerys Rescuer (#2911): the bottom of the draw deck, as it holds.
      const cost = step.of.kind === 'drawDeckTop' && step.of.cost;
      if (cost && typeof step.of.count === 'number' && run.table.drawDeck.length < step.of.count) return null;
      const ran = runDiscard(run.table, step, run.downloaded, run.removedCount);
      run.table = ran.table;
      // A cost's cards by id (#2910), for Ocett Dogged Rival's "any other card" after it.
      // The names of a discard of the top (#2958), for a row that reads the discarded card (Four of Twelve).
      const fromTop = step.of.kind === 'drawDeckTop';
      if (lead)
        run.record = {
          step: 'discard',
          cards: ran.cards,
          ...(cost ? { ids: ran.ids } : {}),
          ...(fromTop ? { fromTop: true as const } : {}),
        };
      else {
        run.tail.discardedTop = ran.discardedTop;
        if (fromTop) run.tail.discardedTopCards = ran.cards;
      }
      continue;
    }
    if (step.kind === 'modify') {
      // The verb modify of an order (#2557): the change on each card of the selector until `nextTurn` (`turnTimed`).
      // Preeminent Precision's "that ship", the ship its cost recorded; Face Off's "each of your [Vid] personnel", the
      // unstopped personnel the player commands now (`ModifyOf`).
      // Full Throttle (#2624): the ship the player picks among `yourShipCandidates`, none with no candidate; Hidden
      // Resource: each ship of the test the player commands now.
      // Warrior's Resolve (#2689): with `byPickedCost`, the cost of the card the removal before it took, after it.
      // A Royal Welcome (#2698): "That personnel", the card the download of this stage placed, where it is now; as a
      // lead it has none.
      const of = step.of;
      if (step.gainsSkillOf) {
        // Lursa Romulan Conspirator (#2865): one skill of the personnel the use named, the player's pick, on her own card
        // for the attempt; a subject with no skill gives none. Hoshi Sato Damaged Linguist (#2949): of the personnel
        // present the use named; Kathryn Janeway Mostly Assimilated (#2949): any skill.
        if (!lead || subject.kind !== 'trigger') return null;
        const { source } = subject.pending.target;
        const gainOf = step.gainsSkillOf;
        // Brathaw First Mate (#3073): those the mission the source is at requires.
        const [from] =
          gainOf.kind === 'anySkill' || gainOf.kind === 'itsMission'
            ? []
            : selectedCardsOf(gainOf, state.log[subject.pending.entry], run.table);
        const options =
          gainOf.kind === 'anySkill'
            ? SKILLS
            : gainOf.kind === 'itsMission'
              ? skillsOfItsMissionOf(run.table, source)
              : skillsNowOf(run.table, from);
        if (options.length ? typeof input.skill !== 'string' || !options.includes(input.skill) : input.skill !== undefined) return null;
        const skills = input.skill !== undefined ? [input.skill] : [];
        if (skills.length)
          run.table = setUntil(
            run.table,
            { title: subject.pending.name, sourceId: source, targetId: source, changes: {}, skills },
            step.until !== 'attempt',
          );
        run.record = {
          step: 'modify',
          cards: skills.length ? [cardName(run.table, source)] : [],
          changes: {},
          ...(skills.length ? { skills, ...(from !== undefined ? { from: cardName(run.table, from) } : {}) } : {}),
        };
        continue;
      }
      if (of.kind === 'attemptedMission') {
        // Chakotay Steadfast Commander (#2954): each attribute requirement of the attempted mission, to the end of the
        // attempt, by a count of the player's completed missions.
        if (!lead || subject.kind !== 'trigger' || !step.requirementAttributes) return null;
        const ran = runRequirementAttributesChange(
          run.table,
          { id: subject.pending.target.source, title: subject.pending.name },
          step.requirementAttributes,
        );
        if (!ran) return null;
        run.table = ran.table;
        run.record = ran.record;
        continue;
      }
      if (of.kind === 'combatTotal') {
        // Vision of Violence (#2655): an addition to the total of the combat in progress, by the card the use played,
        // of the printed values of the card the player picks (`byPickedAttributeOf`); none with no candidate. The combat
        // is another effect's, which waits for its result under this one (`strengthCombatOf`).
        if (!lead || subject.kind === 'resolving') return null;
        const combat = strengthCombatOf(run.table);
        if (!combat) return null;
        const by =
          subject.kind === 'order'
            ? { title: subject.pending.name, sourceId: subject.pending.id }
            : subject.kind === 'trigger'
              ? { title: subject.pending.name, sourceId: subject.pending.target.source }
              : null;
        if (!by) return null;
        const pick = step.byPickedAttributeOf;
        const sources = pick ? modifyPickCandidates(run.table, pick) : [];
        const ids = Array.isArray(input.ids) ? input.ids : [];
        if (sources.length ? ids.length !== 1 || !sources.some((c) => c.id === ids[0]) : ids.length) return null;
        const source = sources.find((c) => c.id === ids[0]);
        // I.K.S. Lukara (#3067): the values of its own card, as the table reads them now.
        const ownAmount = step.byOwnAttribute ? ownAttributeOf(run.table, by.sourceId, step.byOwnAttribute) : 0;
        const own = step.byOwnAttribute ? Object.fromEntries(Object.keys(step.changes).map((q) => [q, ownAmount])) : null;
        const changes = pick ? pickedAttributeChangesOf(step, source?.card) : pickedAttributeChangesOf(step, own);
        const amount = Object.values(changes).reduce((sum, n) => sum + (n ?? 0), 0);
        if (amount) run.table = withCombatAddition(run.table, combat, amount, by);
        const fromId = source?.id ?? (step.byOwnAttribute ? by.sourceId : undefined);
        run.record = { step: 'modify', cards: [], changes, total: true, ...(fromId ? { from: cardName(run.table, fromId) } : {}) };
        continue;
      }
      // Arridor "Great Sage" (#2949): the skills of the card the reveal before it revealed, with the reveal.
      const afterPick = step.byPickedCost !== undefined || step.gainsSkillsOfPicked !== undefined;
      const follows = afterPick || of.kind === 'downloaded';
      // Delegated Assignment (#2636): a trigger's change of the personnel its use named (`eventSubject`), still in play.
      // T'Les Syrrannite (#2949): of the personnel present it named (`presentSubject`); Arridor: of its own card. Karyn
      // Archer Displaced Descendant, Gabriel Bell American Hero (#2974): of each personnel of a test the player commands.
      const order = subject.kind === 'order' && of.kind !== 'eventSubject' ? subject.pending : null;
      const trigger =
        subject.kind === 'trigger' &&
        (of.kind === 'eventSubject' || of.kind === 'presentSubject' || of.kind === 'thisCard' || of.kind === 'commandedPersonnel')
          ? subject.pending
          : null;
      // A "when you play" change (#2902, Stadi Focused, Ruk Old One Servitor): by the played card. A play records no cost ship.
      const played = subject.kind === 'play' && of.kind !== 'eventSubject' && of.kind !== 'costShip' ? subject.pending : null;
      const by = order
        ? { title: order.name, sourceId: order.id }
        : played
          ? { title: played.name, sourceId: played.id }
          : trigger && { title: trigger.name, sourceId: trigger.target.source };
      if (!by) return null;
      if (lead ? afterPick : !follows) return null;
      let targets: CardInstance[];
      if (of.kind === 'costShip') targets = run.table.missions.flatMap((s) => s.ships).filter((c) => c.id === order?.ship);
      else if (of.kind === 'commandedShips') targets = commandedShipsOf(run.table, of.test);
      else if (of.kind === 'eventSubject' || of.kind === 'presentSubject') {
        const named = trigger ? selectedCardsOf(of, state.log[trigger.entry], run.table) : [];
        targets = personnelCandidateGroups(run.table)
          .flatMap((g) => g.cards.map((c) => c.card))
          .filter((c) => named.includes(c.id));
      } else if (of.kind === 'downloaded') targets = run.downloaded.flatMap((c) => findInstanceAnywhere(run.table, c.id)?.instance ?? []);
      else if (of.kind === 'yourShip') {
        const ships = yourShipCandidates(run.table, of);
        const ids = Array.isArray(input.ids) ? input.ids : [];
        if (ships.length ? ids.length !== 1 || !ships.some((c) => c.id === ids[0]) : ids.length) return null;
        targets = ships.filter((c) => c.id === ids[0]);
      } else if (of.kind === 'thisCard') {
        // Koral Dour Smuggler (#2910): "he is attributes +2", the played card itself, where it is now; a prevent's
        // own card is not modelled. Arridor "Great Sage" (#2949): a trigger's source card. Four of Twelve
        // Standardization Drone, I.S.S. Avenger Admiral's Ship (#3051): an order's own card, kept to the end of the turn
        // where it is now, stopped or moved.
        const id = order ? order.id : played ? played.id : trigger?.target.source;
        if (id === undefined) return null;
        targets = [id].flatMap((c) => findInstanceAnywhere(run.table, c)?.instance ?? []);
      } else
        targets = personnelCandidateGroups(run.table)
          .flatMap((g) => g.cards.map((c) => c.card))
          .filter((c) => downloadTakes({ test: of.test }, c.card));
      // Torture (#2605): the printed skills of the card of `gainsSkillsOf` the player picks, none with no candidate. The
      // pick is the instruction's input, so the instruction leads its stage.
      let skills: string[] = [];
      let from: string | undefined;
      if (step.gainsSkillsOf) {
        const sources = gainsSkillsCandidates(run.table, step.gainsSkillsOf);
        const ids = Array.isArray(input.ids) ? input.ids : [];
        if (!lead || (sources.length ? ids.length !== 1 || !sources.some((c) => c.id === ids[0]) : ids.length)) return null;
        const source = sources.find((c) => c.id === ids[0]);
        if (source) {
          skills = skillLevelsOf(source.card?.skills);
          from = cardName(run.table, source.id);
        }
      }
      // Arridor "Great Sage" (#2949): the printed skills of the revealed card, when it passes the test.
      if (step.gainsSkillsOfPicked && run.picked && downloadTakes({ test: step.gainsSkillsOfPicked }, run.picked.card)) {
        skills = skillLevelsOf(run.picked.card?.skills);
        from = cardName(run.table, run.picked.id);
      }
      // Wixiban Old Friend (#2954): one level of each skill the attempted mission's requirements name.
      if (step.gainsRequirementSkillsOfAttemptedMission) skills = attemptedMissionRequirementSkillsOf(run.table);
      // A change of 0 adds no `turnTimed` entry (#2689): a removed card that is no [Kli] personnel changes no ship.
      // Wixiban Old Friend (#2954): the attempted mission's span added to each quantity of `bySpanOfAttemptedMission`.
      const changes = withAttemptedMissionSpan(modifyChangesOf(step, run.picked?.card), step.bySpanOfAttemptedMission, run.table);
      // A gained text (#2913, Kirk's "may be excluded from random selections") is a change with no number.
      const grants = step.grantsExclusionFromRandomSelections === true;
      // T'Les Syrrannite (#2949): a gained keyword is a change with no number too.
      const keywords = step.gainsKeywords ?? [];
      const changed = Object.keys(changes).length || skills.length || grants || keywords.length ? targets : [];
      // Rom Younger Brother (#2975): "until the end of the dilemma", keyed to the faced dilemma, which
      // `pruneDilemmaTimed` drops when it is no longer faced.
      const faced = step.until === 'dilemma' ? facedDilemmaOf(run.table)?.id : undefined;
      for (const target of changed)
        run.table = setUntil(
          run.table,
          {
            ...by,
            targetId: target.id,
            changes: { ...changes },
            ...(skills.length ? { skills: [...skills] } : {}),
            ...(keywords.length ? { keywords: [...keywords] } : {}),
            ...(grants ? { mayExcludeFromRandomSelections: true as const } : {}),
            ...(faced !== undefined ? { untilDilemma: faced } : {}),
          },
          step.until === undefined,
        );
      const modified = {
        cards: changed.map((c) => cardName(run.table, c.id)),
        changes,
        ...(skills.length ? { skills } : {}),
        ...(from ? { from } : {}),
        ...(keywords.length && changed.length ? { keywords } : {}),
        ...(grants && changed.length ? { granted: true as const } : {}),
      };
      if (lead) run.record = { step: 'modify', ...modified };
      else run.tail.modified = modified;
      continue;
    }
    if (step.kind === 'flipMission') {
      // Meridian, Neutral Sector (#2189): the trigger's source is the mission card of its slot, turned over by the same
      // table change as the table's flip of a mission, so the stage is one entry and one undo.
      // An order of the mission card (#2857, Genesis Planet) flips it the same way, after the place that leads its stage.
      const id = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      const slot = id === undefined ? -1 : run.table.missions.findIndex((m) => m.mission?.id === id);
      if (id === undefined || slot < 0) return null;
      run.table = tableReducer(run.table, { type: 'flipMission', id });
      const flip = { mission: missionName(run.table, slot), flipped: !!run.table.missions[slot].mission?.flipped };
      if (lead) run.record = { step: 'flipMission', ...flip };
      else run.tail.flippedMission = flip;
      continue;
    }
    if (step.kind === 'restoreRange') {
      // Monac Shipyards Honor the Fallen (#2823): each ship of the selector with a Range used this turn has its full Range
      // again, its entry of `rangeUsed` cleared as `nextTurn` clears them all. The record names the ships restored.
      // Maleth (#3070): of the ships the use recorded as involved.
      const involved =
        step.of.kind === 'eventInvolved' ? new Set(triggerEntry?.kind === 'triggerUsed' ? triggerEntry.unstopScope : []) : null;
      const ships = commandedShipsOf(run.table, step.of.kind === 'commandedShips' ? step.of.test : [{ types: ['ship'] }]).filter(
        (sh) => (!involved || involved.has(sh.id)) && (run.table.rangeUsed?.[sh.id] ?? 0) > 0,
      );
      if (ships.length) {
        const rangeUsed = { ...run.table.rangeUsed };
        for (const sh of ships) delete rangeUsed[sh.id];
        const { rangeUsed: _used, ...rest } = run.table;
        run.table = Object.keys(rangeUsed).length ? { ...rest, rangeUsed } : rest;
      }
      const restored = ships.map((sh) => cardName(start, sh.id));
      if (lead) run.record = { step: 'restoreRange', ships: restored };
      else if (restored.length) run.tail.restoredRange = restored;
      continue;
    }
    // Every instruction below leads its stage, but the score for each card the lead took (#2822, Cardassian Outskirts).
    if (!lead && !(step.kind === 'score' && step.perPick)) return null;
    if (step.kind === 'searchDilemmaPile') {
      // Not Easily Avoided (#2152): one dilemma of the pile aside, the rest shuffled in the order the action carries,
      // then the chosen one on top; Machinations (#2664) of a cost read from the effect's records, to the dilemma stack.
      // An empty pile, or one with no dilemma that qualifies, takes no pick.
      const ran = runSearchDilemmaPile(
        run.table,
        step,
        Array.isArray(input.ids) ? input.ids : [],
        input.order,
        recordsSoFar(start, subject),
      );
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'examine') {
      // The verb examine on the top of the draw deck (#1809, `game/examine.ts`), with a count read now (#3051).
      const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      const ran = examinesDrawDeck(step) ? runDrawDeckExamine(run.table, withExamineCount(run.table, step, source), input) : null;
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'download') {
      const shuffles = subject.stage.steps.some((s) => s.kind === 'shuffle');
      const unshuffled = shuffles ? {} : { shuffled: false };
      if (step.of.kind === 'copyOfCommanded') {
        // Second Edition (#1746): a personnel the player commands with a copy in the draw deck (`downloadCopyOf`), into
        // the hand by the verb download (#2358, `game/download.ts`).
        const copy = input.personnelId ? downloadCopyOf(run.table, input.personnelId) : null;
        if (!copy) return null;
        run.picked = findInstanceAnywhere(run.table, input.personnelId!)?.instance;
        const next = downloadIntoHand(run.table, [copy.id]);
        if (!next) return null;
        run.table = next;
        run.record = { step: 'download', cards: [cardName(start, copy.id)], copyOf: cardName(start, input.personnelId!), ...unshuffled };
        continue;
      }
      if (!Array.isArray(input.ids)) return null;
      // A download of no card that the instructions after it go on from (#2403, `downloadMayTakeNone`): the deck is searched
      // and shuffled all the same ("Then shuffle your deck", Play and Draw Cards › Important Game Terms, p. 9).
      if (input.ids.length === 0 && lead && downloadMayTakeNone(subject.stage)) {
        run.record = { step: 'download', cards: [], ...unshuffled };
        continue;
      }
      const ids = [...new Set(input.ids)];
      const to = step.to;
      // Regency 1 Alliance Flagship (#2877): one for each mission that passes a test; Amaros Freedom Fighter: as many as
      // the effect's discard took.
      const most = downloadTakesCount(to)
        ? downloadMost(step.upTo, {
            ...(typeof step.upTo === 'object' && step.upTo.kind === 'perMission' ? { reader: tableViewOf(start) } : {}),
            discarded: discardedCountOf(recordsSoFar(start, subject) ?? []),
          })
        : 1;
      if (ids.length !== input.ids.length || ids.length === 0 || ids.length > most) return null;
      const byId = new Map(run.table.drawDeck.map((c) => [c.id, c]));
      const of = eventDownloadOf(state, subject.kind === 'trigger' || subject.kind === 'order' ? subject.pending : null, step.of);
      if (
        !ids.every((id) => byId.has(id) && downloadTakes(of, byId.get(id)!.card) && downloadHeadquartersTakes(run.table, to, byId.get(id)!))
      )
        return null;
      // Fourth Neonatal Drone, Gint Avaricious Author (#2876), Crom Open-minded (#2875): a rule of the cards picked together.
      if (
        !downloadPickAllows(
          step.pick,
          ids.map((id) => byId.get(id)!.card),
          run.table.hand.length,
        )
      )
        return null;
      const names = ids.map((id) => cardName(start, id));
      run.downloaded = ids.map((id) => byId.get(id)!);
      // The card a draw after it tests (#2512, `ifPicked`): "If neither of those personnel are Human".
      run.picked = run.downloaded[0];
      if (to.kind === 'hand' || to.kind === 'drawDeckTop') {
        // The verb download (#2357, `game/download.ts`): into the hand; on top of the draw deck (#1811) after the
        // shuffle of its stage.
        const next = downloadIntoHand(run.table, ids);
        if (!next) return null;
        run.table = next;
        if (to.kind === 'drawDeckTop') run.toTop = ids[0];
        // Allies on the Inside (#2603): the printed cost of the cards taken, for the discard of a later stage.
        const cost =
          subject.kind === 'order' && readsDownloadedCost(subject.pending.model?.steps ?? [])
            ? { cost: run.downloaded.reduce((sum, c) => sum + printedCost(c.card), 0) }
            : {};
        run.record = {
          step: 'download',
          cards: names,
          ...(to.kind === 'drawDeckTop' ? { placed: ON_TOP_OF_THE_DRAW_DECK } : {}),
          ...cost,
          ...unshuffled,
        };
        continue;
      }
      if (to.kind === 'thisAwayTeam') {
        // A mission's spend (#2098): into the away team of the mission whose spend runs, "place him or her on this planet".
        // The verb download (#2358, `game/download.ts`).
        if (subject.kind !== 'spend') return null;
        const next = downloadIntoAwayTeam(run.table, ids, subject.slot);
        if (!next) return null;
        run.table = next;
        run.record = { step: 'download', cards: names, placed: INTO_ITS_AWAY_TEAM, ...unshuffled };
        continue;
      }
      if (to.kind !== 'aboardShip' && to.kind !== 'aboardThis') {
        // A place destination (#2320, `placeDownloaded`), or one per card (`each`): each card in pick order to the first
        // route an earlier card did not take whose test it passes, or to the route's `otherwise` when its destination is
        // not there (#2538). The record names the first card's place, and a second card's only when it went to the
        // discard pile (#2175, Kreetassa's `discarded`); any other set of places, each card's (`placeEach`, #2538).
        const holder = subject.kind === 'trigger' ? subject.pending.instance?.id : undefined;
        const routes: DownloadRoute[] = to.kind === 'each' ? [...to.to] : [{ to }];
        const placed: string[] = [];
        // A ship placed on a ship row (#2823), for a `chooseValue` of a later stage that keeps a value on it.
        let shipId: string | undefined;
        for (const id of ids) {
          const route = routes.findIndex((r) => !r.test || downloadTakes({ test: r.test }, byId.get(id)!.card));
          const at = routes[route];
          const done = !at
            ? null
            : (placeDownloaded(run.table, id, at.to, holder) ??
              (at.otherwise ? placeDownloaded(run.table, id, at.otherwise, holder) : null));
          if (!done) return null;
          run.table = done.table;
          placed.push(done.placed);
          shipId = done.shipId ?? shipId;
          // A route of `each` takes one card; a single destination takes each card (#2878, to a headquarters mission).
          if (to.kind === 'each') routes.splice(route, 1);
        }
        // "(It is stopped.)" (#2823): each card placed in play arrives stopped.
        if (step.stopped) run.table = setStatus(run.table, ids, { stopped: true });
        const forOpponent = to.kind === 'each' && to.forOpponent ? { forOpponent: true as const } : {};
        run.record =
          placed.length === 1 || to.kind !== 'each' || (placed.length === 2 && placed[1] === 'in the discard pile')
            ? {
                step: 'download',
                cards: names,
                placed: placed[0],
                ...(placed.length === 2 && placed[1] === 'in the discard pile' ? { discarded: names[1] } : {}),
                ...(shipId ? { shipId } : {}),
                ...forOpponent,
                ...unshuffled,
              }
            : { step: 'download', cards: names, placeEach: placed, ...forOpponent, ...unshuffled };
        continue;
      }
      if (subject.kind !== 'play') return null;
      const ship = downloadPlaceShipsOf(run.table, subject.pending, step.to).find((sh) => sh.id === input.shipId);
      if (!ship) return null;
      const cost = downloadPlayCost(step, printedCost(byId.get(ids[0])!.card));
      // The verb download (#2358, `game/download.ts`): aboard through the move primitive, or with `play` (#1811) the
      // charged move of the play, which joins the play's entry as `played`.
      const move: Extract<TableAction, { type: 'move' }> | undefined =
        cost === null
          ? undefined
          : {
              type: 'move',
              id: ids[0],
              to: { zone: 'crew', shipId: ship.id },
              ...(step.play
                ? {
                    cost,
                    costSource: { title: subject.pending.model.title, reason: `played aboard this ship at cost −${step.play.discount}` },
                  }
                : {}),
              ...(input.ruleWarnings?.length ? { ruleWarnings: input.ruleWarnings } : {}),
            };
      const boarded = downloadAboard(run.table, ids[0], ship.id, move);
      if (!boarded) return null;
      run.table = boarded;
      if (move) run.played = move;
      run.record = {
        step: 'download',
        cards: names,
        ...(cost === null ? { placed: `aboard ${cardName(start, ship.id)}` } : {}),
        ...unshuffled,
      };
      continue;
    }
    if (step.kind === 'take') {
      // The verb take (#2360, `game/take.ts`): U.S.S. Phoenix's (#2197) card of the test into the hand, one while one is
      // there, revealed to all players; Kira Nerys's (#2264) from the bot's brig too; Elder T'Pol's (#2282) each card
      // removed from the game of the test into the draw deck.
      const ran = runTake(run.table, step, input.ids);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'chooseValue') {
      if (step.of.kind === 'skill') {
        // Renewal Scroll (#1837): one skill of the card the order's cost placed on its card, kept on that card; A Royal
        // Welcome (#2698): any skill less its exclusions, named for the opponent.
        // Benjamin Finney Bitter Records Officer (#3090): a play's, kept on the played card.
        if ((subject.kind !== 'order' && subject.kind !== 'play') || typeof input.skill !== 'string') return null;
        if (!chooseSkillOptions(run.table, subject.pending.id, step.of).includes(input.skill)) return null;
        // Benjamin Sisko Outlaw (#3054): a pick that lasts while the card stays in play.
        run.table = tableReducer(run.table, {
          type: 'setNamed',
          id: subject.pending.id,
          named: input.skill,
          ...(step.of.inPlay ? { namedInPlay: true as const } : {}),
        });
        run.record = { step: 'choose', skill: input.skill, ...(step.of.forOpponent ? { forOpponent: true as const } : {}) };
        continue;
      }
      if (step.of.kind === 'affiliation' && step.of.anyOn) {
        // Sector 21396 Commandeer Prototype (#2823): any affiliation, kept on the ship the download before it placed, which
        // the download's stage always places.
        const ship = downloadedShipOf(run.table, recordsSoFar(start, subject));
        if (!ship || typeof input.affiliation !== 'string' || !chooseAffiliationOptions(run.table, step.of).includes(input.affiliation))
          return null;
        run.table = tableReducer(run.table, { type: 'setKeptAffiliation', id: ship.id, affiliation: input.affiliation });
        run.record = { step: 'affiliation', card: cardName(start, ship.id), affiliation: input.affiliation };
        continue;
      }
      if (step.of.kind === 'affiliation') {
        // Mitena Haro Planted Observer (#2025): an affiliation of `chooseAffiliationOptions`, kept on the order's card. With
        // none to pick the instruction takes no pick, and executing the order again ends the earlier effect.
        if (subject.kind !== 'order') return null;
        const options = chooseAffiliationOptions(run.table, step.of);
        if (
          options.length === 0
            ? input.affiliation !== undefined
            : typeof input.affiliation !== 'string' || !options.includes(input.affiliation)
        ) {
          return null;
        }
        run.table = tableReducer(run.table, {
          type: 'setKeptAffiliation',
          id: subject.pending.id,
          ...(input.affiliation ? { affiliation: input.affiliation } : {}),
        });
        run.record = {
          step: 'affiliation',
          card: cardName(start, subject.pending.id),
          ...(input.affiliation ? { affiliation: input.affiliation } : {}),
        };
        continue;
      }
      // An `of` that none of the blocks above handles changes nothing, as before.
      continue;
    }
    if (step.kind === 'chooseOne') {
      // Two of Nine Transtator Drone (#2018), an event's resolve (#2530, Tacking Into the Wind): the choice changes no
      // card; the option's instructions are the stages after it.
      // A trigger's (#2567): an option with a cost is paid when chosen, the pick in `input.ids`, all or nothing.
      // A play's (#2849, The Doctor Emergency Command Hologram): its options have no cost.
      if (subject.kind === 'spend' || subject.kind === 'state' || !isIndex(input.option)) return null;
      const option = step.options[input.option];
      if (!option) return null;
      // An option that begins combat (#2652, All-Out War) only while a group may begin it.
      if (option.steps.some((s) => s.kind === 'combat' && beginGroupsOf(run.table, s).length === 0)) return null;
      // An option with a condition (#3072, Waken Superior Sleeper) only while it holds.
      if (option.condition && !option.condition.holds(tableViewOf(run.table))) return null;
      let paidNames: Partial<Record<'stopped' | 'revealed' | 'killed' | 'removed', string[]>> = {};
      if (option.cost?.length) {
        const sourceId =
          subject.kind === 'trigger'
            ? subject.pending.target.source
            : subject.kind === 'order' || subject.kind === 'play'
              ? subject.pending.id
              : subject.event.id;
        const paid = costStepsPaid(run.table, option.cost, sourceId, cardName(run.table, sourceId), () => undefined, {
          ...(input.ids !== undefined ? { ids: input.ids } : {}),
        });
        if (!paid) return null;
        run.table = paid.table;
        // The cards each step took, by its verb (#2865): Alice 471's reveal of the hand or kill of herself,
        // or Sha Ka Ree's removal of a ship from the game (#2822).
        for (const p of paid.paid) {
          const key =
            p.step.kind === 'reveal' ? 'revealed' : p.step.kind === 'kill' ? 'killed' : p.step.kind === 'remove' ? 'removed' : 'stopped';
          paidNames = { ...paidNames, [key]: [...(paidNames[key] ?? []), ...p.names] };
        }
      }
      run.record = { step: 'option', option: input.option, text: option.text, ...paidNames };
      continue;
    }
    if (step.kind === 'removeDamage') {
      // The verb remove damage (#2297, `game/removeDamage.ts`): B'Elanna Torres Straightforward Engineer (#2019), one
      // Damage card on her ship. A trigger's ship (#2188) is its source: the ship of the removal of damage at a
      // headquarters, or a ship at Tellarite Cargo Lane's mission. A play's (#2849, The Doctor Emergency Command
      // Hologram) is the played card.
      if ((subject.kind !== 'order' && subject.kind !== 'trigger' && subject.kind !== 'play') || !Array.isArray(input.ids)) return null;
      const sourceId = subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
      const ran = runRemoveDamage(run.table, step, sourceId, input.ids);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'nameCard') {
      // Data From the City of Rateg, Roger Korby (#2024): a card title, kept on the order's card, or on the played card
      // of a "when you play" effect (#1789). A dilemma, or a dilemma or an event, may be any title, as the named dilemma of a
      // `nameDilemma` cost choice; a commanded personnel must be one of `nameCardTitles`. A trigger's name is kept on its
      // source card, Sendrii System's on the mission card (#2150).
      if ((subject.kind !== 'order' && subject.kind !== 'play' && subject.kind !== 'trigger') || typeof input.name !== 'string')
        return null;
      const named = input.name.trim();
      if (!named) return null;
      const holder = subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
      if (step.of.kind === 'commandedPersonnel' && !nameCardTitles(run.table, step.of, holder).includes(named)) return null;
      // A dilemma beneath one of the player's missions (#2920) must be one of them.
      if (step.of.kind === 'beneathYourMissions' && !dilemmasBeneathMissionsTitles(run.table).includes(named)) return null;
      // A region (#2954) must be one of the card data's.
      if (step.of.kind === 'region' && !nameableRegions().includes(named)) return null;
      // A name that lasts the turn (#2920) keeps the turn it was named in, as a `nameDilemma` cost choice's (#2141); one
      // that lasts while the card is in play (#2954) is marked so.
      run.table = tableReducer(run.table, {
        type: 'setNamed',
        id: holder,
        named,
        ...(step.until === 'turn' ? { namedTurn: run.table.turn } : step.until === 'inPlay' ? { namedInPlay: true as const } : {}),
      });
      run.record = { step: 'name', named };
      continue;
    }
    if (step.kind === 'kill') {
      // The verb kill (#2329): Empok Nor Deadly Salvage's random selector (#2185), the personnel the page rolled; an
      // order's pick (#2696, Flaw in the Plan), the personnel the player picked; the ability's own card (#3043).
      const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      const ran = runKill(run.table, step.of, Array.isArray(input.ids) ? input.ids : [], source);
      if (!ran) return null;
      run.table = ran.table;
      if (lead) run.record = ran.record;
      continue;
    }
    if (step.kind === 'unrevealedDilemma') {
      // Step 3.b (#2186): the dilemma the use recorded (`dilemmaId`), while it is still the face-down top card of the
      // stack. Otherwise the stage does nothing, and its record says so.
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const id = used?.kind === 'triggerUsed' ? used.dilemmaId : undefined;
      const top = run.table.dilemmaStack[0];
      const attempt = run.table.attempt;
      if (!attempt || !top || top.id !== id || top.face !== 'down') {
        if (lead) run.record = { step: 'unrevealedDilemma' };
        continue;
      }
      if (step.to === 'overcome') {
        // Beneath the attempted mission, face up, as an overcome dilemma: "A dilemma being placed beneath a mission for
        // any reason is being overcome" (Glossary › dilemmas). It is never revealed, so no reveal snapshot is taken.
        const name = cardName(start, top.id);
        run.table = tableReducer(run.table, {
          type: 'move',
          id: top.id,
          to: { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' },
        });
        if (lead) run.record = { step: 'unrevealedDilemma', to: 'overcome', card: name, mission: missionName(start, attempt.missionIndex) };
      } else if (step.to === 'stackBottom') {
        run.table = { ...run.table, dilemmaStack: [...run.table.dilemmaStack.slice(1), top] };
        if (lead) run.record = { step: 'unrevealedDilemma', to: 'stackBottom' };
      } else {
        // The order the page rolled (`withShuffleOrders`), so the reducer rolls nothing.
        if (!Array.isArray(input.order)) return null;
        run.table = tableReducer(run.table, { type: 'shuffle', location: 'dilemmaStack', order: input.order });
        if (lead) run.record = { step: 'unrevealedDilemma', to: 'shuffleStack' };
      }
      continue;
    }
    if (step.kind === 'unstop') {
      // The verb unstop (#2347, `game/stop.ts`) on the set primitive: Furel Resistance Scout (#2020), from 0 to `upTo`
      // distinct candidates (`unstopCandidates`). A trigger's (#2197) reads the place its use recorded; `each` takes
      // every candidate, with no pick.
      if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
      const candidates =
        subject.kind === 'order'
          ? unstopCandidates(run.table, step, subject.pending.id, orderLeftPresent(state.log[subject.pending.entry]))
          : triggerUnstopCandidatesOf(state, subject.pending, step);
      const ran = runUnstop(run.table, step, candidates, step.each ? candidates.map((c) => c.id) : input.ids);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'destroy') {
      // The verb destroy (#2329): Sickbay's own card (#2190), out of the core with the cards on it; or (#2347) the events
      // in play the player picks, "Destroy an event." (#2014) and Azetbur Visionary Chancellor's three (#2282).
      // At What Cost?'s "Destroy this event." (#2543): the resolving event, as the last instruction of its model, whose end
      // (`finishResolving`) moves it to the discard pile, so the instruction moves nothing itself.
      if (step.of.kind === 'thisCard' && subject.kind === 'resolving') {
        if (!subject.last) return null;
        run.record = { step: 'destroy', thisEvent: true };
        continue;
      }
      // An order's event in the core (#2653): Point Blank Strike's "Otherwise, destroy this event." after its engagement.
      if (step.of.kind === 'thisCard' && subject.kind !== 'trigger' && subject.kind !== 'order') return null;
      // Signs of Sentience (#2555), Moment of Triumph (#2558): an event of a cost below a number the order's cost
      // recorded, the count of its reveal or the cost of the personnel it stopped; Vorta Discipline (#2646): one of a cost
      // equal to or less than the cost of the personnel it killed.
      const orderUsed = subject.kind === 'order' ? state.log[subject.pending.entry] : undefined;
      const costBound = step.of.kind === 'eventsInPlay' ? eventsCostBoundOf(step.of) : undefined;
      const bound = costBound && orderUsed?.kind === 'orderUsed' ? costRecordBound(orderUsed.cost, costBound) : 0;
      const pick =
        step.of.kind === 'eventsInPlay'
          ? { ids: input.ids, candidates: destroyEventCandidates(run.table, eventsInPlayTest(step.of, bound)) }
          : undefined;
      const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      const ran = runDestroy(run.table, step, source, pick);
      if (!ran) return null;
      // The event destroyed, for a draw of its cost after it (#2547, Worth the Price): one picked event.
      if (pick && Array.isArray(pick.ids) && pick.ids.length === 1) run.picked = findInstanceAnywhere(run.table, pick.ids[0])?.instance;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'return') {
      // The verb return (#2553): the events in play of the test the player picks, to the hand, Rule of Acquisition #76's
      // "Return a Rule to its owner's hand.", the order's own card a candidate; or (#2784) one personnel at random present
      // with the ability's own card, on the page's roll.
      const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      // Or (#2880) the personnel the trigger's use named, Phlox Damaged Doctor's "return that personnel to his or her
      // owner's hand".
      const ran =
        step.of.kind === 'eventSubject'
          ? runReturnSelected(run.table, selectedCardsOf(step.of, triggerEntry, run.table))
          : step.of.kind === 'randomPresent'
            ? runReturnRandom(run.table, source, input.roll)
            : // Willard Decker Recommended Replacement (#2910): one personnel of the test the player commands, his own card too.
              step.of.kind === 'commandedPersonnel'
              ? runReturn(run.table, {}, { ids: input.ids, candidates: returnPersonnelCandidates(run.table, step.of.test) })
              : runReturn(run.table, step.of, { ids: input.ids, candidates: destroyEventCandidates(run.table, step.of.exactly?.test) });
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'takeNamedDilemmas') {
      // Krim Thoughtful Tactician (#2026): a dilemma title, each copy of it in the bot's dilemma pile
      // beneath a completed mission (the player's pick when more than one), then the pile shuffled face down in the
      // order the action carries. With no completed mission no copy moves, and the pile is still shuffled.
      if (typeof input.name !== 'string') return null;
      const named = input.name.trim();
      // Any title is a name, as for `nameCard`'s dilemma: one with no copy in the pile takes none.
      if (!named) return null;
      if (step.removeChosen) {
        // My Patience Has Limits (#2620): every copy revealed, then none, one or each removed from the game; each for
        // `losePoints` more points, lost once, refused with no points to lose.
        if (subject.kind !== 'order' || input.missionIndex !== undefined) return null;
        const choice = input.remove;
        if (choice !== 'none' && choice !== 'one' && choice !== 'each') return null;
        if (choice === 'each' && run.table.score <= 0) return null;
        const copies = namedDilemmaCopies(run.table, named);
        const leaving = choice === 'each' ? copies : choice === 'one' ? copies.slice(0, 1) : [];
        const removed = removeFromGame(
          run.table,
          leaving.map((c) => c.id),
        );
        if (!removed) return null;
        const scored = choice === 'each' ? tableReducer(removed, { type: 'adjustScore', delta: -step.removeChosen.losePoints }) : removed;
        const points = scored.score - removed.score;
        run.table = tableReducer(scored, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
        run.record = {
          step: 'takeDilemmas',
          named,
          cards: leaving.map((c) => cardName(start, c.id)),
          removed: true,
          revealed: copies.length,
          ...(choice === 'each' ? { points } : {}),
        };
        continue;
      }
      if (step.removeOne) {
        // Ohhhh! Nothing Happened! (#2513): the first copy found leaves the pile, removed from the game, with no mission.
        if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
        if (input.missionIndex !== undefined) return null;
        const copy = namedDilemmaCopies(run.table, named).slice(0, 1);
        const removed = removeFromGame(
          run.table,
          copy.map((c) => c.id),
        );
        if (!removed) return null;
        run.table = tableReducer(removed, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
        run.record = { step: 'takeDilemmas', named, cards: copy.map((c) => cardName(start, c.id)), removed: true };
        continue;
      }
      if (subject.kind !== 'order') return null;
      const missions = completedMissionSlots(run.table);
      const missionIndex = missions.length === 1 && input.missionIndex === undefined ? missions[0] : input.missionIndex;
      if (missions.length ? missionIndex === undefined || !missions.includes(missionIndex) : input.missionIndex !== undefined) return null;
      const copies = missionIndex === undefined ? [] : namedDilemmaCopies(run.table, named);
      run.table = copies.reduce<TableState>(
        (t, c) =>
          tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: missionIndex!, pile: 'underMission' } }),
        run.table,
      );
      run.table = tableReducer(run.table, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
      run.record = {
        step: 'takeDilemmas',
        named,
        cards: copies.map((c) => cardName(start, c.id)),
        ...(copies.length ? { mission: cardName(start, run.table.missions[missionIndex!].mission!.id) } : {}),
      };
      continue;
    }
    if (step.kind === 'combat') {
      // The verb begin combat (#2649, `game/combat.ts`): each of its stages leads its own, and reads the begin from the
      // effect's records so far.
      // An engagement's change for the engagement only (#2650) is the order's, by its card.
      if (!lead) return null;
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
      const ran = runCombat(run.table, step, input, recordsSoFar(start, subject), by, costShip, source);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'join') {
      // The verb join (#2726, `game/combat.ts`): a ship of the player's joins the engagement in progress of another
      // effect, the trigger's own card being the one aboard for `aboard`.
      if (!lead || subject.kind !== 'trigger') return null;
      const ran = runJoin(
        run.table,
        step,
        { ...(typeof input.shipId === 'string' ? { shipId: input.shipId } : {}) },
        subject.pending.target.source,
      );
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'preventEngagement') {
      // Malcolm Reed, Rachel Garrett (#3069): the engagement in progress of another effect ends with no result.
      if (!lead || subject.kind !== 'trigger') return null;
      const ran = runPreventEngagement(run.table, subject.pending.name);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'beginSegment') {
      // Quick Trip (#2640): the turn moves to the segment, as the next-segment button moves it, and "(you may keep any
      // number of cards in hand)" lifts the hand limit until the end of the turn, so the segment asks for no discard.
      run.table = { ...run.table, segment: step.segment, ...(step.handLimit ? { handLimit: step.handLimit } : {}) };
      if (lead) run.record = { step: 'beginSegment', segment: step.segment, ...(step.handLimit ? { handLimit: step.handLimit } : {}) };
      continue;
    }
    if (step.kind === 'playAsIfInHand') {
      // Kortar Slayer of Gods, Benjamin Sisko Master Chef (#2912): no card moves. The record names the cards of the
      // discard pile that pass the test, and opens up to `upTo` plays of them as if from the hand (`pendingDiscountsOf`),
      // which the player makes with the table's own play. With none there the instruction has no effect.
      const cards = playAsIfInHandCandidates(run.table, step);
      if (lead)
        run.record = {
          step: 'playAsIfInHand',
          cards: cards.map((c) => cardName(run.table, c.id)),
          ids: cards.map((c) => c.id),
          upTo: step.upTo,
          testText: step.testText,
        };
      continue;
    }
    if (step.kind === 'flipPile') {
      // Quick Trip (#2640): the dilemma pile turned over, the bottom card on top, face down as the zone keeps it (the
      // table's shuffle in the reversed order). The bot draws from the top of the table's pile, so in a bot game its
      // next dilemma is the one that was on the bottom.
      const order = [...run.table.dilemmaPile].reverse().map((c) => c.id);
      run.table = tableReducer(run.table, { type: 'shuffle', location: step.pile, order });
      if (lead) run.record = { step: 'flipPile', count: order.length };
      continue;
    }
    if (step.kind === 'endAttempt') {
      // Kes Getting Back (#2982): the faced dilemma and the rest of the stack, in stack order, to the bottom of the
      // dilemma pile, then the attempt's end as Attempt done makes it, not failed. Its end clears the reveal snapshot
      // and `Attempt.timed` with the attempt.
      const attempt = run.table.attempt;
      if (!attempt) {
        if (lead) run.record = { step: 'endAttempt', returned: [] };
        continue;
      }
      const ids = run.table.dilemmaStack.map((c) => c.id);
      const returned = ids.map((id) => cardName(run.table, id));
      const mission = missionName(run.table, attempt.missionIndex);
      const moved = ids.length ? moveCards(run.table, ids, { to: 'dilemmaPile', position: 'bottom' }) : run.table;
      if (!moved) return null;
      run.table = tableReducer(moved, { type: 'endAttempt', notFailed: true });
      if (lead) run.record = { step: 'endAttempt', mission, returned };
      continue;
    }
    if (step.kind === 'stop') {
      // The verb stop (#2315, `game/stop.ts`): Hostile Takeover's users of the cover (#2263), Larson's own card (#2784).
      const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
      // Tolian Soran (#2960): one personnel present at random, on the roll the take carried.
      const ran = runStop(run.table, triggerEntry, step, source, input.roll);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'lose' && step.of === 'requirementSkill') {
      // The verb lose on the attempted mission's requirements (#2672, `game/stop.ts`): Outlining the Stakes's pick.
      if (subject.kind !== 'trigger' && subject.kind !== 'resolving') return null;
      const id = subject.kind === 'trigger' ? subject.pending.target.source : subject.event.id;
      const ran = runSubtractRequirement(run.table, { id, title: cardName(run.table, id) }, input.skill);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'lose') {
      // The verb lose for a time (#2483, `game/stop.ts`): Deal With the Count Man's named personnel, from its source.
      if (subject.kind !== 'trigger') return null;
      const id = subject.pending.target.source;
      const ran = runLose(run.table, triggerEntry, step, { id, title: cardName(run.table, id) });
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'forbid') {
      // The verb stop, forbidden for a time (#2685, `game/stop.ts`): Leap of Faith's personnel the use named.
      // Janice Rand Captain's Yeoman, Jeffrey Pierce On The Edge (#3090): a play's, of the personnel the player picks.
      if (subject.kind !== 'trigger' && subject.kind !== 'play') return null;
      const id = subject.kind === 'play' ? subject.pending.id : subject.pending.target.source;
      const ran = runForbid(run.table, triggerEntry, step, { id, title: cardName(run.table, id) }, input.ids);
      if (!ran) return null;
      run.table = ran.table;
      run.record = ran.record;
      continue;
    }
    if (step.kind === 'score') {
      // Risa Shore Leave (#2262): the points for each different species of the selector's cards, the users of the cover.
      const users = step.perSpeciesOf ? selectedCardsOf(step.perSpeciesOf, triggerEntry, start) : [];
      const species = new Set(
        users
          .map((id) =>
            String(findInstanceAnywhere(start, id)?.instance.card?.species ?? '')
              .trim()
              .toLowerCase(),
          )
          .filter(Boolean),
      );
      // Homeward Bound (#2402): none without a mission of `ifCommandsMission`; One With the Borg (#2461): per personnel.
      // Cardassian Outskirts (#2822): for each card the stage's lead placed, so the lead's record keeps the points.
      const delta = step.perPick
        ? step.points * run.removedCount
        : step.perSpeciesOf
          ? step.points * species.size
          : scoreStepPoints(start, step, triggerEntry);
      const next = tableReducer(run.table, { type: 'adjustScore', delta });
      if (step.perPick && !lead) run.tail.scored = next.score - run.table.score;
      else run.record = { step: 'score', points: next.score - run.table.score };
      run.table = next;
      continue;
    }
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
