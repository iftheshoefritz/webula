// One stage of an effect (#1863, #2219): `runStage` applies a stage of a play, an order, a trigger, a resolve
// or a mission spend to the table, with the player's input, and returns what the record keeps of it.

import { CardInstance, findInstanceAnywhere, MoveTarget, TableAction, TableState, tableReducer } from '../tableReducer';
import { tableViewOf } from '../tableView';
import { printedCost } from '../../../../lib/playCost';
import { rowCardTitleOf } from '../../../../lib/cardTitle';
import { chooseAffiliationOptions, chooseSkillOptions, nameCardTitles, discardPileCards, destroyEventCandidates, placeShipMissionsOf, removableDilemmasOf, completedMissionSlots, namedDilemmaCopies, revealedDilemmasOf, removeDamageCandidates, removeDamageShipsOf, unstopCandidates, fromDiscardCandidates } from '../orders';
import { downloadPlayCost, downloadTakes, drawUpToCount, downloadMost, drawWanted, EffectStage, EffectStep, examineCount, examineTakeMax, examineTakeMin, examineTakes, discardableFromHand, handCount, drawToSpendCount, type DownloadTest, pairedPickFits } from '../../../../lib/effectSteps';
import { faceKillCandidatesOf } from '../triggers';
import { cardHasIcon, downloadCopyOf, exchangeCandidatesOf, exchangeMatches, personnelCandidateGroups } from '../personnelChoice';
import { costFactsOf } from '../costFacts';
import { type EffectRecordStepName, type EffectStepRecord, type EffectStepTail, isIndex } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import type { EffectStepInput, GameState } from './state';
import { type EffectSubject, downloadPlaceShipsOf, faceExchangeCandidatesOf, unchosenCandidatesOf, triggerUnstopCandidatesOf, usedSkillDownloadOf } from './pending';

// What `runStage` runs: an effect's stage, or a stage of a mission's spend of counters (#2098) at the mission `slot`.
type StageSubject = EffectSubject | { kind: 'spend'; slot: number; stage: EffectStage };

/** The name a record gives the stage led by `step` (#1863). */
export const recordStepName = (step: EffectStep): EffectRecordStepName =>
  step.kind === 'discardFromHand' || step.kind === 'discardTop'
    ? 'discard'
    : step.kind === 'bottomFromHand'
      ? 'bottom'
      : step.kind === 'chooseSkill'
        ? 'choose'
        : step.kind === 'chooseAffiliation'
          ? 'affiliation'
        : step.kind === 'nameCard'
          ? 'name'
        : step.kind === 'fromDiscardToDeck'
          ? 'fromDiscard'
        : step.kind === 'destroyEvent' || step.kind === 'destroyThis'
          ? 'destroy'
        : step.kind === 'beneathMission'
          ? 'beneath'
        : step.kind === 'removeDilemma'
          ? 'remove'
        : step.kind === 'placeShip'
          ? 'place'
        : step.kind === 'takeNamedDilemmas'
          ? 'takeDilemmas'
        : step.kind === 'revealRemoveDilemmas'
          ? 'revealDilemmas'
        : step.kind === 'chooseOne'
          ? 'option'
        : step.kind === 'changeDraw' || step.kind === 'changeSpend' || step.kind === 'drawToSpend'
          ? 'attemptChange'
        : step.kind === 'overcomeDilemmaToPile'
          ? 'overcomeToPile'
        : step.kind === 'exchangeOvercomeDilemma'
          ? 'exchangeDilemma'
        : step.kind === 'searchDilemmaPile'
          ? 'searchDilemmas'
          : step.kind;

// Whether the player commands a personnel that passes `test`, stopped or not, never the brig (#2152): "If you command a
// [Fut] or [Pa] personnel".
export const commandsPersonnel = (table: TableState, test: DownloadTest[]): boolean =>
  personnelCandidateGroups(table).some((g) => g.cards.some((c) => downloadTakes({ test }, c.card.card)));

// The users of the cover of a trigger's `missionCompleted` event (#2262), as its use recorded them (`eventUsers`): none
// for another subject, and for an entry from before the cover.
function eventUsersOf(state: GameState, subject: StageSubject): string[] {
  const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
  return used?.kind === 'triggerUsed' && Array.isArray(used.eventUsers) ? used.eventUsers : [];
}

// Draws up to `wanted` cards free, as many as the draw deck holds, and gives the real count, 0 included.
function drawFree(table: TableState, wanted: number): { table: TableState; count: number } {
  let count = 0;
  while (count < wanted) {
    const next = tableReducer(table, { type: 'drawCard', from: 'drawDeck', to: 'hand' });
    if (next === table) break;
    table = next;
    count++;
  }
  return { table, count };
}

// Applies the steps of a stage in order (#1863), checked against the table as each per-kind reducer before it
// checked them: null when the input does not fit the stage, so a stale dispatch changes nothing. The first step
// reads the input; the automatic steps after it read only what came before. A download played aboard the played
// ship (#1811) gives its charged move as `played`, which joins the play's entry.
export function runStage(
  state: GameState,
  subject: StageSubject,
  input: EffectStepInput
): { table: TableState; record: EffectStepRecord; played?: Extract<TableAction, { type: 'move' }> } | null {
  const start = state.table;
  let table = start;
  let record: EffectStepRecord | null = null;
  let picked: CardInstance | undefined;
  let toTop: string | undefined;
  let played: Extract<TableAction, { type: 'move' }> | undefined;
  // The cards the stage's download took, for a `discardTop` after it (#1904).
  let downloaded: CardInstance[] = [];
  const tail: EffectStepTail = {};
  const completedMissions = start.missions.filter((s) => s.completed === true).length;
  const anyCompleted = completedMissions > 0;
  for (const [i, step] of subject.stage.steps.entries()) {
    const lead = i === 0;
    if (step.kind === 'draw') {
      const count = step.count;
      let wanted: number;
      let personnel: { personnel: string; personnelCost: number } | null = null;
      if (count.kind === 'upTo') {
        if (typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
        wanted = drawUpToCount(count.count, input.count, table.drawDeck.length);
      } else if (count.kind === 'personnelCost') {
        const chosen = personnelCandidateGroups(table)
          .flatMap((g) => g.cards)
          .find((c) => c.id === input.personnelId);
        if (!chosen) return null;
        wanted = printedCost(chosen.card.card);
        picked = chosen.card;
        personnel = { personnel: chosen.name, personnelCost: wanted };
      } else {
        // A count per mission (#2148) reads the missions as the stage starts.
        const reader = count.kind === 'perMission' ? tableViewOf(table) : undefined;
        wanted =
          count.kind === 'perUser'
            ? // Building a Bridge (#2283): the users of the completion's cover that pass the test, as the use recorded them.
              eventUsersOf(state, subject).filter((id) => downloadTakes(count, findInstanceAnywhere(start, id)?.instance.card)).length
            : drawWanted(count, { anyCompleted, pickedIcons: (icon) => cardHasIcon(picked?.card, icon), reader }) ?? 0;
      }
      const drawn = drawFree(table, wanted);
      table = drawn.table;
      // "Make each player draw a card" (#2175, U.S.S. Oberth): the bot has no hand or draw deck, so its draw has no effect.
      const botNoEffect = step.eachPlayer && table.opponent === 'bot' ? { botNoEffect: true as const } : {};
      if (lead) record = { step: 'draw', count: drawn.count, ...(personnel ?? {}), ...botNoEffect };
      // A draw after a pick of an icon (#1746) names no draw when the pick had none.
      else if (count.kind !== 'ifPickedIcon' || wanted > 0) tail.drew = drawn.count;
      continue;
    }
    if (step.kind === 'revealHand') {
      // Briori Sector (#2175): the solo table has no opponent to see the hand, so the log names it.
      if (lead) record = { step: 'revealHand', cards: table.hand.map((c) => cardName(table, c.id)) };
      continue;
    }
    if (step.kind === 'shuffle') {
      // "If you do not reveal an interrupt, you may shuffle your hand into your deck" (#2175, Briori Sector): refused
      // while the hand holds one, and the player ends the stage.
      if (step.unlessHandHolds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === step.unlessHandHolds)) return null;
      // "Shuffle your hand into your deck" (#2148): the hand joins the draw deck before the shuffle.
      const hand = step.withHand ? table.hand.length : undefined;
      if (step.withHand) table = { ...table, drawDeck: [...table.drawDeck, ...table.hand], hand: [] };
      table = tableReducer(table, { type: 'shuffle', location: step.pile ?? 'drawDeck', ...(input.order ? { order: input.order } : {}) });
      if (step.pile) tail.dilemmaPileShuffled = true;
      // The record of a shuffle with the hand says it.
      else if (!step.withHand) tail.shuffled = true;
      if (lead) record = { step: 'shuffle', ...(hand !== undefined ? { hand } : {}) };
      continue;
    }
    if (step.kind === 'changeDraw' || step.kind === 'changeSpend') {
      // Temporal Delineation (#2152): "If you command a [Fut] or [Pa] personnel, you may also spend one extra": with no
      // such personnel the stage is refused, and the player ends it.
      if (step.kind === 'changeSpend' && step.ifCommands && !commandsPersonnel(table, step.ifCommands)) return null;
      // "plus or minus any modifiers, minimum 0" (Glossary › attempting missions, 2.b, p. 16). With no attempt in
      // progress the step has no effect.
      const attempt = table.attempt;
      if (attempt) {
        const field = step.kind === 'changeDraw' ? 'draw' : 'spend';
        table = { ...table, attempt: { ...attempt, [field]: Math.max(0, attempt[field] + step.n) } };
        if (step.kind === 'changeDraw') tail.drawChange = (tail.drawChange ?? 0) + step.n;
        else tail.spendChange = (tail.spendChange ?? 0) + step.n;
      }
      if (lead) record = { step: 'attemptChange' };
      continue;
    }
    if (step.kind === 'overcomeDilemmaToPile') {
      // Shran In Archer's Debt (#2166): the dilemma the trigger's event named, while it is beneath a mission, "an
      // overcome dilemma" (Glossary › dilemma), to the bottom of the dilemma pile, face up. Elsewhere it stays.
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
      const slot = id === undefined ? -1 : table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));
      const moved = slot >= 0 ? tableReducer(table, { type: 'move', id: id!, to: 'dilemmaPile', position: 'bottom' }) : table;
      const went = moved !== table ? { card: cardName(table, id!), mission: missionName(table, slot) } : {};
      table = moved;
      if (lead) record = { step: 'overcomeToPile', ...went };
      continue;
    }
    if (step.kind === 'exchangeOvercomeDilemma') {
      // The Trial Never Ended (#2170): "exchange that dilemma with the top card of its owner's dilemma pile. (The new
      // dilemma is overcome.)" The faced dilemma the trigger's event named goes on top of the dilemma pile, face down,
      // and the card that was on top beneath the attempted mission, overcome in its place; the faced one is not. The
      // top card is read before either move. In a bot game the Resolve of the faced dilemma ends there: its overcome,
      // and any action after it, never happens, so its reveal snapshot is resolved. The new dilemma gets no "about to
      // be overcome" offer of its own (the owner's answer 5 on #2087): it is beneath the mission at once.
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
      const attempt = table.attempt;
      const top = table.dilemmaPile[0];
      let went = {};
      if (attempt && id !== undefined && top && table.dilemmaStack.some((c) => c.id === id)) {
        const under: MoveTarget = { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' };
        const took = tableReducer(table, { type: 'move', id: top.id, to: under });
        const put = tableReducer(took, { type: 'move', id, to: 'dilemmaPile', position: 'top' });
        if (took === table || put === took) return null;
        const snapshot = put.attempt?.revealSnapshot;
        table = snapshot?.dilemmaId === id && !snapshot.resolved ? { ...put, attempt: { ...put.attempt!, revealSnapshot: { ...snapshot, resolved: true } } } : put;
        went = { card: cardName(start, id), took: cardName(start, top.id), mission: missionName(start, attempt.missionIndex) };
      }
      if (lead) record = { step: 'exchangeDilemma', ...went };
      continue;
    }
    if (step.kind === 'exchangeFacedDilemma') {
      // Telle Macet's Aide (#2187): the dilemma about to be faced, the one the trigger's entry names, while it is still
      // on top of the stack, goes beneath the attempted mission, and the picked one onto the top of the stack face
      // down. The faced one leaves the attempt's revealed dilemmas, so its cost no longer counts and the picked one is
      // revealed afresh; its snapshot goes with it.
      if (!lead || subject.kind !== 'trigger') return null;
      const ids = Array.isArray(input.ids) ? input.ids : [];
      const candidates = faceExchangeCandidatesOf({ ...state, table }, subject.pending);
      if (ids.length > 1 || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
      const used = state.log[subject.pending.entry];
      const faced = used?.kind === 'triggerUsed' ? used.dilemmaId : undefined;
      const attempt = table.attempt;
      let went = {};
      if (attempt && ids.length && faced !== undefined && table.dilemmaStack[0]?.id === faced) {
        const under: MoveTarget = { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' };
        const took = tableReducer(table, { type: 'move', id: ids[0], to: 'dilemmaStack', position: 'top' });
        const put = tableReducer(took, { type: 'move', id: faced, to: under });
        if (took === table || put === took) return null;
        const top = put.dilemmaStack[0];
        const down = top?.face === 'up' ? tableReducer(put, { type: 'flip', id: top.id }) : put;
        const { revealSnapshot: _dropped, ...rest } = down.attempt!;
        table = { ...down, attempt: { ...rest, botRevealed: (rest.botRevealed ?? []).filter((id) => id !== faced) } };
        went = { card: cardName(start, faced), took: cardName(start, ids[0]), mission: missionName(start, attempt.missionIndex) };
      }
      record = { step: 'exchangeFacedDilemma', ...went };
      continue;
    }
    if (step.kind === 'examineStack') {
      // Math is Just Another Language (#2187): the dilemma stack, shown; nothing moves, and the record counts it.
      if (!lead) return null;
      record = { step: 'examineStack', count: table.dilemmaStack.length };
      continue;
    }
    if (step.kind === 'unchosenOnThis' || step.kind === 'examineUnchosen') {
      if (!lead || subject.kind !== 'trigger') return null;
      const candidates = unchosenCandidatesOf({ ...state, table }, subject.pending);
      if (step.kind === 'examineUnchosen') {
        // Cold Calculations (#2177): nothing moves, and the record counts the dilemmas the panel showed.
        record = { step: 'examineUnchosen', count: candidates.length };
        continue;
      }
      // Storage Compartment, Heightened Perception (#2177): the picked unchosen dilemmas, from the dilemma pile onto the
      // trigger's card, which must still be in the core.
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const max = step.upTo === 'any' ? candidates.length : step.upTo;
      const source = subject.pending.instance;
      if (ids.length !== input.ids.length || ids.length > max || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
      if (ids.length && (!source || !table.core.some((c) => c.id === source.id))) return null;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'on', targetId: source!.id } }), table);
      record = { step: 'unchosenOnThis', cards: ids.map((id) => cardName(start, id)) };
      continue;
    }
    if (step.kind === 'discardTop') {
      // Quintessence (#1904): as many as the printed cost of the card the download took, as the draw deck holds.
      const wanted = downloaded.reduce((sum, c) => sum + printedCost(c.card), 0);
      const top = table.drawDeck.slice(0, wanted);
      table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), table);
      tail.discardedTop = top.length;
      continue;
    }
    if (!lead) return null;
    if (step.kind === 'drawToSpend') {
      // I Don't Like to Lose (#2152): k from 0 to `upTo`, capped at the draw, off the draw and onto the spend.
      if (typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
      const attempt = table.attempt;
      const k = attempt ? drawToSpendCount(step.upTo, input.count, attempt.draw) : 0;
      if (attempt && k > 0) {
        table = { ...table, attempt: { ...attempt, draw: attempt.draw - k, spend: attempt.spend + k } };
        tail.drawChange = -k;
        tail.spendChange = k;
      }
      record = { step: 'attemptChange' };
      continue;
    }
    if (step.kind === 'searchDilemmaPile') {
      // Not Easily Avoided (#2152): one dilemma of the pile aside, the rest shuffled in the order the action carries,
      // then the chosen one on top. An empty pile takes no pick.
      const ids = Array.isArray(input.ids) ? input.ids : [];
      const chosen = ids.length === 1 ? table.dilemmaPile.find((c) => c.id === ids[0]) : undefined;
      if (table.dilemmaPile.length ? !chosen : ids.length) return null;
      const order = input.order?.filter((id) => id !== chosen?.id);
      table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(order ? { order: chosen ? [chosen.id, ...order] : order } : {}) });
      if (chosen && table.dilemmaPile[0]?.id !== chosen.id) {
        const rest = table.dilemmaPile.filter((c) => c.id !== chosen.id);
        table = { ...table, dilemmaPile: [table.dilemmaPile.find((c) => c.id === chosen.id)!, ...rest] };
      }
      record = { step: 'searchDilemmas', ...(chosen ? { card: cardName(start, chosen.id) } : {}) };
      continue;
    }
    if (step.kind === 'discardFromHand' || step.kind === 'bottomFromHand') {
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      // A discard with a test (#1904, Six of Ten) takes only the cards of the hand that pass it.
      const allowed = step.kind === 'discardFromHand' ? discardableFromHand(step, table.hand) : table.hand;
      const n = handCount(step, allowed.length);
      if (ids.length !== input.ids.length || ids.length !== n || !ids.every((id) => allowed.some((c) => c.id === id))) return null;
      // An empty hand blocks a discard the rest of its stage depends on (#1745): the discard is the cost of the draw.
      if (step.kind === 'discardFromHand' && n === 0 && subject.stage.steps.length > 1) return null;
      // A discard with a test is the cost of the stages after it (#1904, Six of Ten): with no such card, the player skips.
      if (step.kind === 'discardFromHand' && n === 0 && step.test) return null;
      if (step.kind === 'discardFromHand') {
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
        record = { step: 'discard', cards: ids.map((id) => cardName(start, id)) };
      } else {
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), table);
        record = { step: 'bottom', count: n };
      }
      continue;
    }
    if (step.kind === 'examine') {
      // A `'bottomOrdered'` examine takes no `top`, a `'topOrdered'` one no `bottom` (#2017).
      const toTop = input.top ?? [];
      const toBottom = input.bottom ?? (step.rest === 'bottomOrdered' ? undefined : []);
      if (!Array.isArray(input.take) || !Array.isArray(toBottom) || !Array.isArray(toTop)) return null;
      if ((step.rest === 'bottomOrdered' && toTop.length) || (step.rest === 'topOrdered' && toBottom.length)) return null;
      const top = table.drawDeck.slice(0, examineCount(step, table.drawDeck.length));
      const ids = [...input.take, ...toTop, ...toBottom];
      if (new Set(ids).size !== ids.length || ids.length !== top.length || !top.every((c) => ids.includes(c.id))) return null;
      const max = examineTakeMax(step, costFactsOf(table, []));
      const examined = top.map((c) => c.card);
      if (input.take.length > max || input.take.length < examineTakeMin(step, examined, max)) return null;
      const byId = new Map(top.map((c) => [c.id, c]));
      if (!input.take.every((id) => examineTakes(step, byId.get(id)!.card))) return null;
      const taken = input.take.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), table);
      // A move to the top within the draw deck reorders it, so the last of `top` goes first and its first ends on top.
      const onTop = [...toTop].reverse().reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'top' }), taken);
      table = toBottom.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), onTop);
      record = {
        step: 'examine',
        taken: input.take.map((id) => cardName(start, id)),
        bottom: toBottom.length,
        ...(step.rest === 'bottomOrdered' ? {} : { top: toTop.length }),
      };
      continue;
    }
    if (step.kind === 'download') {
      const shuffles = subject.stage.steps.some((s) => s.kind === 'shuffle');
      const unshuffled = shuffles ? {} : { shuffled: false };
      if (step.of.kind === 'copyOfCommanded') {
        // Second Edition (#1746): a personnel the player commands with a copy in the draw deck (`downloadCopyOf`).
        const copy = input.personnelId ? downloadCopyOf(table, input.personnelId) : null;
        if (!copy) return null;
        picked = findInstanceAnywhere(table, input.personnelId!)?.instance;
        const next = tableReducer(table, { type: 'move', id: copy.id, to: 'hand' });
        if (next === table) return null;
        table = next;
        record = { step: 'download', cards: [cardName(start, copy.id)], copyOf: cardName(start, input.personnelId!), ...unshuffled };
        continue;
      }
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const most = step.to.kind === 'hand' || step.to.kind === 'coreAndDiscard' ? downloadMost(step.upTo, { completed: completedMissions }) : 1;
      if (ids.length !== input.ids.length || ids.length === 0 || ids.length > most) return null;
      const byId = new Map(table.drawDeck.map((c) => [c.id, c]));
      const of = usedSkillDownloadOf(state.log, subject.kind === 'trigger' ? subject.pending : null, step.of);
      if (!ids.every((id) => byId.has(id) && downloadTakes(of, byId.get(id)!.card))) return null;
      const names = ids.map((id) => cardName(start, id));
      downloaded = ids.map((id) => byId.get(id)!);
      if (step.to.kind === 'hand' || step.to.kind === 'drawDeckTop') {
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), table);
        // On top of the draw deck (#1811): after the shuffle of its stage.
        if (step.to.kind === 'drawDeckTop') toTop = ids[0];
        record = { step: 'download', cards: names, ...(step.to.kind === 'drawDeckTop' ? { placed: 'on top of the draw deck' } : {}), ...unshuffled };
        continue;
      }
      if (step.to.kind === 'coreAndDiscard') {
        // Kreetassa (#2175): "Place one in your core and discard the other." The first pick into the core.
        const [kept, other] = ids;
        table = tableReducer(table, { type: 'move', id: kept, to: 'core' });
        if (other) table = tableReducer(table, { type: 'move', id: other, to: 'discard' });
        record = { step: 'download', cards: names, placed: 'in the core', ...(other ? { discarded: names[1] } : {}), ...unshuffled };
        continue;
      }
      if (step.to.kind === 'discard') {
        // Paxton Reese (#2284): "place him or her in his or her owner's discard pile".
        table = tableReducer(table, { type: 'move', id: ids[0], to: 'discard' });
        record = { step: 'download', cards: names, placed: 'in the discard pile', ...unshuffled };
        continue;
      }
      if (step.to.kind === 'thisAwayTeam') {
        // A mission's spend (#2098): into the away team of the mission whose spend runs, "place him or her on this planet".
        if (subject.kind !== 'spend') return null;
        const slot = subject.slot;
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'missionPile', missionIndex: slot, pile: 'awayTeam' } }), table);
        record = { step: 'download', cards: names, placed: 'into its away team', ...unshuffled };
        continue;
      }
      if (step.to.kind === 'coreOrPresent') {
        // Arctus Baran (#2264): an event into the core, any other card into the away team or crew of the trigger's card.
        const holder = subject.kind === 'trigger' && subject.pending.instance ? findInstanceAnywhere(table, subject.pending.instance.id) : null;
        const event = String(byId.get(ids[0])!.card?.type ?? '').toLowerCase() === 'event';
        const group = holder && typeof holder.zone === 'object' && (holder.zone.zone === 'crew' || holder.zone.zone === 'missionPile') ? holder.zone : null;
        if (!event && !group) return null;
        const moved = tableReducer(table, { type: 'move', id: ids[0], to: event ? 'core' : group! });
        if (moved === table) return null;
        table = moved;
        record = { step: 'download', cards: names, placed: event ? 'in the core' : `present with ${cardName(start, holder!.instance.id)}`, ...unshuffled };
        continue;
      }
      if (step.to.kind === 'onThis') {
        // NX-Prototype (#2153): placed on the trigger's own card, "download a Damage card and place it on this ship".
        const holder = subject.kind === 'trigger' ? subject.pending.instance : null;
        if (!holder || !findInstanceAnywhere(table, holder.id)) return null;
        const placed = tableReducer(table, { type: 'move', id: ids[0], to: { zone: 'on', targetId: holder.id } });
        if (placed === table) return null;
        table = placed;
        record = { step: 'download', cards: names, placed: `on ${cardName(start, holder.id)}`, ...unshuffled };
        continue;
      }
      if (subject.kind !== 'play') return null;
      const ship = downloadPlaceShipsOf(table, subject.pending, step.to).find((sh) => sh.id === input.shipId);
      if (!ship) return null;
      const cost = downloadPlayCost(step.to, printedCost(byId.get(ids[0])!.card));
      const move: Extract<TableAction, { type: 'move' }> = {
        type: 'move',
        id: ids[0],
        to: { zone: 'crew', shipId: ship.id },
        ...(cost !== null && step.to.kind === 'playAboardThis'
          ? { cost, costSource: { title: subject.pending.model.title, reason: `played aboard this ship at cost −${step.to.discount}` } }
          : {}),
        ...(cost !== null && input.ruleWarnings?.length ? { ruleWarnings: input.ruleWarnings } : {}),
      };
      const boarded = tableReducer(table, move);
      if (boarded === table) return null;
      table = boarded;
      if (cost !== null) played = move;
      record = { step: 'download', cards: names, ...(cost === null ? { placed: `aboard ${cardName(start, ship.id)}` } : {}), ...unshuffled };
      continue;
    }
    if (step.kind === 'fromDiscardToDeck') {
      // Three of Nine Tactician Drone (#2015): 0 to `upTo` cards of the discard pile, each to the draw deck, which the
      // `shuffle` after it shuffles.
      // U.S.S. Phoenix (#2197): into the hand, one of the cards that pass the test while one is there.
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const candidates = fromDiscardCandidates(table, step);
      const allowed = new Set(candidates.map((c) => c.id));
      // Elder T'Pol (#2282): each card removed from the game of the test, every one of them.
      if (step.removed ? ids.length !== candidates.length : ids.length > step.upTo) return null;
      if (ids.length !== input.ids.length || !ids.every((id) => allowed.has(id))) return null;
      if (step.to === 'hand' && !ids.length && candidates.length) return null;
      // Observation Drone (#2282): as many cards of the draw deck to the discard pile, after the pick left it.
      const deckIds = step.exchange ? [...new Set(input.deckIds ?? [])] : [];
      if (step.exchange && (deckIds.length !== ids.length || deckIds.length !== (input.deckIds?.length ?? 0) || !deckIds.every((id) => table.drawDeck.some((c) => c.id === id)))) return null;
      const fromBrig = ids.filter((id) => table.botBrig.some((c) => c.id === id));
      // Duranja (#2190): on top of the draw deck, with no shuffle after it.
      table = ids.reduce<TableState>(
        (t, id) => tableReducer(t, step.to === 'hand' ? { type: 'move', id, to: 'hand' } : step.to === 'deckTop' ? { type: 'move', id, to: 'drawDeck', position: 'top' } : { type: 'move', id, to: 'drawDeck' }),
        deckIds.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table)
      );
      record = {
        step: 'fromDiscard',
        cards: ids.map((id) => cardName(start, id)),
        ...(step.to ? { to: step.to } : {}),
        ...(step.exchange ? { fromDeck: deckIds.map((id) => cardName(start, id)) } : {}),
        // Kira Nerys (#2264): the cards taken from the bot's brig, not the discard pile.
        ...(fromBrig.length ? { fromBotBrig: fromBrig.map((id) => cardName(start, id)) } : {}),
      };
      continue;
    }
    if (step.kind === 'chooseSkill') {
      // Renewal Scroll (#1837): one skill of the card the order's cost placed on its card, kept on that card.
      if (subject.kind !== 'order' || typeof input.skill !== 'string') return null;
      if (!chooseSkillOptions(table, subject.pending.id, step).includes(input.skill)) return null;
      table = tableReducer(table, { type: 'setNamed', id: subject.pending.id, named: input.skill });
      record = { step: 'choose', skill: input.skill };
      continue;
    }
    if (step.kind === 'chooseAffiliation') {
      // Mitena Haro Planted Observer (#2025): an affiliation of `chooseAffiliationOptions`, kept on the order's card. With
      // none to pick the step takes no pick, and executing the order again ends the earlier effect.
      if (subject.kind !== 'order') return null;
      const options = chooseAffiliationOptions(table, step);
      if (options.length === 0 ? input.affiliation !== undefined : typeof input.affiliation !== 'string' || !options.includes(input.affiliation)) {
        return null;
      }
      table = tableReducer(table, { type: 'setKeptAffiliation', id: subject.pending.id, ...(input.affiliation ? { affiliation: input.affiliation } : {}) });
      record = { step: 'affiliation', card: cardName(start, subject.pending.id), ...(input.affiliation ? { affiliation: input.affiliation } : {}) };
      continue;
    }
    if (step.kind === 'chooseOne') {
      // Two of Nine Transtator Drone (#2018): the choice changes no card; the option's steps are the stages after it.
      if (subject.kind !== 'order' || !isIndex(input.option)) return null;
      const option = step.options[input.option];
      if (!option) return null;
      record = { step: 'option', option: input.option, text: option.text };
      continue;
    }
    if (step.kind === 'removeDamage') {
      // B'Elanna Torres Straightforward Engineer (#2019): one Damage card on her ship, to the discard pile, a
      // dilemma to the bottom of the dilemma pile, face up (Other Important Rules › Damage, p. 14). With no
      // candidate the step takes no pick and changes nothing: "you may take that action even if it will have no
      // effect" (Glossary › actions › Effects, p. 15). A trigger's ship (#2188) is its source: the ship of the removal
      // of damage at a headquarters, or a ship at Tellarite Cargo Lane's mission. In a bot game the dilemma pile is the
      // bot's, the owner of every dilemma on the table.
      if ((subject.kind !== 'order' && subject.kind !== 'trigger') || !Array.isArray(input.ids)) return null;
      const sourceId = subject.kind === 'order' ? subject.pending.id : subject.pending.target.source;
      const ships = removeDamageShipsOf(table, sourceId, step);
      const candidates = removeDamageCandidates(table, sourceId, step);
      if (candidates.length === 0) {
        if (input.ids.length !== 0) return null;
        record = { step: 'removeDamage', ...(ships.length === 1 ? { ship: cardName(start, ships[0].id) } : {}) };
        continue;
      }
      const card = input.ids.length === 1 ? candidates.find((c) => c.id === input.ids![0]) : undefined;
      if (!card) return null;
      const ship = ships.find((sh) => (sh.placedOn ?? []).some((c) => c.id === card.id));
      const shipName = ship ? { ship: cardName(start, ship.id) } : {};
      const dilemma = String(card.card?.type ?? '').toLowerCase() === 'dilemma';
      const next = tableReducer(table, dilemma ? { type: 'move', id: card.id, to: 'dilemmaPile', position: 'bottom' } : { type: 'move', id: card.id, to: 'discard' });
      if (next === table) return null;
      table = next;
      record = { step: 'removeDamage', card: cardName(start, card.id), ...shipName, to: dilemma ? 'dilemmaPile' : 'discard' };
      continue;
    }
    if (step.kind === 'nameCard') {
      // Data From the City of Rateg, Roger Korby (#2024): a card title, kept on the order's card, or on the played card
      // of a "when you play" effect (#1789). A dilemma, or a dilemma or an event, may be any title, as the named dilemma of a
      // `nameDilemma` cost choice; a commanded personnel must be one of `nameCardTitles`. A trigger's name is kept on its
      // source card, Sendrii System's on the mission card (#2150).
      if ((subject.kind !== 'order' && subject.kind !== 'play' && subject.kind !== 'trigger') || typeof input.name !== 'string') return null;
      const named = input.name.trim();
      if (!named) return null;
      if (step.of.kind === 'commandedPersonnel' && !nameCardTitles(table, step.of).includes(named)) return null;
      const holder = subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
      table = tableReducer(table, { type: 'setNamed', id: holder, named });
      record = { step: 'name', named };
      continue;
    }
    if (step.kind === 'killRandom') {
      // Empok Nor Deadly Salvage (#2185): the personnel the page rolled among those about to face the dilemma
      // (`faceKillCandidatesOf`), to the discard pile. With none to kill the stage kills no one.
      const candidates = faceKillCandidatesOf(table);
      const ids = Array.isArray(input.ids) ? input.ids : [];
      if (candidates.length && (ids.length !== 1 || !candidates.includes(ids[0]))) return null;
      if (candidates.length) table = tableReducer(table, { type: 'move', id: ids[0], to: 'discard' });
      if (lead) record = { step: 'killRandom', cards: candidates.length ? [cardName(start, ids[0])] : [] };
      continue;
    }
    if (step.kind === 'unrevealedDilemma') {
      // Step 3.b (#2186): the dilemma the use recorded (`dilemmaId`), while it is still the face-down top card of the
      // stack. Otherwise the stage does nothing, and its record says so.
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const id = used?.kind === 'triggerUsed' ? used.dilemmaId : undefined;
      const top = table.dilemmaStack[0];
      const attempt = table.attempt;
      if (!attempt || !top || top.id !== id || top.face !== 'down') {
        if (lead) record = { step: 'unrevealedDilemma' };
        continue;
      }
      if (step.to === 'overcome') {
        // Beneath the attempted mission, face up, as an overcome dilemma: "A dilemma being placed beneath a mission for
        // any reason is being overcome" (Glossary › dilemmas). It is never revealed, so no reveal snapshot is taken.
        const name = cardName(start, top.id);
        table = tableReducer(table, { type: 'move', id: top.id, to: { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' } });
        if (lead) record = { step: 'unrevealedDilemma', to: 'overcome', card: name, mission: missionName(start, attempt.missionIndex) };
      } else if (step.to === 'stackBottom') {
        table = { ...table, dilemmaStack: [...table.dilemmaStack.slice(1), top] };
        if (lead) record = { step: 'unrevealedDilemma', to: 'stackBottom' };
      } else {
        // The order the page rolled (`withShuffleOrders`), so the reducer rolls nothing.
        if (!Array.isArray(input.order)) return null;
        table = tableReducer(table, { type: 'shuffle', location: 'dilemmaStack', order: input.order });
        if (lead) record = { step: 'unrevealedDilemma', to: 'shuffleStack' };
      }
      continue;
    }
    if (step.kind === 'unstop') {
      // Furel Resistance Scout (#2020): from 0 to `upTo` distinct candidates (`unstopCandidates`), unstopped in one
      // `setStopped`. A pick of none is a use that unstops no one.
      // A trigger's (#2197) reads the place its use recorded; `each` takes every candidate, with no pick.
      if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
      const candidates = subject.kind === 'order' ? unstopCandidates(table, step, subject.pending.id) : triggerUnstopCandidatesOf(state, subject.pending, step);
      const picked = step.each ? candidates.map((c) => c.id) : input.ids;
      if (!Array.isArray(picked)) return null;
      const ids = [...new Set(picked)];
      const allowed = new Map(candidates.map((c) => [c.id, c]));
      const most = step.pairedWith ? step.upTo * 2 : step.each ? candidates.length : step.upTo;
      if (ids.length !== picked.length || ids.length > most || !ids.every((id) => allowed.has(id))) return null;
      if (!pairedPickFits(step, ids.map((id) => allowed.get(id)!.card))) return null;
      if (ids.length) table = tableReducer(table, { type: 'setStopped', ids, stopped: false });
      record = { step: 'unstop', cards: ids.map((id) => cardName(start, id)) };
      continue;
    }
    if (step.kind === 'destroyEvent') {
      // "Destroy an event." (#2014): one event in play to the discard pile, the cards placed on it with it. With no
      // event in play the stage takes no pick and destroys nothing.
      if (!Array.isArray(input.ids)) return null;
      const candidates = destroyEventCandidates(table, step.of?.test);
      if (step.of) {
        // Azetbur Visionary Chancellor (#2282): exactly `count` events of the test, or the stage waits.
        const ids = [...new Set(input.ids)];
        if (ids.length !== step.of.count || ids.length !== input.ids.length || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
        record = { step: 'destroy', cards: ids.map((id) => cardName(start, id)) };
        continue;
      }
      if (!candidates.length) {
        if (input.ids.length) return null;
        record = { step: 'destroy', cards: [] };
        continue;
      }
      const [id] = input.ids;
      if (input.ids.length !== 1 || !candidates.some((c) => c.id === id)) return null;
      const next = tableReducer(table, { type: 'move', id, to: 'discard' });
      if (next === table) return null;
      table = next;
      record = { step: 'destroy', cards: [cardName(start, id)] };
      continue;
    }
    if (step.kind === 'destroyThis') {
      // Sickbay (#2190): the trigger's own card, out of the core, to the discard pile with the cards on it.
      if (subject.kind !== 'trigger') return null;
      const id = subject.pending.target.source;
      const here = table.core.some((c) => c.id === id);
      if (here) table = tableReducer(table, { type: 'move', id, to: 'discard' });
      record = { step: 'destroy', cards: here ? [cardName(start, id)] : [] };
      continue;
    }
    if (step.kind === 'topOnThis') {
      // Rule of Acquisition #102, Learning Curve (#2190): the top of the draw deck, one card at a time, onto the
      // trigger's card in the core. A card no longer in the core takes none.
      if (subject.kind !== 'trigger') return null;
      const id = subject.pending.target.source;
      const placed: string[] = [];
      while (placed.length < step.count && table.drawDeck.length && table.core.some((c) => c.id === id)) {
        const top = table.drawDeck[0];
        const next = tableReducer(table, { type: 'move', id: top.id, to: { zone: 'on', targetId: id } });
        if (next === table) break;
        table = next;
        placed.push(cardName(start, top.id));
      }
      record = { step: 'topOnThis', cards: placed };
      continue;
    }
    if (step.kind === 'beneathMission') {
      // Oo-mox (#2190): the trigger's card beneath the player's mission of that card title, the first such slot.
      if (subject.kind !== 'trigger') return null;
      const id = subject.pending.target.source;
      const title = step.title.toLowerCase();
      const slot = table.missions.findIndex((m) => !!m.mission?.card && rowCardTitleOf(m.mission.card) === title);
      const moved = slot >= 0 && table.core.some((c) => c.id === id) ? tableReducer(table, { type: 'move', id, to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } }) : table;
      record = { step: 'beneath', card: cardName(start, id), ...(moved !== table ? { mission: missionName(start, slot) } : {}) };
      table = moved;
      continue;
    }
    if (step.kind === 'exchangeTop') {
      // Seven of Nine Efficient Analyst (#2023): the picked hand card on top of the draw deck, the old top card into
      // the hand. The top card is read before either move, so the picked card is not taken straight back. With an
      // empty hand or draw deck the stage takes no pick and changes nothing (Glossary › actions › Effects, p. 15).
      if (table.hand.length === 0 || table.drawDeck.length === 0) {
        if (input.handId !== undefined) return null;
        record = { step: 'exchangeTop' };
        continue;
      }
      const fromHand = table.hand.find((c) => c.id === input.handId);
      if (!fromHand) return null;
      const top = table.drawDeck[0];
      const took = tableReducer(table, { type: 'move', id: top.id, to: 'hand' });
      const put = tableReducer(took, { type: 'move', id: fromHand.id, to: 'drawDeck', position: 'top' });
      if (took === table || put === took) return null;
      table = put;
      record = { step: 'exchangeTop', card: cardName(start, fromHand.id) };
      continue;
    }
    if (step.kind === 'removeDilemma' && step.top !== undefined) {
      // Rayva Bureaucratic Ally (#2284): the top of the player's own dilemma pile, removed as below, with no input. In a
      // bot game the table's dilemma pile is the bot's, and nothing is removed.
      const top = table.opponent === 'bot' ? [] : table.dilemmaPile.slice(0, step.top);
      for (const c of top) {
        table = tableReducer(tableReducer(table, { type: 'move', id: c.id, to: 'discard' }), { type: 'setRemovedFromGame', ids: [c.id], removedFromGame: true });
      }
      record = { step: 'remove', cards: top.map((c) => cardName(start, c.id)) };
      continue;
    }
    if (step.kind === 'removeDilemma') {
      // Borg Nanoprobes (#2013): one dilemma with no card on it, to the discard pile and then flagged, as the
      // `'remove'` op of `applyResolveChange` does: a move out of the discard pile clears the flag.
      if (!Array.isArray(input.ids) || input.ids.length !== 1) return null;
      const id = input.ids[0];
      if (!removableDilemmasOf(table).some((c) => c.id === id)) return null;
      const moved = tableReducer(table, { type: 'move', id, to: 'discard' });
      if (moved === table) return null;
      table = tableReducer(moved, { type: 'setRemovedFromGame', ids: [id], removedFromGame: true });
      record = { step: 'remove', removed: cardName(start, id) };
      continue;
    }
    if (step.kind === 'placeShip') {
      // Geordi La Forge Battleship Engineer (#2021): the ship the cost recorded, with its crew, to the ship row of a
      // mission of `placeShipMissionsOf`. A placement is no move, so the ship's used Range stays as it was. With no
      // ship or no mission, the stage takes no mission and places nothing.
      if (subject.kind !== 'order') return null;
      const shipId = subject.pending.ship;
      const missions = placeShipMissionsOf(table, step, shipId);
      if (!missions.length || !shipId) {
        if (input.missionIndex !== undefined) return null;
        record = { step: 'place' };
        continue;
      }
      const missionIndex = input.missionIndex;
      if (missionIndex === undefined || !missions.includes(missionIndex)) return null;
      const moved = tableReducer(table, { type: 'move', id: shipId, to: { zone: 'shipRow', missionIndex } });
      if (moved === table) return null;
      const placed: TableState = { ...moved };
      if (table.rangeUsed) placed.rangeUsed = table.rangeUsed;
      else delete placed.rangeUsed;
      table = placed;
      record = { step: 'place', ship: cardName(start, shipId), mission: cardName(start, table.missions[missionIndex].mission!.id) };
      continue;
    }
    if (step.kind === 'takeNamedDilemmas') {
      // Krim Thoughtful Tactician (#2026): a dilemma title, each copy of it in the bot's dilemma pile
      // beneath a completed mission (the player's pick when more than one), then the pile shuffled face down in the
      // order the action carries. With no completed mission no copy moves, and the pile is still shuffled.
      if (subject.kind !== 'order' || typeof input.name !== 'string') return null;
      const named = input.name.trim();
      // Any title is a name, as for `nameCard`'s dilemma: one with no copy in the pile takes none.
      if (!named) return null;
      const missions = completedMissionSlots(table);
      const missionIndex = missions.length === 1 && input.missionIndex === undefined ? missions[0] : input.missionIndex;
      if (missions.length ? missionIndex === undefined || !missions.includes(missionIndex) : input.missionIndex !== undefined) return null;
      const copies = missionIndex === undefined ? [] : namedDilemmaCopies(table, named);
      table = copies.reduce<TableState>(
        (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: missionIndex!, pile: 'underMission' } }),
        table,
      );
      table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
      record = {
        step: 'takeDilemmas',
        named,
        cards: copies.map((c) => cardName(start, c.id)),
        ...(copies.length ? { mission: cardName(start, table.missions[missionIndex!].mission!.id) } : {}),
      };
      continue;
    }
    if (step.kind === 'revealRemoveDilemmas') {
      // Joachim Sensible Challenger (#2026): the reveal of `revealedDilemmasOf`, the matches removed from the game as
      // `removeDilemma` removes one, and the pile shuffled face down in the order the action carries.
      if (subject.kind !== 'order') return null;
      const { revealed, removed } = revealedDilemmasOf(table);
      for (const c of removed) {
        table = tableReducer(tableReducer(table, { type: 'move', id: c.id, to: 'discard' }), { type: 'setRemovedFromGame', ids: [c.id], removedFromGame: true });
      }
      table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
      record = { step: 'revealDilemmas', cards: revealed.map((c) => cardName(start, c.id)), removed: removed.map((c) => cardName(start, c.id)) };
      continue;
    }
    if (step.kind === 'flipMission') {
      // Meridian, Neutral Sector (#2189): the trigger's source is the mission card of its slot, turned over by the same
      // table change as the table's flip of a mission, so the stage is one entry and one undo.
      if (subject.kind !== 'trigger') return null;
      const slot = table.missions.findIndex((m) => m.mission?.id === subject.pending.target.source);
      if (slot < 0) return null;
      table = tableReducer(table, { type: 'flipMission', id: subject.pending.target.source });
      record = { step: 'flipMission', mission: missionName(table, slot), flipped: !!table.missions[slot].mission?.flipped };
      continue;
    }
    if (step.kind === 'stopUsers') {
      // Hostile Takeover (#2263): the users of the completion's cover, as the use recorded them, each one still on the
      // table and unstopped. An entry from before the cover records none, and the step stops no one.
      const users = eventUsersOf(state, subject);
      const ids = users.filter((id) => {
        const found = findInstanceAnywhere(table, id)?.instance;
        return !!found && found.card?.type === 'personnel' && !found.stopped;
      });
      if (ids.length) table = tableReducer(table, { type: 'setStopped', ids, stopped: true });
      record = { step: 'stopUsers', cards: ids.map((id) => cardName(start, id)) };
      continue;
    }
    if (step.kind === 'fromBotBrig') {
      // Akritirian Detention Facility (#2283): one of the bot's brig, the longest held first, for each user of the cover,
      // aboard the ship of the first user aboard one at the completed mission, the trigger's own mission card, else the
      // player's first ship there.
      if (subject.kind !== 'trigger') return null;
      const slot = table.missions.find((m) => m.mission?.id === subject.pending.target.source);
      const users = eventUsersOf(state, subject);
      const ship = slot?.ships.find((sh) => users.some((id) => sh.crew?.some((c) => c.id === id))) ?? slot?.ships[0];
      const taken: string[] = [];
      if (ship && table.opponent === 'bot') {
        for (const prisoner of table.botBrig.slice(0, users.length)) {
          const next = tableReducer(table, { type: 'move', id: prisoner.id, to: { zone: 'crew', shipId: ship.id } });
          if (next === table) break;
          table = next;
          taken.push(cardName(start, prisoner.id));
        }
      }
      record = { step: 'fromBotBrig', cards: taken, ...(ship && taken.length ? { ship: cardName(start, ship.id) } : {}) };
      continue;
    }
    if (step.kind === 'score') {
      // Risa Shore Leave (#2262): the points for each different species of the cover's users, as the use recorded them.
      const users = step.perUserSpecies ? eventUsersOf(state, subject) : [];
      const species = new Set(
        users.map((id) => String(findInstanceAnywhere(start, id)?.instance.card?.species ?? '').trim().toLowerCase()).filter(Boolean)
      );
      const delta = step.perUserSpecies ? step.points * species.size : step.points;
      const next = tableReducer(table, { type: 'adjustScore', delta });
      record = { step: 'score', points: next.score - table.score };
      table = next;
      continue;
    }
    if (step.kind === 'exchange') {
      // Vidiian Organ Bank (#1765): a personnel of the hand and one the player commands, unstopped, never the brig
      // (`exchangeCandidatesOf`). The table's goes to the hand (The Crossing's, #1826, to the discard pile), the
      // hand's to the end of the away team or crew the other left. No move is charged.
      const { hand, groups } = exchangeCandidatesOf(table, step.affiliation);
      const group = groups.find((g) => g.cards.some((c) => c.id === input.tableId));
      const fromHand = hand.find((c) => c.id === input.handId);
      const onTable = group?.cards.find((c) => c.id === input.tableId);
      if (!group || !fromHand || !onTable || !exchangeMatches(fromHand, onTable.card, step.affiliation)) return null;
      const replaced = step.replacedTo === 'discard';
      const to: MoveTarget = group.key.startsWith('crew-')
        ? { zone: 'crew', shipId: group.key.slice('crew-'.length) }
        : { zone: 'missionPile', missionIndex: Number(group.key.slice('awayTeam-'.length)), pile: 'awayTeam' };
      const left = tableReducer(table, { type: 'move', id: input.tableId!, to: replaced ? 'discard' : 'hand' });
      const joined = tableReducer(left, { type: 'move', id: input.handId!, to });
      if (left === table || joined === left) return null;
      table = joined;
      record = { step: 'exchange', fromHand: cardName(start, input.handId!), fromTable: cardName(start, input.tableId!), ...(replaced ? { replaced: true as const } : {}) };
      continue;
    }
  }
  if (toTop) table = tableReducer(table, { type: 'move', id: toTop, to: 'drawDeck', position: 'top' });
  if (!record) return null;
  const shuffledTail = record.step === 'download' ? {} : tail.shuffled ? { shuffled: true } : {};
  return { table, record: {
      ...record,
      ...(tail.drew !== undefined ? { drew: tail.drew } : {}),
      ...(tail.discardedTop !== undefined ? { discardedTop: tail.discardedTop } : {}),
      ...(tail.drawChange !== undefined ? { drawChange: tail.drawChange } : {}),
      ...(tail.spendChange !== undefined ? { spendChange: tail.spendChange } : {}),
      ...(tail.dilemmaPileShuffled ? { dilemmaPileShuffled: true as const } : {}),
      ...shuffledTail,
    }, ...(played ? { played } : {}) };
}
