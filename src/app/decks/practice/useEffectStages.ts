import { SKILLS } from '../../../lib/missionRequirements';
import { shownCardsOf } from './game/show';
import { searchDilemmaCandidates } from './game/searchDilemmaPile';
import { affiliationsCounted, perUserCount } from './game/draw';
import { tableViewOf } from './tableView';
import { coreEventsOf, examinedCardsOf, revealedThisWayOf, withExamineCount } from './game/examine';
import { costDiscardedIdsOf, discardedCountOf, downloadedCostOf } from './game/record/entries';
import {
  coreExchangeCandidatesOf,
  discardExchangeCandidatesOf,
  discardExchangeTakes,
  handDiscardExchangeCandidatesOf,
  thisDiscardExchangeCandidatesOf,
  topBeneathExchangeCandidatesOf,
} from './game/exchange';
import {
  atOneMissionCandidates,
  atOneMissionShips,
  downloadHeadquartersTakes,
  headquartersDestinationsOf,
  handPlaceCandidates,
  pickedFromSourceCandidates,
  placedShipCrewCandidates,
  placedShipIdOf,
  withDrawnCount,
  revealedBeneathCandidates,
  shipsThereFor,
} from './game/place';
import { gainsSkillsCandidates, modifyPickCandidates, playAsIfInHandCandidates, selectedCardsOf, sourceCardsOf } from './game/select';
import { takeCandidates } from './game/take';
import { downloadedShipOf } from './game/download';
import { cardName } from './game/record/entryFor';
import { returnPersonnelCandidates } from './game/returnToHand';
import { killPickCount, orderKillCandidatesOf } from './game/toDiscardPile';
import {
  pendingPlayEffectOf,
  pendingOrderOf,
  pendingTriggerOf,
  type PendingPlayEffect,
  type PendingTrigger,
  downloadPlaceShipsOf,
  unchosenCandidatesOf,
  faceExchangeCandidatesOf,
  effectSubjectOf,
  triggerUnstopCandidatesOf,
  costRecordBound,
  orderLeftPresent,
  costRecordDiscardedCost,
  eventDownloadOf,
} from './game/pending';
import { useState } from 'react';
import {
  type RevealedThisWayOf,
  EffectStage,
  drawWanted,
  instructionOf,
  discardableFromHand,
  handCount,
  fromHandWithCount,
  missionsCounted,
  examinesDrawDeck,
  eventsCostBoundOf,
  eventsInPlayTest,
  examineTakeMax,
  examineTakeMin,
  examineTakes,
  downloadMayTakeNone,
  downloadMost,
  downloadNoneText,
  downloadTakesCount,
  downloadPickAllows,
  downloadPlaceText,
  downloadTakes,
  exchangeAffiliationOf,
  unstopPickFits,
  cardSourceText,
  beneathPickedMission,
  isAutomaticInstruction,
  type NameCardOf,
  type PlaceInstruction,
  equallySplit,
} from '../../../lib/effectSteps';
import { costPickCount, costStepWords, stepNeedsPick } from '../../../lib/costSteps';
import { ResolveStep } from './ResolvingPanel';
import { skillsNowOf, skillsOfItsMissionOf } from './attemptAbilities';
import { type EffectStepInput, GameAction } from './game/state';
import { personnelCandidateGroups, presentPersonnelGroups, downloadCopyOf, exchangeCandidatesOf, exchangeMatches } from './personnelChoice';
import { costFactsOf } from './costFacts';
import { CardInstance, findInstanceAnywhere, handLimitOf, resolvingTop } from './tableReducer';
import { resolvingTopRecord } from './game/effectInProgress';
import { pickedPersonnelCandidates } from './game/stop';
import {
  beginGroupsOf,
  beginTotalOf,
  combatGroupText,
  combatInProgressOf,
  engagementShipText,
  joinableEngagementOf,
  joinCandidatesOf,
} from './game/combat';
import {
  chooseSkillCardOf,
  chooseSkillOptions,
  chooseAffiliationOptions,
  removeDamageShipsOf,
  removeDamageCandidates,
  completedMissionSlots,
  namedDilemmaCopies,
  discardPileCards,
  destroyEventCandidates,
  removableDilemmasOf,
  inPlayPlaceOf,
  placeBeneathMissionsOf,
  placeShipMissionsOf,
  yourShipCandidates,
  scoreStepPoints,
  unstopCandidates,
  chooseOnePayable,
  costCandidates,
} from './orders';
import { nameableDilemmaTitles } from './dilemmaTitles';
import { commandsPersonnel } from './game/runStage';
import { resolveModelOn, type ResolveModel } from '../../../lib/resolveModels';
import { cardDisplayName } from '../../../lib/cardCount';
import { requirementSubtractOptionsOf } from './attempt';
import { presentationOf, type HandPromptStep, type PromptStep } from './ResolvePrompt';
import type { Dispatch, SetStateAction } from 'react';
import type { TableState } from './tableReducer';
import type { GameState } from './game/state';
import { unhandledKind } from '../../../lib/unhandledKind';

// The stages of the effect in progress (#2226): the resolving event's, the pending "when you play" effect's, the
// order's and the trigger's, each read through the readers of the game model, and the panel or prompt of each
// stage (`stageView`). It holds page state only: the picks the player toggled and not yet sent (the bottom step of a
// prompt, the discard of the hand limit) and whether the resolving panel is collapsed. It holds no game rule.
export interface EffectStagesArgs {
  table: TableState;
  game: GameState;
  data: any[];
  dispatch: (action: GameAction) => void;
  nameCardOptionsOf: (of: NameCardOf, sourceId?: string) => { what: string; titles: string[] };
  setOpenHand: Dispatch<SetStateAction<'hand' | 'dilemmaHand' | null>>;
  // "Choose cards in a carousel" (#2380): the draw instruction of an in-place resolution chooses in the carousel.
  pileCarouselOn?: boolean;
}

export function useEffectStages({ table, game, data, dispatch, nameCardOptionsOf, setOpenHand, pileCarouselOn = false }: EffectStagesArgs) {
  // Issue #1728: the resolving event shows in the modal panel, or after the eye button or Escape as a small
  // card. Page state, not part of the save: an event that starts resolving, a restore, a reload and an
  // undo that brings the event back all open the panel. Adjusted during render on the change of the id.
  // The subject is the card whose play text is resolving: the event, or else the personnel or ship whose
  // "when you play" effect is pending (#1800), derived from the log.
  const pendingPlay = table.resolving.length ? null : pendingPlayEffectOf(game);
  // While a card resolves, the panel shows the effect subject (#2595, #2596): the order or trigger that drives an
  // interrupt, or a response to the card's play, in progress; none while the offers of its play stand.
  const subject = table.resolving.length ? effectSubjectOf(game) : null;
  // The order in progress (#1866), the panel's third subject, derived from the log.
  const pendingOrder = table.resolving.length ? (subject?.kind === 'order' ? subject.pending : null) : pendingOrderOf(game);
  // A trigger taken whose stages need input (#1904), the panel's fourth subject, derived from the log; and the
  // offers of the last action, which wait while any subject is in progress.
  const pendingTrigger = table.resolving.length ? (subject?.kind === 'trigger' ? subject.pending : null) : pendingTriggerOf(game);
  const resolvingId =
    resolvingTop(table)?.id ??
    (pendingPlay
      ? `played-${pendingPlay.target.entry}-${pendingPlay.target.move}-${pendingPlay.target.card}`
      : pendingOrder
        ? `order-${pendingOrder.entry}`
        : pendingTrigger
          ? `trigger-${pendingTrigger.entry}`
          : null);
  const [resolvingCollapsed, setResolvingCollapsed] = useState(false);
  // The option a `chooseOne` with costs has chosen and not yet paid (#2567). Page state, cleared with the payment.
  const [optionPick, setOptionPick] = useState<number | undefined>(undefined);
  const [prevResolvingId, setPrevResolvingId] = useState(resolvingId);
  if (resolvingId !== prevResolvingId) {
    setPrevResolvingId(resolvingId);
    setResolvingCollapsed(false);
  }
  // The panel of a stage of an effect (#1863), the resolving event's or the pending "when you play" effect's: one
  // builder for both, by the kind of the stage's first instruction, each dispatching the one `effectStep` action.
  const anyMissionCompleted = table.missions.some((s) => s.completed === true);
  // `sourceId` is the card whose ability the stage is, for an instruction that reads it (#1837, an order's choice).
  const stageView = (stage: EffectStage, played: PendingPlayEffect | null, sourceId?: string): ResolveStep | undefined => {
    const step = stage.lead;
    const send = (input: EffectStepInput) => dispatch({ type: 'effectStep', ...input });
    switch (step.kind) {
      case 'draw':
        // Quantum Incursions (#2569): any number of cards of the hand, in the order they go on top of the deck.
        if (step.count.kind === 'setAsideFromHand')
          return {
            step: 'orderCost',
            task: 'Set aside any number of cards from your hand, draw as many, then put them on top of your deck: the first you choose goes on top',
            action: 'Set aside',
            count: table.hand.length,
            upTo: true,
            cards: table.hand,
            onPay: (ids) => send({ ids }),
          };
        if (step.count.kind === 'upTo')
          return { step: 'drawUpTo', max: step.count.count, deck: table.drawDeck.length, onDraw: (count) => send({ count }) };
        if (step.count.kind === 'personnelCost')
          return {
            step: 'draw',
            // Jadzia Dax (#2916): a personnel present with the trigger's source, and up to its cost.
            groups: step.count.present ? presentPersonnelGroups(table, pendingTrigger?.target.source) : personnelCandidateGroups(table),
            ...(step.may ? { may: true as const } : {}),
            ...(step.count.upTo ? { upTo: true as const, deck: table.drawDeck.length } : {}),
            onDraw: (personnelId, count) => send({ ...(personnelId ? { personnelId } : {}), ...(count !== undefined ? { count } : {}) }),
          };
        return {
          step: 'draw',
          groups: [],
          fixed:
            step.count.kind === 'recordedCost'
              ? // Seven of Nine Part of the Greater Whole (#3052): the printed cost of the Drone the order's cost placed.
                (() => {
                  const used = pendingOrder ? game.log[pendingOrder.entry] : undefined;
                  return used?.kind === 'orderUsed' ? costRecordBound(used.cost, step.count.of) : 0;
                })()
              : step.count.kind === 'perAffiliation'
                ? affiliationsCounted(step.count.of, pendingTrigger ? game.log[pendingTrigger.entry] : undefined, table)
                : step.count.kind === 'perUser'
                  ? // Historical Monitor (#2697): the different Temporal events the player commands, at most four.
                    perUserCount(
                      step.count,
                      table,
                      table,
                      selectedCardsOf(step.count.of, pendingTrigger ? game.log[pendingTrigger.entry] : undefined, table),
                    )
                  : (drawWanted(step.count, {
                      anyCompleted: anyMissionCompleted,
                      // One for each mission (#2875): the count the draw itself reads.
                      ...(step.count.kind === 'perMission' ? { reader: tableViewOf(table) } : {}),
                    }) ?? 0),
          onDraw: () => send({}),
        };
      case 'discard': {
        // The verb discard (#2353): the hand's pick has a panel, the top of the draw deck none; where the top leads its
        // stage (#2554, Vendetta's option "place it in your discard pile"), a confirm.
        // Kira Nerys Rescuer (#2911): the bottom of the draw deck, a confirm too.
        if (step.of.kind === 'drawDeckBottom')
          return {
            step: 'orderCost',
            task: step.of.count === 1 ? 'Discard the bottom card of your deck' : `Discard the bottom ${step.of.count} cards of your deck`,
            action: 'Discard',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        if (step.of.kind === 'drawDeckTop')
          return {
            step: 'orderCost',
            task: step.of.count === 1 ? 'Discard the top card of your deck' : `Discard the top ${step.of.count} cards of your deck`,
            action: 'Discard',
            count: 0,
            noPick: true,
            cards: [],
            // A cost is paid in full or not at all (#2872, Broca "Leader" of the Cardassian Union).
            ...(step.of.cost && typeof step.of.count === 'number' && table.drawDeck.length < step.of.count ? { accepts: () => false } : {}),
            onPay: () => send({}),
          };
        // First Unstable (#2849): a random discard that leads its stage, a "may" cost, is a confirm; the page rolls it.
        if (step.of.kind === 'randomFromHand')
          return {
            step: 'orderCost',
            task: 'Discard a random card from hand',
            action: 'Discard',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        if (step.of.kind !== 'fromHand') return undefined;
        // Amaros Freedom Fighter (#2877): any number of the cards of the hand that pass the test.
        if (step.of.anyNumber) {
          const cards = discardableFromHand(step.of, table.hand);
          return {
            step: 'orderCost',
            task: 'Discard any number of cards from hand',
            action: 'Discard',
            count: cards.length,
            upTo: true,
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        // Rescue Captives (#2548): any number of cards, up to as many as the opponent's brig holds of the player's.
        if (step.of.upToSource) {
          const most = Math.min(sourceCardsOf(table, step.of.upToSource).length, discardableFromHand(step.of, table.hand).length);
          return {
            step: 'orderCost',
            task: `Discard up to ${most} card${most === 1 ? '' : 's'} from hand to take as many of your personnel from ${cardSourceText(step.of.upToSource)}`,
            action: 'Discard',
            count: most,
            upTo: true,
            cards: discardableFromHand(step.of, table.hand),
            onPay: (ids) => send({ ids }),
          };
        }
        // A discard of one card to draw (#1745): Downfallen Civilization draws 3 while no mission slot is completed.
        const drawAfter = instructionOf(stage.steps.slice(1), 'draw');
        if (drawAfter && step.of.count === 1)
          return {
            step: 'discardDraw',
            draw: drawWanted(drawAfter.count, { anyCompleted: anyMissionCompleted }) ?? 0,
            // A discard with a test (#2872, Trellium-D's "non-personnel card") lists only the cards that pass it.
            hand: discardableFromHand(step.of, table.hand),
            ...(table.hand.length ? { handHeld: true as const } : {}),
            onDiscardDraw: (id) => send({ ids: [id] }),
          };
        // A discard with a test (#1904, Six of Ten) lists only the cards of the hand that pass it.
        const hand = discardableFromHand(step.of, table.hand);
        // Allies on the Inside (#2603): as many as the printed cost of the card the order's download took; Drapanas
        // Outbreak Historian (#2875): two for each completed mission.
        const of = fromHandWithCount(step.of, {
          downloadedCost: pendingOrder ? downloadedCostOf(pendingOrder.steps) : 0,
          completedMissions: table.missions.filter((s) => s.completed === true).length,
          // Rhomboid Dronegar Sector (#2863): one for each headquarters mission.
          missionsCounted: (test) => missionsCounted(tableViewOf(table), test),
        });
        return { step: 'discardFromHand', count: handCount(of, hand.length), hand, onDiscard: (ids) => send({ ids }) };
      }
      case 'examine': {
        // The verb examine on a dilemma selector (#2307): the cards shown and left where they are. Math is Just Another
        // Language's dilemma stack (#2187), Cold Calculations' unchosen dilemmas (#2177).
        if (!examinesDrawDeck(step)) {
          if (step.of.kind === 'dilemmaStack')
            return { step: 'examineDilemmas', cards: shownCardsOf(table, step.of), stack: true, onContinue: () => send({}) };
          // Improved Scenery (#2604): the top of the bot's dilemma pile, as many as the cost of the card its cost discarded.
          if (step.of.kind === 'dilemmaPileTop') {
            const used = pendingOrder ? game.log[pendingOrder.entry] : undefined;
            const discardedCost = used?.kind === 'orderUsed' ? costRecordDiscardedCost(used.cost) : 0;
            return {
              step: 'examineDilemmas',
              cards: shownCardsOf(table, step.of, { discardedCost }),
              pileTop: true,
              onContinue: () => send({}),
            };
          }
          if (step.of.kind !== 'unchosenDilemmas' || !pendingTrigger) return undefined;
          return { step: 'examineDilemmas', cards: unchosenCandidatesOf(game, pendingTrigger), onContinue: () => send({}) };
        }
        // The examine of #1809: the top of the draw deck, which stays there until the button. A count read now (#3051)
        // reads the order's or the trigger's card.
        const examined = examinedCardsOf(
          table,
          withExamineCount(table, step, pendingOrder ? pendingOrder.id : pendingTrigger?.target.source),
        );
        const max = examineTakeMax(step, costFactsOf(table, []), examined.length);
        // An examine that puts the cards back (#2017) has a panel of its own. One that takes and puts the rest on top
        // (#2439, Cardassian Protectorate) shares the take's panel, the rest ordered for the top.
        if (step.rest === 'topOrBottom' || (step.rest === 'topOrdered' && max === 0))
          return {
            step: 'examineReplace',
            examined,
            rest: step.rest,
            ...(step.andBottom ? { andBottom: true as const } : {}),
            ...(step.dilemmaPile ? { dilemmaPile: step.dilemmaPile } : {}),
            onApply: (top: string[], bottom: string[]) => send({ take: [], top, bottom }),
          };
        return {
          step: 'examineTake',
          examined,
          min: examineTakeMin(
            step,
            examined.map((c) => c.card),
            max,
          ),
          max,
          takes: (c: CardInstance) => examineTakes(step, c.card),
          ...(step.testText ? { testText: step.testText } : {}),
          ...(step.rest === 'topOrdered' ? { toTop: true as const } : {}),
          ...(step.rest === 'shuffled' ? { shuffled: true as const } : {}),
          ...(step.reveal ? { reveal: true as const } : {}),
          ...(step.restEach ? { restEach: step.restEach } : {}),
          onApply: (take: string[], rest: string[]) => {
            // Cryptic Revelation (#2619): the rest in the panel's order fill the places of `restEach`, one each.
            const each = step.restEach;
            if (each)
              return send({
                take,
                bottom: rest.filter((_, i) => each[i] === 'bottom'),
                removed: rest.filter((_, i) => each[i] === 'removed'),
              });
            send(step.rest === 'topOrdered' || step.rest === 'shuffled' ? { take, top: rest } : { take, bottom: rest });
          },
        };
      }
      case 'download': {
        if (step.of.kind === 'copyOfCommanded')
          return {
            step: 'download',
            groups: personnelCandidateGroups(table),
            // Second Edition (#1746): the personnel with a copy in the draw deck.
            available: (id) => downloadCopyOf(table, id) !== null,
            onDownload: (personnelId) => send({ personnelId }),
          };
        // The download of #1810: the cards of the draw deck that pass the instruction's test, in deck order. A download to
        // a place (#1811) takes one card, and the ship it goes aboard, the played card's mission first.
        // A download "with that skill" (#2284) reads the skills the trigger's use recorded, one "of a different species"
        // (#2512) the played card.
        const of = eventDownloadOf({ log: game.log, table }, pendingTrigger ?? pendingOrder, step.of);
        const to = step.to;
        const max = downloadTakesCount(to)
          ? downloadMost(step.upTo, {
              // Regency 1 Alliance Flagship, Amaros Freedom Fighter (#2877): the missions of a test, the discard's cards.
              ...(typeof step.upTo === 'object' && step.upTo.kind === 'perMission' ? { reader: tableViewOf(table) } : {}),
              discarded: discardedCountOf(pendingOrder?.steps ?? pendingTrigger?.steps ?? played?.steps ?? []),
            })
          : 1;
        return {
          step: 'downloadCards',
          cards: table.drawDeck.filter((c) => downloadTakes(of, c.card) && downloadHeadquartersTakes(table, to, c)),
          max,
          testText: of.testText,
          // A counted download with nothing to count (#2022): no card may be taken, and the player ends the stage.
          ...(max === 0 ? { noneText: downloadNoneText(step.upTo) } : {}),
          ...(to.kind === 'hand' ? {} : { placeText: downloadPlaceText(step) }),
          ...((to.kind === 'aboardShip' || to.kind === 'aboardThis') && played ? { ships: downloadPlaceShipsOf(table, played, to) } : {}),
          onDownload: (ids: string[], shipId?: string) => send({ ids, ...(shipId ? { shipId } : {}) }),
          ...(downloadMayTakeNone(stage) ? { onNone: () => send({ ids: [] }) } : {}),
          // A rule of the cards picked together (#2876): the panel refuses a pick that breaks it.
          ...(step.pick
            ? {
                allows: (cards: CardInstance[]) =>
                  downloadPickAllows(
                    step.pick,
                    cards.map((c) => c.card),
                    table.hand.length,
                  ),
              }
            : {}),
        };
      }
      case 'score':
        return { step: 'score', points: scoreStepPoints(table, step), onScore: () => send({}) };
      case 'playAsIfInHand': {
        // Kortar Slayer of Gods, Benjamin Sisko Master Chef (#2912): a confirm that opens the plays; the player then drags
        // each card out of the discard pile to where it is played, and the table charges it as a play from the hand.
        const n = playAsIfInHandCandidates(table, step).length;
        return {
          step: 'orderCost',
          task: n
            ? `Play ${step.upTo > 1 ? 'up to ' : ''}${step.upTo} ${step.testText} from your discard pile as if in hand: after this, drag ${step.upTo > 1 ? 'each' : 'it'} from the discard pile to where you play it`
            : `Your discard pile has no ${step.testText} to play`,
          action: n ? 'Play' : 'Done',
          count: 0,
          noPick: true,
          cards: [],
          onPay: () => send({}),
        };
      }
      case 'chooseValue': {
        // Sector 21396 Commandeer Prototype (#2823): any affiliation, for the ship the download before it placed. A trigger's
        // stage has no `sourceId`.
        if (step.of.kind === 'affiliation' && step.of.anyOn) {
          const ship = downloadedShipOf(table, pendingOrder?.steps ?? pendingTrigger?.steps ?? played?.steps ?? []);
          if (!ship) return undefined;
          return {
            step: 'chooseAffiliation',
            affiliations: chooseAffiliationOptions(table, step.of),
            prompt: `Name an affiliation: ${cardName(table, ship.id)} becomes that affiliation`,
            ...(ship.keptAffiliation ? { current: ship.keptAffiliation } : {}),
            onChoose: (affiliation) => send(affiliation ? { affiliation } : {}),
          };
        }
        if (step.of.kind === 'skill') {
          // Benjamin Finney Bitter Records Officer (#3090): a play's, kept on the played card.
          const holder = sourceId ?? played?.id;
          if (!holder) return undefined;
          // Renewal Scroll (#1837): a skill of the card the order placed on its card.
          // Benjamin Sisko Outlaw (#3054): the card's own choice, each chip in its words; no placed card.
          if (step.of.among)
            return {
              step: 'chooseSkill',
              prompt: 'Choose one for this personnel to gain',
              skills: chooseSkillOptions(table, holder, step.of),
              labels: step.of.among.map((o) => o.text),
              onChoose: (skill) => send({ skill }),
            };
          const card = chooseSkillCardOf(table, holder);
          return {
            step: 'chooseSkill',
            ...(card ? { card } : {}),
            // A Royal Welcome (#2698): any skill, named for the opponent.
            ...(step.of.anySkill ? { prompt: step.of.forOpponent ? 'Name a skill for your opponent' : 'Name a skill' } : {}),
            skills: chooseSkillOptions(table, holder, step.of),
            onChoose: (skill) => send({ skill }),
          };
        }
        if (!sourceId) return undefined;
        // A skill the target has (#2331), or another personnel's (#2401), or a species it becomes (#2945), is the value of
        // an attempt ability's gain: an effect has no target.
        if (step.of.kind === 'skillItHas' || step.of.kind === 'skillOfPersonnel' || step.of.kind === 'species') return undefined;
        // Mitena Haro Planted Observer (#2025): the affiliations of which the player commands three personnel.
        const current = findInstanceAnywhere(table, sourceId)?.instance.keptAffiliation;
        return {
          step: 'chooseAffiliation',
          affiliations: chooseAffiliationOptions(table, step.of),
          ...(current ? { current } : {}),
          onChoose: (affiliation) => send(affiliation ? { affiliation } : {}),
        };
      }
      case 'chooseOne': {
        // An option with a cost (#2567): the options the player can pay as chips, the first chosen at first, and the
        // pick of the chosen one's stop, or (#2865) of its reveal; the button pays it and chooses the option. A cost with
        // no pick, Alice 471's kill of herself, is a confirm.
        const costSource = sourceId ?? pendingTrigger?.target.source ?? '';
        const costStep = (i: number | undefined) => (i === undefined ? undefined : step.options[i]?.cost?.[0]);
        if (step.options.some((o) => o.cost?.length)) {
          const payable = step.options.flatMap((o, i) => (chooseOnePayable(table, o, costSource) ? [i] : []));
          const chosen = optionPick !== undefined && payable.includes(optionPick) ? optionPick : payable[0];
          const cost = costStep(chosen);
          const pick = cost && stepNeedsPick(cost) ? cost : undefined;
          const words = pick ? costStepWords(pick) : undefined;
          return {
            step: 'orderCost',
            task: words ? `Choose one, and ${words.task.charAt(0).toLowerCase()}${words.task.slice(1)}` : 'Choose one',
            action: words ? words.action : 'Choose',
            count: pick ? costPickCount(pick) : 0,
            cards: pick ? costCandidates(table, pick, costSource) : [],
            ...(pick ? {} : { noPick: true as const }),
            options: payable.map((i) => ({ text: step.options[i].text, chosen: i === chosen, onChoose: () => setOptionPick(i) })),
            onPay: (ids) => {
              if (chosen === undefined) return;
              setOptionPick(undefined);
              send({ option: chosen, ...(pick ? { ids } : {}) });
            },
          };
        }
        // Two of Nine Transtator Drone (#2018): the options as buttons; the pick opens the option's first stage. An option
        // whose combat no group may begin (#2652, All-Out War's engagement with no staffed [Kli] ship) is not offered.
        const offered = step.options.flatMap((o, i) => (chooseOnePayable(table, o, costSource) ? [i] : []));
        return {
          step: 'chooseOne',
          options: offered.map((i) => step.options[i].text),
          onChoose: (option) => send({ option: offered[option] }),
        };
      }
      case 'combat': {
        // The verb begin combat (#2649, `game/combat.ts`): the records of the effect so far hold its begin. An engagement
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
      case 'join': {
        // The verb join (#2726, `game/combat.ts`): the ships that may join as chips, the first chosen at first, with the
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
      case 'removeDamage': {
        // B'Elanna Torres Straightforward Engineer (#2019): a Damage card on the ship the order's card is aboard. A
        // trigger's (#2188): on the ship of the removal of damage at a headquarters, or on a ship at its mission. A play's
        // (#2849): the played card.
        const holder = sourceId ?? played?.id ?? pendingTrigger?.target.source;
        if (!holder) return undefined;
        return {
          step: 'removeDamage',
          ships: removeDamageShipsOf(table, holder, step),
          ...(step.ship ? { shipText: step.ship.text } : {}),
          cards: removeDamageCandidates(table, holder, step),
          placeOf: (id) => inPlayPlaceOf(table, id),
          onRemove: (ids) => send({ ids }),
        };
      }
      case 'nameCard':
        // Data From the City of Rateg, Roger Korby (#2024): a dilemma title, or a personnel the player commands; the
        // play of an event on a mission card (#1789): a dilemma or an event.
        return {
          step: 'nameCard',
          ...nameCardOptionsOf(step.of, sourceId ?? pendingTrigger?.target.source),
          onName: (name) => send({ name }),
        };
      case 'takeNamedDilemmas':
        // Krim Thoughtful Tactician (#2026): a dilemma of the bot's, and the completed mission its copies go beneath; with
        // `removeOne` (#2513), no mission: the first copy is removed from the game.
        // `removeChosen` (#2620): no mission; once named, the count of the copies revealed and the choice of the removal.
        return {
          step: 'takeDilemmas',
          titles: nameableDilemmaTitles(table, data),
          ...(step.removeOne ? { removeOne: true as const } : {}),
          ...(step.removeChosen
            ? {
                removeChosen: {
                  losePoints: step.removeChosen.losePoints,
                  canLosePoints: table.score > 0,
                  copiesOf: (name: string) => namedDilemmaCopies(table, name).length,
                  onRemove: (name: string, remove: 'none' | 'one' | 'each') => send({ name, remove }),
                },
              }
            : {}),
          missions:
            step.removeOne || step.removeChosen
              ? []
              : completedMissionSlots(table).map((index) => ({ index, mission: table.missions[index].mission! })),
          onTake: (name, missionIndex) => send({ name, ...(missionIndex === undefined ? {} : { missionIndex }) }),
        };
      case 'place': {
        const to = step.to;
        if (step.of.kind === 'atOneMission') {
          // Invasive Transporters, Dimensional Shifting (#2623): a ship and its mission as chips, then any number of the
          // cards there; with no such ship, a confirm that places none.
          // Robin Lefler Mission Specialist (#3056): a beam (`orDown`) at the order's mission, aboard a ship or down to the
          // mission, a chip for each.
          const of = step.of;
          const beam = to.kind === 'aboardShipThere' && !!to.orDown;
          const ships = atOneMissionShips(table, of, to, pendingOrder?.id);
          const chosen = optionPick !== undefined && ships[optionPick] ? optionPick : 0;
          const at = ships[chosen];
          const missionText = (p: (typeof ships)[number]) => cardDisplayName(table.missions[p.missionIndex].mission!.card!);
          const shipText = (p: (typeof ships)[number]) =>
            p.ship ? `${cardDisplayName(p.ship.card!)} at ${missionText(p)}` : `down to ${missionText(p)}`;
          if (!at)
            return {
              step: 'orderCost',
              task: beam
                ? `Beam ${of.text}: none is there to beam`
                : `Place ${of.text} at a mission aboard a ship there: no ship of yours has one at its mission`,
              action: beam ? 'Beam none' : 'Place none',
              count: 0,
              noPick: true,
              cards: [],
              onPay: () => send({ ids: [] }),
            };
          const cards = atOneMissionCandidates(table, of, at.missionIndex, at.ship?.id);
          return {
            step: 'orderCost',
            task: beam
              ? `Beam any number of ${of.text} ${at.ship ? `aboard ${shipText(at)}` : shipText(at)}`
              : `Place any number of ${of.text} aboard ${shipText(at)}`,
            action: beam ? 'Beam' : 'Place',
            count: cards.length,
            upTo: true,
            cards,
            ...(ships.length > 1
              ? { options: ships.map((p, i) => ({ text: shipText(p), chosen: i === chosen, onChoose: () => setOptionPick(i) })) }
              : {}),
            onPay: (ids) => {
              setOptionPick(undefined);
              send({ ids, missionIndex: at.missionIndex, ...(at.ship ? { shipId: at.ship.id } : {}) });
            },
          };
        }
        if (step.of.kind === 'selected' && to.kind === 'aboardShipThere') {
          // Emergency Transport Unit (#2881): the ship of the player's at the mission, a chip for each of several.
          const [id] = selectedCardsOf(step.of.of, pendingTrigger ? game.log[pendingTrigger.entry] : undefined, table);
          const ships = shipsThereFor(table, id);
          const chosen = optionPick !== undefined && ships[optionPick] ? optionPick : 0;
          // The ship he or she is aboard now is a choice too, told from another copy of it.
          const shipText = (p: (typeof ships)[number]) =>
            `${cardDisplayName(p.ship.card!)}${p.ship.crew?.some((c) => c.id === id) ? ' (aboard now)' : ''}`;
          return {
            step: 'orderCost',
            task: `Place ${step.of.text ?? 'that personnel'} aboard ${ships[chosen] ? shipText(ships[chosen]) : 'a ship of yours at this mission'}`,
            action: 'Place',
            count: 0,
            noPick: true,
            cards: [],
            ...(ships.length > 1
              ? { options: ships.map((p, i) => ({ text: shipText(p), chosen: i === chosen, onChoose: () => setOptionPick(i) })) }
              : {}),
            onPay: () => {
              setOptionPick(undefined);
              send(ships[chosen] ? { shipId: ships[chosen].ship.id } : {});
            },
          };
        }
        if (to.kind === 'shipRow' && step.of.kind === 'yourShip') {
          // Exceed Engine Output (#2559): the player picks one of their ships with an Engineer aboard, then the mission.
          const ships = yourShipCandidates(table, step.of);
          const missionsOf = (shipId: string) =>
            placeShipMissionsOf(table, to, shipId).map((index) => ({ index, mission: table.missions[index].mission! }));
          return {
            step: 'placeShip',
            ...(ships.length === 1 ? { ship: ships[0] } : {}),
            ships,
            shipText: step.of.text,
            missionsOf,
            atText: to.atText,
            missions: ships.length === 1 ? missionsOf(ships[0].id) : [],
            onPlace: (missionIndex, shipId) =>
              send({ ...(missionIndex === undefined ? {} : { missionIndex }), ...(shipId === undefined ? {} : { shipId }) }),
          };
        }
        if (to.kind === 'shipRow' && step.of.kind !== 'pickedFromSource') {
          // Geordi La Forge Battleship Engineer (#2021, #2347): the ship his cost recorded, to a mission the player picks.
          const shipId = pendingOrder?.ship;
          const ship = shipId ? table.missions.flatMap((s) => s.ships).find((c) => c.id === shipId) : undefined;
          const missions = placeShipMissionsOf(table, to, shipId).map((index) => ({ index, mission: table.missions[index].mission! }));
          return {
            step: 'placeShip',
            ...(ship ? { ship } : {}),
            atText: to.atText,
            missions,
            onPlace: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
          };
        }
        if (beneathPickedMission(to)) {
          // Playing by the Rules (#2491): the faced dilemma, the top card of the stack, beneath a mission the player
          // picks, the attempted mission by default. Ja'chuq (#2734): the top of the dilemma pile, face down until placed.
          const pileTop = step.of.kind === 'dilemmaPileTop';
          const top = pileTop ? table.dilemmaPile[0] : table.dilemmaStack[0];
          const missions = placeBeneathMissionsOf(table, to, pendingOrder?.id ?? pendingTrigger?.target.source).map((index) => ({
            index,
            mission: table.missions[index].mission!,
          }));
          return {
            step: 'placeShip',
            ...(top ? { ship: top } : {}),
            ...(pileTop
              ? {
                  cardText:
                    step.of.kind === 'dilemmaPileTop' && step.of.count > 1
                      ? `the top ${step.of.count} cards of the bot's dilemma pile`
                      : "the top card of the bot's dilemma pile",
                }
              : {}),
            beneath: true,
            atText: to.atText,
            missions,
            // The one mission of `here` (#2841) is picked already.
            ...(to.here ? { picked: missions[0]?.index } : table.attempt ? { picked: table.attempt.missionIndex } : {}),
            onPlace: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
          };
        }
        // Historical Monitor (#2697): the interrupt the order played into the draw deck, shuffled in, a confirm. Waken Superior Sleeper
        // (#3072): a resolving event, which no order drives.
        if (step.of.kind === 'thisCard' && to.kind === 'drawDeck')
          return {
            step: 'orderCost',
            task: `Shuffle this ${resolvingTopRecord(table)?.driver ? 'interrupt' : 'event'} into your deck`,
            action: 'Shuffle into deck',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        // Genesis Planet (#2857): each card of a selector into the discard pile, and the flip that follows it, a confirm.
        if (step.of.kind === 'selected' && to.kind === 'discardPile')
          return {
            step: 'orderCost',
            task: `Place ${step.of.text ?? 'the cards'} into the discard pile${stage.steps.some((s) => s.kind === 'flipMission') ? ', then flip this mission' : ''}`,
            action: 'Place',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        // Vendetta (#2554): the top of the draw deck to its bottom, a confirm.
        if (step.of.kind === 'drawDeckTop' && to.kind === 'drawDeckBottom')
          return {
            step: 'orderCost',
            task:
              step.of.count === 1
                ? 'Place the top card of your deck on the bottom'
                : `Place the top ${step.of.count} cards of your deck on the bottom`,
            action: 'Place',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        // The cards of the hand the player picks, to the bottom of the draw deck (#2354, Miracle Working, Optimism): the
        // panel of the one-card kind `bottomFromHand` it replaced.
        if (step.of.kind === 'fromHand' && to.kind === 'drawDeckBottom') {
          const hand = handPlaceCandidates(table, step);
          // Jadzia Dax (#2916): "the same number" as the effect's draws drew.
          const of = withDrawnCount(step, () => (pendingTrigger ?? pendingOrder)?.steps ?? []).of as typeof step.of;
          return { step: 'bottom', count: handCount(of, hand.length), hand, onPlace: (ids) => send({ ids }) };
        }
        // The cards of the hand the player picks, on the ability's own card (#2516, Watch Dog's "Place an interrupt from
        // hand on this event").
        if (step.of.kind === 'fromHand' && to.kind === 'onThis') {
          const cards = handPlaceCandidates(table, step);
          return {
            step: 'orderCost',
            task: `Place ${step.of.text} from hand on this card`,
            action: 'Place',
            count: handCount(step.of, cards.length),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        // Common Ground (#2547): "you may place a [TNG] personnel from hand on a headquarters mission", or none. It goes
        // to the first headquarters that admits it (`headquartersDestinationsOf`).
        if (step.of.kind === 'fromHand' && to.kind === 'headquarters') {
          const cards = handPlaceCandidates(table, step);
          return {
            step: 'orderCost',
            task: `Place ${step.of.text} from hand on your headquarters mission`,
            action: 'Place',
            count: handCount(step.of, cards.length),
            ...(step.of.upTo || !cards.length ? { upTo: true as const } : {}),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        // Forcing Their Way (#2605): a card of the hand aboard the player's ship of a card title; with no such ship, none.
        if (step.of.kind === 'fromHand' && to.kind === 'aboardShip') {
          const cards = handPlaceCandidates(table, step);
          return {
            step: 'orderCost',
            task: `Place ${step.of.text} from hand aboard ${to.text}`,
            action: 'Place',
            count: handCount(step.of, cards.length),
            ...(step.of.upTo || !cards.length ? { upTo: true as const } : {}),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        // U.S.S. Voyager, U.S.S. Bellerophon (#2909): cards of the hand aboard the played ship. Obol (#2909): beneath the
        // player's mission of a card title; with none, no card. William Gardner (#2909): on top of the draw deck.
        if (
          step.of.kind === 'fromHand' &&
          (to.kind === 'aboardThis' || to.kind === 'drawDeckTop' || (to.kind === 'beneathMission' && 'title' in to))
        ) {
          const cards = handPlaceCandidates(table, step);
          const shuffledIn = to.kind === 'drawDeckTop' && stage.steps.some((s) => s.kind === 'shuffle' && !s.pile);
          const where =
            to.kind === 'aboardThis'
              ? 'aboard this ship'
              : to.kind === 'drawDeckTop'
                ? 'on top of your deck'
                : `beneath your ${'title' in to ? to.title : ''}`;
          return {
            step: 'orderCost',
            // Spock Flirting with Danger (#3089): the shuffle after it makes the place a shuffle into the deck.
            task: shuffledIn ? `Shuffle ${step.of.text} from hand into your deck` : `Place ${step.of.text} from hand ${where}`,
            action: shuffledIn ? 'Shuffle' : 'Place',
            count: handCount(step.of, cards.length),
            ...(step.of.upTo || !cards.length ? { upTo: true as const } : {}),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        // Kol (#2909): the top of the draw deck beneath the player's mission of a card title, a confirm.
        if (step.of.kind === 'drawDeckTop' && to.kind === 'beneathMission' && 'title' in to)
          return {
            step: 'orderCost',
            task: `Place the top ${step.of.count === 1 ? 'card' : `${step.of.count} cards`} of your deck beneath your ${to.title}`,
            action: 'Place',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        const from = step.of;
        if (from.kind === 'placedShipCrew') {
          // Warp Speed Transfer (#2674): one unstopped personnel aboard the ship the effect placed, to join the attempt.
          const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? [];
          const cards = placedShipCrewCandidates(table, placedShipIdOf(records));
          return {
            step: 'orderCost',
            task: 'Choose one of your personnel aboard that ship to place aboard the ship attempting the mission',
            action: 'Place',
            count: Math.min(1, cards.length),
            cards,
            ...(cards.length ? {} : { noPick: true as const }),
            onPay: (ids) => send({ ids }),
          };
        }
        if (from.kind === 'pickedFromSource') {
          // The cards of the discard pile the player picks (#2359), the panel's words the destination's: Three of Nine
          // Tactician Drone's (#2015) up to four, shuffled into the draw deck, and Duranja's (#2190) "you may take a card
          // from your discard pile and place it on top of your deck", or none.
          // Ocett Dogged Rival (#2910): "any other card", never the one the cost discarded.
          const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? pendingPlay?.steps ?? [];
          // Solace Bio-Matter Collector (#3061): a source that reads the mission of the ability's own card.
          const sourceId = pendingOrder ? pendingOrder.id : pendingTrigger ? pendingTrigger.target.source : undefined;
          const cards = pickedFromSourceCandidates(table, from, to, costDiscardedIdsOf(records), sourceId);
          // Lustful Distraction (#2403): an event in play into the draw deck, shuffled in; none while none is in play.
          if (from.source.kind === 'eventsInPlay' && to.kind === 'drawDeck')
            return {
              step: 'orderCost',
              task: `Choose ${from.testText ?? 'an event'} to shuffle into its owner's deck`,
              action: 'Shuffle into deck',
              count: from.upTo,
              ...(cards.length ? {} : { upTo: true as const }),
              cards,
              onPay: (ids) => send({ ids }),
            };
          if (to.kind === 'drawDeck') return { step: 'fromDiscard', max: from.upTo, cards, onTake: (ids) => send({ ids }) };
          // Accession (#2401): the pick joins the mission attempt.
          if (to.kind === 'joinsAttempt')
            return {
              step: 'orderCost',
              task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place it in the mission attempt`,
              action: 'Place',
              count: from.upTo,
              upTo: true,
              cards,
              onPay: (ids) => send({ ids }),
            };
          // Ambitious Intellect (#2637): a captive of the player's brig on the first headquarters that admits it. Lojal
          // Investigative Ambassador (#2903): "up to two", one or two, on a headquarters where each could be played.
          if (to.kind === 'headquarters')
            return {
              step: 'orderCost',
              task: `Place ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} on your headquarters mission`,
              action: 'Place',
              count: Math.min(from.upTo, cards.length),
              ...(cards.length && from.upTo === 1 ? {} : { upTo: true as const }),
              cards,
              ...(cards.length && from.upTo > 1
                ? {
                    accepts: (ids: string[]) =>
                      ids.length > 0 &&
                      headquartersDestinationsOf(
                        table,
                        cards.filter((c) => ids.includes(c.id)),
                        { whereTheyCouldBePlayed: to.whereCouldBePlayed },
                      ).length > 0,
                  }
                : {}),
              onPay: (ids) => send({ ids }),
            };
          // Markus Forbes Extraction Specialist (#3055): a captive of the player's brig into his away team or crew, or none.
          if (to.kind === 'presentWithThis')
            return {
              step: 'orderCost',
              task: `Place ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} present with this personnel`,
              action: 'Place',
              count: Math.min(from.upTo, cards.length),
              ...(cards.length ? {} : { upTo: true as const }),
              cards,
              onPay: (ids) => send({ ids }),
            };
          // Joaquin Superhuman Lieutenant (#3056): a ship of the discard pile at the mission of the order's card, or none.
          if (to.kind === 'shipRow')
            return {
              step: 'orderCost',
              task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place it at ${to.atText}`,
              action: 'Place',
              count: Math.min(from.upTo, cards.length),
              upTo: true,
              cards,
              onPay: (ids) => send({ ids }),
            };
          // Juel Ducane Above Reproach (#2910): a [Fed] personnel aboard the player's Temporal ship; with no such ship, none.
          if (to.kind === 'aboardShip')
            return {
              step: 'orderCost',
              task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place it aboard ${to.text}`,
              action: 'Place',
              count: Math.min(from.upTo, cards.length),
              upTo: true,
              cards,
              onPay: (ids) => send({ ids }),
            };
          // Second Breakfast (#2657): up to `upTo` of the drawn dilemmas back to the dilemma pile. Sarek Logical Being
          // (#2912): exactly one of the source's that passes the test, while one is there.
          if (to.kind === 'dilemmaPileBottom')
            return {
              step: 'orderCost',
              task:
                from.source.kind === 'drawnDilemmas'
                  ? `Return up to ${from.upTo} of the dilemmas you drew to your dilemma pile`
                  : `Take ${from.testText ?? 'a dilemma'} from ${cardSourceText(from.source)} and return it to the bottom of your dilemma pile`,
              action: 'Return',
              ...(from.exactly
                ? { count: Math.min(from.upTo, cards.length), ...(cards.length ? {} : { noPick: true as const }) }
                : { count: from.upTo, upTo: true as const }),
              cards,
              onPay: (ids) => send({ ids }),
            };
          // Lasting Peace (#2620): any number, as many of the one kind as of the other, in the order picked.
          if (from.equallyOf)
            return {
              step: 'orderCost',
              task: `Place ${from.testText ?? 'cards'} from ${cardSourceText(from.source)} on top of your deck, in the order you pick them: the last one is the top card`,
              action: 'Place',
              count: Math.min(from.upTo, cards.length),
              upTo: true,
              numbered: true,
              cards,
              accepts: (ids) =>
                equallySplit(
                  from,
                  cards.filter((c) => ids.includes(c.id)),
                ),
              onPay: (ids) => send({ ids }),
            };
          // Beta Cassius, Cardassian Outskirts (#2822): cards at the mission just completed, or aboard the completing ship.
          if (to.kind === 'discardPile') {
            const most = Math.min(from.upTo, cards.length);
            return {
              step: 'orderCost',
              task: `Place ${from.testText ?? 'a card'} ${'aboardCompletingShip' in from.source ? 'aboard' : 'at'} ${cardSourceText(from.source)} in ${from.upTo === 1 ? "their owner's discard pile" : "their owners' discard piles"}`,
              action: 'Place',
              count: most,
              ...(from.exactly && most ? {} : { upTo: true as const }),
              cards,
              onPay: (ids) => send({ ids }),
            };
          }
          // Old Feelings, Signs of Sentience (#2402): a card of the test, on the bottom of the deck.
          const end = to.kind === 'drawDeckBottom' ? 'on the bottom of' : 'on top of';
          // Symbol of Devotion (#2619): a personnel the player commands, from play, exactly one while one is there.
          if (from.source.kind === 'commandedPersonnel')
            return {
              step: 'orderCost',
              task: `Place ${from.testText ?? 'a personnel'} you command ${end} your deck`,
              action: 'Place',
              count: from.exactly ? Math.min(from.upTo, cards.length) : from.upTo,
              ...(from.exactly && cards.length ? {} : { upTo: true as const }),
              cards,
              onPay: (ids) => send({ ids }),
            };
          return {
            step: 'orderCost',
            // Nudios (#2822): "up to three … in any order", placed one after another, so the last one is at the very bottom.
            task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place ${from.upTo > 1 ? 'them' : 'it'} ${end} your deck${from.upTo > 1 && to.kind === 'drawDeckBottom' ? ', in the order you pick them: the last one is the bottom card' : ''}`,
            action: 'Place',
            ...(from.upTo > 1 && to.kind === 'drawDeckBottom' ? { numbered: true as const } : {}),
            // Exactly as many as the text names while the source holds them (#2874, Vash Treasure Hunter).
            count: from.exactly ? Math.min(from.upTo, cards.length) : from.upTo,
            ...(from.exactly && cards.length ? {} : { upTo: true as const }),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        // The verb place of the player's pick (#2317): Storage Compartment, Heightened Perception (#2177), the event's
        // unchosen dilemmas still on the pile, the panel's words the selector's. Every other place needs no input.
        const of = step.of;
        if (of.kind !== 'unchosenDilemmas' || !pendingTrigger) return undefined;
        const cards = unchosenCandidatesOf(game, pendingTrigger);
        const count = of.upTo === 'any' ? cards.length : of.upTo;
        const task = of.upTo === 'any' ? `Place any ${of.testText} on this event` : `Place up to ${of.upTo} ${of.testText} on this event`;
        return { step: 'orderCost', task, action: 'Place', count, upTo: true, cards, onPay: (ids) => send({ ids }) };
      }
      case 'take': {
        // The verb take (#2360), the panel's words the selector's and the destination's.
        const of = step.of;
        const cards = takeCandidates(table, of);
        // Elder T'Pol (#2282): each card removed from the game of the test, with no pick. Rebuilding the Fleet (#2639):
        // each of the discard pile.
        if (of.kind === 'eachFromSource') {
          // Benjamin Sisko Man of Two Worlds (#2879): each card removed from the game of the test, back in the discard pile.
          if (step.to.kind === 'discardPile')
            return {
              step: 'orderCost',
              task: `Place each ${of.testText} removed from the game in your discard pile`,
              action: 'Place',
              count: 0,
              upTo: true,
              cards,
              onPay: () => send({ ids: cards.map((c) => c.id) }),
            };
          return {
            step: 'orderCost',
            task:
              of.source.kind === 'removedFromGame'
                ? `Shuffle each ${of.testText} removed from the game into your deck`
                : `Shuffle each ${of.testText} in ${cardSourceText(of.source)} into your deck`,
            action: 'Shuffle',
            count: 0,
            upTo: true,
            cards,
            onPay: () => send({ ids: cards.map((c) => c.id) }),
          };
        }
        // U.S.S. Phoenix (#2197): a card of the test into the hand, one while one is there. Tacking Into the Wind (#2530):
        // up to ten into the deck, any number from one to ten while one is there, as `runTake` takes. Invocation of Kosst
        // Amojan (#2531): exactly two, or each when fewer.
        const exactly = of.exactly ? Math.min(of.upTo, cards.length) : undefined;
        // Susan Khouri Humane Caregiver (#3053): a card on an event of the core, returned to its owner's hand.
        if (of.source.kind === 'onYourEvents' && step.to.kind === 'hand')
          return {
            step: 'orderCost',
            task: `Return ${of.upTo === 1 ? 'a' : `up to ${of.upTo}`} ${of.testText} on ${of.source.text} to its owner's hand`,
            action: 'Return',
            count: of.upTo,
            ...(cards.length && of.upTo === 1 ? {} : { upTo: true as const }),
            cards,
            onPay: (ids) => send({ ids }),
          };
        return {
          step: 'orderCost',
          task: `Take ${of.upTo === 1 ? 'a' : of.exactly ? of.upTo : `up to ${of.upTo}`} ${of.testText} from ${cardSourceText(of.source)}${of.orFrom ? ` or ${cardSourceText(of.orFrom)}` : ''} ${step.to.kind === 'hand' ? 'into hand' : step.to.kind === 'discardPile' ? 'into your discard pile' : 'into your deck'}`,
          action: 'Take',
          count: of.upTo,
          ...(cards.length && of.upTo === 1 ? {} : { upTo: true as const }),
          ...(exactly !== undefined
            ? { accepts: (ids: string[]) => ids.length === exactly }
            : cards.length && of.upTo > 1
              ? { accepts: (ids: string[]) => ids.length > 0 }
              : {}),
          cards,
          onPay: (ids) => send({ ids }),
        };
      }
      case 'destroy': {
        // The verb destroy of the player's pick (#2347), the panel's words the selector's. This card needs no input.
        const of = step.of;
        // At What Cost?'s "Destroy this event." (#2543) is a confirm, so the player makes the play's choice (+7) first,
        // and Cancel stays until then.
        if (of.kind === 'thisCard' && !pendingTrigger) {
          return {
            step: 'orderCost',
            task: 'Destroy this event',
            action: 'Destroy',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        }
        if (of.kind !== 'eventsInPlay') return undefined;
        // Desperate Sacrifice (#2558): the player picks the events to keep, and the rest are destroyed. With no more than
        // `keep` events, a confirm keeps them all.
        if (of.keep !== undefined) {
          const events = destroyEventCandidates(table);
          if (events.length <= of.keep) {
            return {
              step: 'orderCost',
              task: events.length ? 'Keep each of your events' : 'You command no other event',
              action: 'Done',
              count: 0,
              noPick: true,
              cards: [],
              onPay: () => send({ ids: events.map((c) => c.id) }),
            };
          }
          return {
            step: 'orderCost',
            task: `Choose ${of.keep} of your events to keep; destroy each other event`,
            action: 'Keep',
            count: of.keep,
            cards: events,
            onPay: (ids) => send({ ids }),
          };
        }
        // Azetbur Visionary Chancellor (#2282): exactly `count` events of the test.
        if (of.exactly) {
          return {
            step: 'orderCost',
            task: `Destroy ${of.exactly.count} of your ${of.exactly.testText}`,
            action: 'Destroy',
            count: of.exactly.count,
            cards: destroyEventCandidates(table, of.exactly.test),
            onPay: (ids) => send({ ids }),
          };
        }
        // "Destroy an event." (#2014): an event in the core or placed on a mission card, or none. Signs of Sentience
        // (#2555): only an event of a cost below the count its reveal of the hand recorded; Vorta Discipline (#2646): of a
        // cost equal to or less than the cost of the personnel its cost killed.
        const used = pendingOrder ? game.log[pendingOrder.entry] : undefined;
        const costBound = eventsCostBoundOf(of);
        const bound = costBound && used?.kind === 'orderUsed' ? costRecordBound(used.cost, costBound) : 0;
        return {
          step: 'destroyEvent',
          events: destroyEventCandidates(table, eventsInPlayTest(of, bound)),
          placeOf: (id) => inPlayPlaceOf(table, id),
          onDestroy: (id) => send({ ids: id ? [id] : [] }),
        };
      }
      case 'modify': {
        // Kathryn Janeway Mostly Assimilated (#2949): any skill.
        if (step.gainsSkillOf?.kind === 'anySkill')
          return { step: 'chooseSkill', prompt: 'Choose a skill to gain', skills: SKILLS, onChoose: (skill) => send({ skill }) };
        // Brathaw First Mate (#3073): a skill the mission the source is at requires; with none, a confirm that gains none.
        if (step.gainsSkillOf?.kind === 'itsMission') {
          const skills = skillsOfItsMissionOf(table, pendingTrigger?.target.source);
          if (skills.length) return { step: 'chooseSkill', prompt: 'Choose a skill to gain', skills, onChoose: (skill) => send({ skill }) };
        }
        // Lursa Romulan Conspirator (#2865): one skill of the personnel the use named; with none, a confirm that gains none.
        // Hoshi Sato Damaged Linguist (#2949): of the personnel present the use named.
        if (step.gainsSkillOf && step.gainsSkillOf.kind !== 'itsMission') {
          const used = pendingTrigger ? game.log[pendingTrigger.entry] : undefined;
          const from = selectedCardsOf(step.gainsSkillOf, used, table)[0];
          const card = from === undefined ? undefined : findInstanceAnywhere(table, from)?.instance;
          const skills = skillsNowOf(table, from);
          if (skills.length) return { step: 'chooseSkill', ...(card ? { card } : {}), skills, onChoose: (skill) => send({ skill }) };
        }
        // Full Throttle (#2624): the player picks the ship among the candidates; with none, a confirm that changes none.
        if (step.of.kind === 'yourShip') {
          const ships = yourShipCandidates(table, step.of);
          return {
            step: 'orderCost',
            task: `Choose ${step.of.text}: ${step.text}`,
            action: 'Apply',
            count: Math.min(1, ships.length),
            cards: ships,
            ...(ships.length ? {} : { noPick: true as const }),
            onPay: (ids) => send({ ids }),
          };
        }
        // Torture (#2605): the player picks the card whose skills the targets gain; with none, a confirm that gives none.
        if (step.gainsSkillsOf) {
          const sources = gainsSkillsCandidates(table, step.gainsSkillsOf);
          return {
            step: 'orderCost',
            task: `Choose ${step.gainsSkillsOf.text}: ${step.text}`,
            action: 'Apply',
            count: Math.min(1, sources.length),
            cards: sources,
            ...(sources.length ? {} : { noPick: true as const }),
            onPay: (ids) => send({ ids }),
          };
        }
        // Vision of Violence (#2655): the player picks the card whose printed values are added; with none, a confirm that
        // adds nothing.
        if (step.byPickedAttributeOf) {
          const sources = modifyPickCandidates(table, step.byPickedAttributeOf);
          return {
            step: 'orderCost',
            task: `Choose ${step.byPickedAttributeOf.text}: ${step.text}`,
            action: 'Add',
            count: Math.min(1, sources.length),
            cards: sources,
            ...(sources.length ? {} : { noPick: true as const }),
            onPay: (ids) => send({ ids }),
          };
        }
        // Preeminent Precision, Face Off (#2557): a confirm in the card's words, which the definition keeps to one short
        // clause (#2660), so it serves as the prompt.
        return {
          step: 'orderCost',
          task: step.text.charAt(0).toUpperCase() + step.text.slice(1),
          action: 'Apply',
          count: 0,
          noPick: true,
          cards: [],
          onPay: () => send({}),
        };
      }
      case 'return': {
        // The verb return (#2553), Rule of Acquisition #76's "Return a Rule to its owner's hand.": the events in play of
        // the test, the order's own card among them; every one when fewer than `count`, so none with none in play.
        const of = step.of;
        // Phlox Damaged Doctor (#2880): the personnel the trigger's use named, which a take returns with no input.
        if (of.kind === 'eventSubject') return undefined;
        // Rachel Garrett (#2784): a confirm, then the page rolls the personnel; with none present none returns.
        if (of.kind === 'randomPresent')
          return {
            step: 'orderCost',
            task: "Return one of your personnel present, at random, to his or her owner's hand",
            action: 'Return',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        // Willard Decker Recommended Replacement (#2910): one personnel of the test the player commands, his own card too.
        if (of.kind === 'commandedPersonnel') {
          const cards = returnPersonnelCandidates(table, of.test);
          return {
            step: 'orderCost',
            task: `Return ${of.testText} to his or her owner's hand`,
            action: 'Return',
            count: Math.min(1, cards.length),
            cards,
            ...(cards.length ? {} : { noPick: true as const }),
            onPay: (ids) => send({ ids }),
          };
        }
        const cards = destroyEventCandidates(table, of.exactly?.test);
        const count = Math.min(of.exactly?.count ?? 1, cards.length);
        return {
          step: 'orderCost',
          task: `Return ${of.exactly ? `a ${of.exactly.testText}` : 'an event'} to its owner's hand`,
          action: 'Return',
          count,
          cards,
          ...(count === 0 ? { noPick: true as const } : {}),
          onPay: (ids) => send({ ids }),
        };
      }
      case 'removeFromGame':
        // The verb remove from the game (#2297): its pick, Borg Nanoprobes' (#2013) dilemma with no card on it, in the
        // core or on a mission card. The top of the dilemma pile and the cards revealed this way take no input.
        // The resolving event's own removal (#2545, Common Purpose) is a confirm, so the player makes the play's choice
        // first, and Cancel stays until then.
        if (step.of.kind === 'thisCard') {
          return {
            step: 'orderCost',
            // An order's interrupt (#2697, Historical Monitor); an order's event in the core (#2653, Point Blank Strike) is
            // an event.
            task:
              pendingOrder && !table.core.some((c) => c.id === pendingOrder.id)
                ? 'Remove this interrupt from the game'
                : 'Remove this event from the game',
            action: 'Remove',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        }
        // Warrior's Resolve (#2689): a confirm, then the page rolls the card of the source; an empty one removes none.
        if (step.of.kind === 'randomFromSource') {
          return {
            step: 'orderCost',
            task: `Remove a random card in ${cardSourceText(step.of.source)} from the game`,
            action: 'Remove',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        }
        // Cultist Attack (#2639): a confirm, then each card of the test leaves the game, with no pick.
        if (step.of.kind === 'eachFromSource') {
          return {
            step: 'orderCost',
            // Machinations (#2664): every drawn dilemma.
            task:
              step.of.source.kind === 'drawnDilemmas'
                ? 'Remove the dilemmas you drew from the game'
                : `Remove each ${step.of.testText} in ${cardSourceText(step.of.source)} from the game`,
            action: 'Remove',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        }
        // Bajoran Gratitude Festival (#2543): 0 to `upTo` cards of the discard pile, not those already removed.
        if (step.of.kind === 'pickedFromSource') {
          const cards = sourceCardsOf(table, step.of.source);
          const most = Math.min(step.of.upTo, cards.length);
          // Frantic Probe (#2657): "one or more of those dilemmas", at least `atLeast` of the drawn dilemmas.
          // Dukat Pah-Wraith Puppet (#3044): with `orEach`, each card when the source holds fewer.
          const least = step.of.orEach ? Math.min(step.of.atLeast ?? 0, cards.length) : (step.of.atLeast ?? 0);
          return {
            step: 'orderCost',
            task:
              step.of.source.kind === 'drawnDilemmas'
                ? `Remove ${least ? `${least} or more` : 'any'} of the dilemmas you drew from the game`
                : // Winn Adami (#2849): "two cards", no fewer.
                  `Remove ${step.of.atLeast === step.of.upTo ? '' : 'up to '}${step.of.upTo} cards in your discard pile from the game`,
            action: 'Remove',
            count: most,
            upTo: true,
            ...(least ? { accepts: (ids: string[]) => ids.length >= least } : {}),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        if (step.of.kind !== 'pickedDilemma') return undefined;
        return {
          step: 'removeDilemma',
          cards: removableDilemmasOf(table, step.of),
          placeOf: (id) => inPlayPlaceOf(table, id),
          ...(step.of.pileTop !== undefined
            ? {
                what: {
                  task: 'Choose one of the dilemmas you examined to remove from the game',
                  none: 'The dilemma pile is empty: nothing to remove.',
                },
              }
            : {}),
          ...(step.of.onMission
            ? {
                what: {
                  task: `Choose ${step.of.onMission.testText} on a mission to remove from the game`,
                  none: `No ${step.of.onMission.testText.replace(/^an? /, '')} is on a mission: nothing to remove.`,
                },
              }
            : {}),
          onRemove: (id) => send({ ids: [id] }),
        };
      case 'exchange': {
        // The verb exchange (#2302) owns its prompt, by its places.
        const affiliation = exchangeAffiliationOf(step);
        if (step.original.place.kind === 'sourceCard' && step.replacement.place.kind === 'core') {
          // A card beneath a mission for one of the core (#2568): one card of the filter, or none.
          const what = step.filter?.find((f) => f.kind === 'keyword')?.text ?? 'a card';
          const cards = coreExchangeCandidatesOf(table, step);
          return {
            step: 'orderCost',
            task: `Exchange this card with ${what} in your core`,
            action: 'Exchange',
            count: 1,
            upTo: true,
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        if (step.original.place.kind === 'drawDeckTop' && step.replacement.place.kind === 'beneathMission') {
          // Ishka Moogie (#3042): the top card of the draw deck, shown because it is examined, and one card beneath the
          // titled mission, picked together; none only with no top card or no card beneath.
          const top = table.drawDeck[0];
          const beneath = topBeneathExchangeCandidatesOf(table, step);
          const any = !!top && beneath.length > 0;
          return {
            step: 'orderCost',
            task: `Exchange the top card of your deck with a card beneath your ${step.replacement.place.title ?? 'mission'}`,
            action: 'Exchange',
            count: any ? 2 : 0,
            ...(any ? {} : { noPick: true as const }),
            cards: any ? [top, ...beneath] : [],
            accepts: (ids) => (any ? ids.length === 2 && ids.includes(top.id) : ids.length === 0),
            onPay: (ids) => send({ ids: ids.filter((id) => id !== top?.id) }),
          };
        }
        if (step.replacement.place.kind === 'beneathMission') {
          // Telle Macet's Aide (#2187): one dilemma beneath the attempted mission, or none.
          if (!pendingTrigger) return undefined;
          const cards = faceExchangeCandidatesOf(game, pendingTrigger);
          const task = `Exchange that dilemma with a ${step.filter?.some((f) => f.kind === 'dual') ? 'dual ' : ''}dilemma beneath this mission`;
          return { step: 'orderCost', task, action: 'Exchange', count: 1, upTo: true, cards, onPay: (ids) => send({ ids }) };
        }
        if (step.original.all && step.replacement.place.kind === 'drawDeckBottom') {
          // Yelgrun Blunt Negotiator (#3055): the whole hand, shuffled, for as many cards of the bottom of the deck: a confirm.
          return {
            step: 'orderCost',
            task: table.hand.length
              ? 'Shuffle your hand and exchange it for an equal number of cards from the bottom of your deck'
              : 'Your hand is empty: no card is exchanged',
            action: table.hand.length ? 'Exchange' : 'Done',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        }
        if (step.replacement.place.kind === 'drawDeckTop') {
          // Seven of Nine Efficient Analyst (#2023): a hand card for the top card of the draw deck, or none.
          return { step: 'exchangeTop', hand: table.hand, deck: table.drawDeck.length, onExchange: (id) => send(id ? { handId: id } : {}) };
        }
        if (step.original.place.kind === 'discardPile') {
          // Observation Drone (#2282): the discard pile's pick, and as many cards of the draw deck.
          return {
            step: 'fromDiscard',
            max: step.original.upTo ?? 1,
            cards: discardPileCards(table),
            deck: table.drawDeck,
            onTake: (ids, deckIds) => send({ ids, deckIds: deckIds ?? [] }),
          };
        }
        if (step.original.place.kind === 'hand' && step.replacement.place.kind === 'discardPile') {
          // Ke Hovath The Sirah (#3043): a card of the hand and one of the discard pile, picked together, or none.
          const { hand, discard } = handDiscardExchangeCandidatesOf(table, step);
          const pairOf = (ids: string[]) => {
            const fromHand = hand.find((c) => ids.includes(c.id));
            const fromDiscard = discard.find((c) => ids.includes(c.id));
            return fromHand && fromDiscard ? { fromHand, fromDiscard } : null;
          };
          return {
            step: 'orderCost',
            task: `Exchange ${step.original.testText ?? 'a card'} from hand with ${step.replacement.testText ?? 'a card'} in your discard pile`,
            action: 'Exchange',
            count: 2,
            upTo: true,
            cards: [...hand, ...discard],
            accepts: (ids) => ids.length === 0 || (ids.length === 2 && pairOf(ids) !== null),
            onPay: (ids) => {
              const pair = pairOf(ids);
              send(pair ? { handId: pair.fromHand.id, ids: [pair.fromDiscard.id] } : {});
            },
          };
        }
        if (step.original.place.kind === 'thisCard' && step.replacement.place.kind === 'discardPile') {
          // Borum Selfless Hero (#3043): one card of the discard pile for the ability's own card; none only with none there.
          const cards = thisDiscardExchangeCandidatesOf(table, step, sourceId);
          return {
            step: 'orderCost',
            task: `Exchange this personnel with ${step.replacement.testText ?? 'a card'} in your discard pile`,
            action: 'Exchange',
            count: Math.min(1, cards.length),
            ...(cards.length ? {} : { noPick: true as const }),
            cards,
            onPay: (ids) => send({ ids }),
          };
        }
        if (step.replacement.place.kind === 'discardPile') {
          // Orb of Prophecy and Change (#2955): a personnel present and one of the discard pile, picked together, or none.
          const { present, discard } = discardExchangeCandidatesOf(table, step);
          const pairOf = (ids: string[]) => {
            const onTable = present.find((c) => ids.includes(c.id));
            const fromDiscard = discard.find((c) => ids.includes(c.id));
            return onTable && fromDiscard && discardExchangeTakes(table, step, onTable, fromDiscard) ? { onTable, fromDiscard } : null;
          };
          return {
            step: 'orderCost',
            task: 'Exchange a personnel present with a personnel of the same affiliation in your discard pile',
            action: 'Exchange',
            count: 2,
            upTo: true,
            cards: [...present, ...discard],
            accepts: (ids) => ids.length === 0 || (ids.length === 2 && pairOf(ids) !== null),
            onPay: (ids) => {
              const pair = pairOf(ids);
              send(pair ? { tableId: pair.onTable.id, ids: [pair.fromDiscard.id] } : {});
            },
          };
        }
        if (step.original.place.kind !== 'commandedPersonnel') return undefined;
        return {
          step: 'exchange',
          // Vidiian Organ Bank (#1765): a [Vid] personnel of the hand and an unstopped one on the table; Alternate Identity
          // (#2658): a [Rom] one, the replaced one to the discard pile.
          ...exchangeCandidatesOf(table, affiliation),
          onExchange: (handId, tableId) => send({ handId, tableId }),
          ...(affiliation !== undefined ? { affiliation } : {}),
          ...(affiliation !== undefined && step.originalTo === 'discard' ? { toDiscard: true as const } : {}),
          // The Crossing (#1826): two personnel of the same affiliation, the replaced one to the discard pile.
          ...(affiliation === undefined
            ? {
                replace: {
                  matches: (handId: string, tableId: string) => {
                    const hand = table.hand.find((c) => c.id === handId);
                    const onTable = personnelCandidateGroups(table)
                      .flatMap((g) => g.cards)
                      .find((c) => c.id === tableId);
                    return !!hand && !!onTable && exchangeMatches(hand, onTable.card);
                  },
                },
              }
            : {}),
        };
      }
      case 'kill': {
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
      case 'unstop': {
        // Furel Resistance Scout (#2020): the stopped personnel that pass the test, from none to `upTo` of them. A
        // trigger's (#2197) reads the place its use recorded; Fel Hands-on's two groups must be of one size.
        const cards = sourceId
          ? unstopCandidates(table, step, sourceId, pendingOrder ? orderLeftPresent(game.log[pendingOrder.entry]) : [])
          : pendingTrigger
            ? triggerUnstopCandidatesOf(game, pendingTrigger, step)
            : null;
        if (!cards) return undefined;
        const byId = new Map(cards.map((c) => [c.id, c]));
        // "Unstop each of …" (#2402, Homeward Bound's order): every candidate, shown, with no pick.
        if (step.each)
          return {
            step: 'orderCost',
            task: `Unstop each ${step.testText}`,
            action: 'Unstop',
            count: cards.length,
            upTo: true,
            each: true,
            cards,
            onPay: () => send({}),
          };
        return {
          step: 'orderCost',
          task: step.pairedWith
            ? `Unstop up to ${step.upTo} ${step.testText} and as many ${step.pairedWith.testText}`
            : step.anyNumber
              ? `Unstop any number of ${step.testText}${step.differentSpecies ? ', each a different species' : ''}`
              : `Unstop up to ${step.upTo} ${step.testText}`,
          action: 'Unstop',
          count: step.pairedWith ? step.upTo * 2 : step.anyNumber ? cards.length : step.upTo,
          upTo: true,
          cards,
          ...(step.pairedWith || step.differentSpecies
            ? {
                accepts: (ids: string[]) =>
                  unstopPickFits(
                    step,
                    ids.map((id) => byId.get(id)?.card),
                  ),
              }
            : {}),
          onPay: (ids) => send({ ids }),
        };
      }
      case 'searchDilemmaPile': {
        // Not Easily Avoided (#2152): a dilemma of the pile to its top, the rest shuffled. Machinations (#2664): only a
        // dilemma that costs no more than the drawn dilemmas the effect removed, to the front of the dilemma stack.
        const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? played?.steps ?? resolvingTopRecord(table)?.steps ?? [];
        const choosable = searchDilemmaCandidates(table, step, records).map((c) => c.id);
        return {
          step: 'searchDilemmaPile',
          cards: table.dilemmaPile,
          ...(step.costAtMost !== undefined || step.costAtLeast !== undefined ? { choosable } : {}),
          ...(step.to === 'dilemmaStackTop' ? { toStack: true as const } : {}),
          onChoose: (id) => send({ ids: id ? [id] : [] }),
        };
      }
      case 'changeSpend':
        // Temporal Delineation (#2152): a "may" spend of its own stage, with the condition it names.
        if (!step.may) return undefined;
        return {
          // The prompt from the instruction (#2660), not the card's clause; `blocked` says when its condition fails.
          step: 'attemptChange',
          text: `Spend ${step.n} more on dilemmas`,
          action: `Spend +${step.n}`,
          ...(step.ifCommands && !commandsPersonnel(table, step.ifCommands) ? { blocked: 'You command no such personnel.' } : {}),
          onApply: () => send({}),
        };
      case 'shuffle': {
        // Briori Sector (#2175): a "may" shuffle of the hand, with the draw after it, refused while the hand holds an
        // interrupt. The panel of a "may" change serves it.
        if (!step.may) return undefined;
        // And Raise You (#2645): a "may" shuffle of the dilemma pile.
        if (step.pile === 'dilemmaPile') {
          return { step: 'attemptChange', text: 'Shuffle the dilemma pile', action: 'Shuffle', onApply: () => send({}) };
        }
        const holds = step.unlessHandHolds;
        // The prompt from the instructions (#2660): the shuffle, and the fixed draw that follows it in the stage.
        const then = stage.steps[stage.steps.indexOf(step) + 1];
        const draws = then?.kind === 'draw' && then.count.kind === 'fixed' ? then.count.count : 0;
        return {
          step: 'attemptChange',
          text: `Shuffle your hand into your deck${draws ? `, then draw ${draws}` : ''}`,
          action: 'Shuffle',
          ...(holds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === holds)
            ? { blocked: `You revealed an ${holds}.` }
            : {}),
          onApply: () => send({}),
        };
      }
      case 'reveal': {
        // Joachim Sensible Challenger (#2026, #2308): the top of the bot's dilemma pile, and those of the cards revealed
        // this way that the stage's `removeFromGame` removes from the game. Briori Sector's hand has no panel.
        // B'Etor Ambitious Renegade (#2875): the event of the core whose cost is the count; with none, a confirm.
        if (step.byCoreEventCost) {
          const events = coreEventsOf(table);
          return {
            step: 'orderCost',
            task: events.length
              ? `Choose an event in your core: reveal as many cards of your deck as its cost, and take each ${step.takeEach?.testText ?? 'card'}`
              : 'You have no event in your core: no card is revealed',
            action: events.length ? 'Reveal' : 'Done',
            count: Math.min(1, events.length),
            ...(events.length ? {} : { noPick: true as const }),
            cards: events,
            onPay: (ids) => send({ ids }),
          };
        }
        // Spock Flirting with Danger (#3089): the hand of a played card's effect, a confirm.
        if (step.of.kind === 'hand' && pendingPlay)
          return {
            step: 'orderCost',
            task: 'Reveal your hand',
            action: 'Reveal',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        // Rata Profiteer (#2874): the top of the draw deck, a confirm. The card shows only after it, in the log. Edward
        // Jellico Brusque Martinet (#3053): the discard of the revealed cards of a test runs with it.
        if (step.of.kind === 'drawDeckTop')
          return {
            step: 'orderCost',
            task: `${(step.of.count ?? 1) === 1 ? 'Reveal the top card of your deck' : `Reveal the top ${step.of.count} cards of your deck`}${
              step.discardEach ? ` and discard each ${step.discardEach.testText} revealed` : ''
            }`,
            action: 'Reveal',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => send({}),
          };
        if (step.of.kind !== 'dilemmaPileTop') return undefined;
        const { revealed, removed } = revealedThisWayOf(table, stage.steps);
        // Field Studies (#2548): the place of the revealed dilemmas beneath a mission the player picks, the first by default.
        const place = stage.steps.find((s): s is PlaceInstruction => s.kind === 'place' && s.of.kind === 'revealedThisWay');
        if (place && beneathPickedMission(place.to)) {
          const missions = placeBeneathMissionsOf(table, place.to).map((index) => ({
            index,
            mission: table.missions[index].mission!,
            beneath: revealedBeneathCandidates(table, revealed, index, place.of as RevealedThisWayOf),
          }));
          return {
            step: 'revealDilemmas',
            revealed,
            removed,
            beneath: {
              atText: place.to.atText,
              ...(place.of.kind === 'revealedThisWay' && place.of.maxCost !== undefined
                ? { which: `a dilemma that costs ${place.of.maxCost} or less` }
                : {}),
              missions,
            },
            onContinue: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
          };
        }
        // A stage with no shuffle of the pile (#2645, And Raise You): the revealed cards stay on top in the same order.
        const inPlace = !stage.steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile');
        return { step: 'revealDilemmas', revealed, removed, ...(inPlace ? { inPlace: true as const } : {}), onContinue: () => send({}) };
      }
      case 'forbid': {
        // Janice Rand Captain's Yeoman, Jeffrey Pierce On The Edge (#3090): the personnel the player picks; with none, a
        // confirm that marks no one.
        if (step.verb !== 'stop' || step.of.kind !== 'pickedPersonnel') return undefined;
        const cards = pickedPersonnelCandidates(table, step.of, played?.id);
        return {
          step: 'orderCost',
          task: `Choose ${step.of.text}: it cannot be ${step.kill ? 'stopped or killed' : 'stopped'}${step.by === 'dilemmas' ? ' by dilemmas' : ''} until the end of this turn`,
          action: 'Choose',
          count: Math.min(1, cards.length),
          cards,
          ...(cards.length ? {} : { noPick: true as const }),
          onPay: (ids) => send({ ids }),
        };
      }
      case 'lose': {
        // "subtract a skill from those requirements" (#2672, Outlining the Stakes): a skill the attempted mission's
        // requirements name now. The lose of a characteristic (#2483) runs with no input.
        if (step.of !== 'requirementSkill') return undefined;
        const slot = table.attempt ? table.missions[table.attempt.missionIndex] : undefined;
        const mission = slot?.mission ? cardDisplayName(slot.mission.card) : 'the mission';
        return {
          step: 'chooseSkill',
          prompt: `Subtract a skill from the requirements of ${mission}`,
          skills: requirementSubtractOptionsOf(table),
          onChoose: (skill) => send({ skill }),
        };
      }
      case 'changeDraw':
        // I Don't Like to Lose (#2152, #2333): k off the attempt's draw, and the stage's spend change adds as many.
        if (!step.upTo) return undefined;
        return { step: 'drawToSpend', max: -step.n, draw: table.attempt?.draw ?? 0, onApply: (count) => send({ count }) };
      // No panel: these run with no input (`isAutomaticInstruction`, `stageNeedsNoInput`).
      case 'preventEngagement':
      case 'flipMission':
      case 'beginSegment':
      case 'flipPile':
      case 'restoreRange':
      case 'endAttempt':
      case 'stop':
      case 'unrevealedDilemma':
        return undefined;
      default:
        return unhandledKind(step);
    }
  };
  const resolvingCard = resolvingTop(table);
  // The resolve's stage waits for the responses to the card's play (#2596).
  const resolveStage = resolvingCard && subject?.kind === 'resolving' ? subject.stage : null;
  const resolveModel = resolvingCard ? resolveModelOn(cardDisplayName(resolvingCard.card), table.opponent) : undefined;
  const resolvingStage: ResolveStep | undefined = resolveStage ? stageView(resolveStage, null) : undefined;
  // The stage of the pending "when you play" effect (#1800), derived from the log, each amending the play's entry.
  const playedStage: ResolveStep | undefined = pendingPlay ? stageView(pendingPlay.stage, pendingPlay) : undefined;
  // The stage of the trigger in progress (#1904), each amending the trigger's entry.
  // A stage that needs no input after a choice (#3071, Data Loyal Brother's "stop this personnel") has no panel of its
  // own, and only the use runs such a stage, so the panel confirms it, with the chosen option's words, as an order's does.
  const triggerStage: ResolveStep | undefined = pendingTrigger
    ? (stageView(pendingTrigger.stage, null) ??
      (isAutomaticInstruction(pendingTrigger.stage.lead)
        ? automaticTriggerStep(pendingTrigger, () => dispatch({ type: 'effectStep' }))
        : undefined))
    : undefined;
  // Issue #1870: These Are The Voyages resolves in the prompt, with no panel (`presentationOf`). The picks are
  // `resolveChoice`, page state of their own in tap order, never `selectedCardIds`: the one personnel of the draw
  // step, or the cards of the hand of a hand-arc step. They clear on every change of the subject or of the step (an
  // undo of the draw goes back to the draw step), and a hand-arc step opens the hand arc once there.
  // With the carousel on, the draw step is `promptStep` too, and `promptInCarousel` (#2380) says it chooses in the
  // carousel's choice mode instead of the candidate row and the prompt bar; the picks are the same `resolveChoice`.
  // #2463: the subject of the prompt is the resolving card, a pending "when you play" effect or a trigger in
  // progress; an order keeps the panel. Its hand-arc steps are on the prompt for every row (#3160), and its draws and
  // download follow the opt-in of its own row.
  const promptSubject: {
    kind: 'resolving' | 'played' | 'trigger';
    id: string;
    stage: ResolveStep | undefined;
    model: Pick<ResolveModel, 'prompt'> | undefined;
  } | null =
    resolvingCard && resolveStage
      ? { kind: 'resolving', id: resolvingCard.id, stage: resolvingStage, model: resolveModel }
      : pendingPlay && !pendingOrder
        ? { kind: 'played', id: resolvingId ?? '', stage: playedStage, model: pendingPlay.model }
        : pendingTrigger?.instance
          ? { kind: 'trigger', id: `trigger-${pendingTrigger.entry}`, stage: triggerStage, model: pendingTrigger.row }
          : null;
  const subjectStageIndex =
    promptSubject?.kind === 'resolving'
      ? resolveStage?.index
      : promptSubject?.kind === 'played'
        ? pendingPlay?.stage.index
        : promptSubject?.kind === 'trigger'
          ? pendingTrigger?.stage.index
          : undefined;
  const [resolveChoice, setResolveChoice] = useState<string[]>([]);
  // The exchange's hand side, confirmed on the prompt (#2463): the step then carries it as `handPick`, and its table
  // side goes to the carousel with the setting on, to the panel with it off (#2464, `presentationOf`).
  const [exchangeHand, setExchangeHand] = useState<string | null>(null);
  const resolveChoiceKey = `${promptSubject?.kind ?? ''}:${promptSubject?.id ?? resolvingId}:${subjectStageIndex ?? ''}`;
  const subjectStage = promptSubject?.stage;
  const exchangeHanded = subjectStage?.step === 'exchange' && exchangeHand !== null && subjectStage.hand.some((c) => c.id === exchangeHand);
  // The step with the exchange's hand side picked (#2463).
  const withHandPick = (step: ResolveStep | undefined): ResolveStep | undefined =>
    step?.step === 'exchange' && exchangeHanded && exchangeHand !== null ? { ...step, handPick: exchangeHand } : step;
  const stage = withHandPick(subjectStage);
  const presentation = presentationOf(promptSubject?.model, stage, pileCarouselOn);
  // A step with no card to pick where the panel has a note and the event's own end (a discard to draw with an empty
  // hand, an exchange with no side, a download with no personnel available) keeps the panel.
  const promptable =
    !!stage &&
    (stage.step === 'draw' ||
      stage.step === 'bottom' ||
      stage.step === 'discardFromHand' ||
      (stage.step === 'discardDraw' && stage.hand.length > 0) ||
      (stage.step === 'exchange' && stage.hand.length > 0 && stage.groups.length > 0) ||
      (stage.step === 'download' && stage.groups.some((g) => g.cards.some((c) => stage.available(c.id)))));
  const promptStep: PromptStep | undefined = presentation !== 'panel' && promptable ? (stage as PromptStep) : undefined;
  const promptKind = promptStep ? promptSubject?.kind : undefined;
  const promptInCarousel = !!promptStep && presentation === 'carousel';
  const handPromptStep: HandPromptStep | undefined =
    promptStep && !promptInCarousel && promptStep.step !== 'draw' && promptStep.step !== 'download' ? promptStep : undefined;
  const [prevResolveChoiceKey, setPrevResolveChoiceKey] = useState(resolveChoiceKey);
  if (resolveChoiceKey !== prevResolveChoiceKey) {
    setPrevResolveChoiceKey(resolveChoiceKey);
    setResolveChoice([]);
    setExchangeHand(null);
    if (handPromptStep) setOpenHand('hand');
  }
  const resolvingStep = promptSubject?.kind === 'resolving' ? withHandPick(resolvingStage) : resolvingStage;
  const playedStep = promptSubject?.kind === 'played' ? withHandPick(playedStage) : playedStage;
  const triggerStep = promptSubject?.kind === 'trigger' ? withHandPick(triggerStage) : triggerStage;
  // The picks of a hand-arc step still offered, in tap order: as many as the step's count, or one that another tap
  // moves (a discard to draw, the exchange's hand side). A card the step does not offer takes no pick.
  const handOffered = (id: string) => !!handPromptStep && handPromptStep.hand.some((c) => c.id === id);
  const handPicks = handPromptStep ? resolveChoice.filter(handOffered) : [];
  const toggleHandPick = (id: string) => {
    if (!handPromptStep || !handOffered(id)) return;
    const max = handPromptStep.step === 'bottom' || handPromptStep.step === 'discardFromHand' ? handPromptStep.count : 1;
    setResolveChoice((ids) => {
      const live = ids.filter(handOffered);
      if (live.includes(id)) return live.filter((i) => i !== id);
      if (max === 1) return [id];
      return live.length < max ? [...live, id] : live;
    });
  };
  // The table pick of the carousel (#2464) is `resolveChoice` too, so it starts empty.
  const confirmExchangeHand = (id: string) => {
    setExchangeHand(id);
    setResolveChoice([]);
    setOpenHand(null);
  };
  // Issue #1928: the discard segment asks for the cards over the hand limit in the hand arc, with the prompt of
  // #1870. It opens by itself each time the turn enters the segment with an excess, and opens the hand arc there;
  // Cancel or Escape closes it for the rest of the segment. Discard moves the picks to the discard pile in one
  // `batch`, one entry and one undo, and never advances the turn: with no excess left the prompt hides, and an undo
  // of the discard brings it back. It waits while an event resolves in its own prompt.
  const discardExcess = table.segment === 'discard' ? Math.max(0, table.hand.length - handLimitOf(table)) : 0;
  const discardKey = `${table.turn}:${table.segment}`;
  const [prevDiscardKey, setPrevDiscardKey] = useState(discardKey);
  const [discardChoice, setDiscardChoice] = useState<string[]>([]);
  const [discardPromptClosed, setDiscardPromptClosed] = useState(false);
  if (discardKey !== prevDiscardKey) {
    setPrevDiscardKey(discardKey);
    setDiscardChoice([]);
    setDiscardPromptClosed(false);
    if (discardExcess > 0) setOpenHand('hand');
  }
  const discardPromptShows = discardExcess > 0 && !discardPromptClosed && !promptStep;
  const discardPicks = discardPromptShows ? discardChoice.filter((id) => table.hand.some((c) => c.id === id)) : [];
  const toggleDiscardPick = (id: string) =>
    setDiscardChoice((ids) => {
      const live = ids.filter((i) => table.hand.some((c) => c.id === i));
      return live.includes(id) ? live.filter((i) => i !== id) : live.length < discardExcess ? [...live, id] : live;
    });
  // The stage of the order in progress (#1866), each amending the order's entry, and the pick of an order's cost.
  // A stage that needs no input (#2640, Quick Trip's flip; Optimism's shuffle) has no panel of its own, and an order does
  // not run it at its use, so the panel confirms it: with no step, it showed only Skip and the order never resolved.
  const orderStep: ResolveStep | undefined = pendingOrder
    ? (stageView(pendingOrder.stage, null, pendingOrder.id) ??
      (isAutomaticInstruction(pendingOrder.stage.lead)
        ? {
            step: 'orderCost',
            task: pendingOrder.model.text,
            action: 'Continue',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => dispatch({ type: 'effectStep' }),
          }
        : undefined))
    : undefined;

  return {
    pendingPlay,
    pendingOrder,
    pendingTrigger,
    resolvingCollapsed,
    setResolvingCollapsed,
    resolvingStep,
    promptStep,
    promptKind,
    promptInCarousel,
    resolveChoice,
    setResolveChoice,
    handPromptStep,
    handOffered,
    handPicks,
    toggleHandPick,
    confirmExchangeHand,
    discardExcess,
    setDiscardChoice,
    setDiscardPromptClosed,
    discardPromptShows,
    discardPicks,
    toggleDiscardPick,
    playedStep,
    orderStep,
    triggerStep,
  };
}

/**
 * The confirm of a trigger's stage that needs no input (#3071): its task is the words of the option chosen last
 * (`chooseOne`), or the row's text with no choice.
 */
function automaticTriggerStep(pending: PendingTrigger, onPay: () => void): ResolveStep {
  const chosen = [...pending.steps].reverse().find((r) => r.step === 'option');
  const words = chosen && 'text' in chosen && typeof chosen.text === 'string' ? chosen.text : pending.row.text;
  return {
    step: 'orderCost',
    task: words.charAt(0).toUpperCase() + words.slice(1),
    action: 'Continue',
    count: 0,
    noPick: true,
    cards: [],
    onPay,
  };
}
