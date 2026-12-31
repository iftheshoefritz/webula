// The game half of the instruction kind `download` (#3229, #3167): its run, its prompt, its record with the record's check
// and log text, and its roll. Its data half is `src/lib/instructions/download.ts`.
//
// The verb download (#2357, #2358) takes cards of the draw deck through the download primitive (`game/download.ts`), which
// the verb place and the log read too: into the hand, on top of the draw deck after its stage's shuffle, into the away
// team of a mission's spend, to a place destination (`placeDownloaded`), or aboard the played ship. A download leads its
// stage (`isAutomaticInstruction`), so its run refuses a download after the lead (#3238). It leaves for the instructions
// after it the cards it took (`downloaded`, a discard's and a modify's), the first of them (`picked`, a draw's
// `ifPicked` and a place's `unlessPicked`), and for `runStage` after the loop the card to put on top of the deck
// (`toTop`) and the charged move of a play aboard (`played`).

import {
  type DownloadInstruction,
  type DownloadRoute,
  downloadMayTakeNone,
  downloadMost,
  downloadNoneText,
  downloadPickAllows,
  downloadPlaceText,
  downloadPlayCost,
  downloadTakes,
  downloadTakesCount,
  readsDownloadedCost,
} from '../../../../../lib/effectSteps';
import { printedCost } from '../../../../../lib/playCost';
import { ruleWarningsOf } from '../../playRules';
import { downloadCopyOf, personnelCandidateGroups } from '../../personnelChoice';
import { type CardInstance, findInstanceAnywhere, shuffledIds, type TableAction, type TableState } from '../../tableReducer';
import { tableViewOf } from '../../tableView';
import type { ResolveStep } from '../../ResolvingPanel';
import { cardsText } from '../../logWords';
import {
  BACK_INTO_THE_DRAW_DECK,
  downloadAboard,
  downloadIntoAwayTeam,
  downloadIntoHand,
  INTO_ITS_AWAY_TEAM,
  ON_TOP_OF_THE_DRAW_DECK,
} from '../download';
import { downloadHeadquartersTakes, placeDownloaded } from '../placeTo';
import { downloadPlaceShipsOf, eventDownloadOf, recordsSoFar } from '../pending';
import { discardedCountOf, isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { setStatus } from '../stop';
import type { EffectStepInput } from '../state';
import type { EffectStepAction, InstructionRunner, PromptContext, RollStage, StageRun } from './stage';

/**
 * The record of a download (#1810): the names of the cards it took. A download to a place (#1811) names where the card
 * went, "aboard Attack Ship" or "on top of the draw deck"; a play aboard the played ship is a move of its own in the
 * same entry. A copy of a commanded personnel (#1746) names that personnel, `copyOf`. Kreetassa's (#2175) names the
 * other card, which went to the discard pile, `discarded`. Any other set of places of an `each` download names each
 * card's, in the order of `cards` (#2538, Call of the Nagus, `placeEach`), and `forOpponent` says the player made an
 * opponent's selection of the routes on the solo table. A download is read as shuffled unless the tail's `shuffled` is
 * false, as every download before #1863 was.
 */
export interface DownloadRecord {
  step: 'download';
  cards: string[];
  placed?: string;
  copyOf?: string;
  discarded?: string;
  placeEach?: string[];
  forOpponent?: true;
  /** The printed cost of the cards taken (#2603), kept only where a discard of a later stage reads it. */
  cost?: number;
  /** The id of the ship it placed on a ship row (#2823), for a `chooseValue` of a later stage that keeps a value on it. */
  shipId?: string;
}

/** The stage's run of a download, which leads its stage. */
function runDownloadStage(step: DownloadInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // A download leads its stage (#3238).
  if (!stage.lead) return null;
  const run: StageRun = { ...stage };
  const { lead, start, state, subject } = run;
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
    return run;
  }
  if (!Array.isArray(input.ids)) return null;
  // A download of no card that the instructions after it go on from (#2403, `downloadMayTakeNone`): the deck is searched
  // and shuffled all the same ("Then shuffle your deck", Play and Draw Cards › Important Game Terms, p. 9).
  if (input.ids.length === 0 && lead && downloadMayTakeNone(subject.stage)) {
    run.record = { step: 'download', cards: [], ...unshuffled };
    return run;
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
  if (!ids.every((id) => byId.has(id) && downloadTakes(of, byId.get(id)!.card) && downloadHeadquartersTakes(run.table, to, byId.get(id)!)))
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
    return run;
  }
  if (to.kind === 'thisAwayTeam') {
    // A mission's spend (#2098): into the away team of the mission whose spend runs, "place him or her on this planet".
    // The verb download (#2358, `game/download.ts`).
    if (subject.kind !== 'spend') return null;
    const next = downloadIntoAwayTeam(run.table, ids, subject.slot);
    if (!next) return null;
    run.table = next;
    run.record = { step: 'download', cards: names, placed: INTO_ITS_AWAY_TEAM, ...unshuffled };
    return run;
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
        : (placeDownloaded(run.table, id, at.to, holder) ?? (at.otherwise ? placeDownloaded(run.table, id, at.otherwise, holder) : null));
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
    return run;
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
  return run;
}

/** The prompt of a stage that a download leads. */
function downloadPrompt(
  step: DownloadInstruction,
  { table, game, send, played, pendingOrder, pendingTrigger, steps }: PromptContext,
): ResolveStep {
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
    ...(downloadMayTakeNone({ lead: step, steps: [...steps] }) ? { onNone: () => send({ ids: [] }) } : {}),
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

/**
 * The roll of a stage that a download leads (`withShuffleOrders`). A stage that shuffles the draw deck (#1863) gets the
 * order of the cards that stay in it: the deck less the cards the download takes, the copy of the commanded personnel
 * (#1746) or the cards of the action. No stage a download leads brings a card into the deck before its shuffle (a take
 * or a place into the deck, an exchange of the discard pile, a shuffle of the hand, an examine), so the deck's order is
 * the download's alone. The order does not end the stage's rolls, as the shuffle's does not, so a random roll after it
 * still rolls; an action that holds its order keeps it. A download played aboard a ship (#1811) is a play, so with the
 * setting "Check uniqueness and limits" on (`checkRules`) it checks uniqueness (#1821) and carries the warnings.
 */
function downloadRoll(
  step: DownloadInstruction,
  table: TableState,
  action: EffectStepAction,
  { steps, checkRules }: RollStage,
): EffectStepAction | undefined {
  let out: EffectStepAction | undefined;
  if (
    !action.order &&
    steps.some((s) => s.kind === 'shuffle' && s.pile !== 'dilemmaPile') &&
    !steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile')
  ) {
    const leaving =
      step.of.kind === 'copyOfCommanded'
        ? [downloadCopyOf(table, action.personnelId ?? '')?.id]
        : Array.isArray(action.ids)
          ? action.ids
          : [];
    out = { ...action, order: shuffledIds(table.drawDeck.filter((c) => !leaving.includes(c.id))) };
  }
  const card = action.shipId && action.ids?.length === 1 ? table.drawDeck.find((c) => c.id === action.ids![0]) : undefined;
  const warnings =
    checkRules && card && action.shipId && !action.ruleWarnings
      ? ruleWarningsOf(table, card, { zone: 'crew', shipId: action.shipId }, true)
      : [];
  return warnings.length ? { ...(out ?? action), ruleWarnings: warnings } : out;
}

/** The log clauses of a download's record. `event` names the resolving event whose stage it is (#1863). */
function downloadClauses(s: DownloadRecord & { shuffled?: boolean }, event?: string): string[] {
  const shuffled = s.shuffled !== false;
  const what = typeof s.copyOf === 'string' && s.copyOf ? s.copyOf : s.cards.length ? cardsText(s.cards) : 'no card';
  // Kreetassa (#2175): "placed Ritual A in the core, discarded Ritual B".
  const discarded = typeof s.discarded === 'string' && s.discarded ? s.discarded : '';
  const placed = typeof s.placed === 'string' && s.placed ? `placed ${discarded ? s.cards[0] : 'it'} ${s.placed}` : '';
  // Call of the Nagus (#2538): "selected for the opponent, placed A beneath Ferenginar, placed C into the hand".
  const each = Array.isArray(s.placeEach)
    ? s.placeEach.flatMap((p, i) => (typeof p === 'string' && s.cards[i] ? [`placed ${s.cards[i]} ${p}`] : []))
    : [];
  // One-Upsmanship (#2603): "downloaded A, placed it back into the draw deck, shuffled the draw deck".
  const placedFirst = s.placed === BACK_INTO_THE_DRAW_DECK;
  return [
    `downloaded ${what}${event ? ` (${event})` : ''}`,
    ...(placed && placedFirst ? [placed] : []),
    ...(shuffled ? ['shuffled the draw deck'] : []),
    ...(s.forOpponent === true ? ['selected for the opponent'] : []),
    ...(placed && !placedFirst ? [placed] : []),
    ...(discarded ? [`discarded ${discarded}`] : []),
    ...each,
  ];
}

/** The game half of `download`. */
export const downloadRunner: InstructionRunner<DownloadInstruction, DownloadRecord> = {
  recordName: () => 'download',
  // Every download waits for the player's pick.
  leadsWithoutInput: () => false,
  run: runDownloadStage,
  prompt: downloadPrompt,
  roll: downloadRoll,
  records: {
    download: {
      isValid: (s) => (s.shipId === undefined || typeof s.shipId === 'string') && isNames(s.cards),
      clauses: downloadClauses,
    },
  },
};
