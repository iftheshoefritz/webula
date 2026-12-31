// The place of dilemmas (#3231): the overcome dilemma (`overcomeDilemma`, #2166, #2491), the top of the dilemma pile
// (`dilemmaPileTop`, #2644, #2734), the unchosen dilemmas (`unchosenDilemmas`, #2317), and the cards the stage's reveal
// revealed (`revealedThisWay`, #2548), of the game half of `place` (`game/instructions/place/`): their run, their prompt
// and the records they own. The overcome dilemma beneath a picked mission writes `beneath` (`deckTop.ts`), and a place
// of the cards revealed this way adds to the reveal's record (`runPlaceStage`).

import type { PlaceInstruction, RevealedThisWayOf } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { cardsText } from '../../../logWords';
import type { CardInstance, TableState } from '../../../tableReducer';
import { moveCards } from '../../move';
import { unchosenCandidatesOf } from '../../pending';
import { revealedBeneathCandidates, titledMissionOf } from '../../placeTo';
import { isNames } from '../../record/entries';
import { cardName, missionName } from '../../record/entryFor';
import type { PromptContext, RecordSpec } from '../stage';
import { missionPickPrompt } from './missionPick';
import type { PlaceArgs, PlaceRan } from './run';

/**
 * Field Studies (#2548): "Place face up beneath that mission any dilemmas that could be faced there." The cards
 * revealed this way that `of` takes (`revealedBeneathCandidates`), here those that could be faced at the mission the
 * player picks among `missions` (`placeBeneathMissionsOf`), the first by default, move beneath it; the rest stay on the
 * dilemma pile, in the order they were. With no mission, none moves. Null when the pick is no candidate. The reveal's
 * record names the cards and the mission.
 */
export function placeRevealedBeneath(
  table: TableState,
  revealed: CardInstance[],
  missions: number[],
  missionIndex: unknown,
  of: RevealedThisWayOf,
): { table: TableState; cards: string[]; mission?: string } | null {
  if (missionIndex !== undefined && (typeof missionIndex !== 'number' || !missions.includes(missionIndex))) return null;
  const slot = missionIndex ?? missions[0];
  const cards = revealedBeneathCandidates(table, revealed, slot, of);
  if (slot === undefined) return { table, cards: [] };
  const moved = cards.length
    ? moveCards(
        table,
        cards.map((c) => c.id),
        { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' }, face: 'up' },
      )
    : table;
  if (!moved) return null;
  return { table: moved, cards: cards.map((c) => cardName(table, c.id)), mission: missionName(table, slot) };
}

/**
 * A place of dilemmas: the overcome dilemma (#2166, #2491), the top of the dilemma pile (#2644, #2734) or the unchosen
 * dilemmas (#2317): the table after it and its record (`runPlace`), or null for another pair.
 */
export function runDilemmasPlace(args: PlaceArgs): PlaceRan | null {
  const { table, used, source, step, pick, pair } = args;
  if (pair === 'overcomeDilemma>dilemmaPileBottom') {
    // Shran In Archer's Debt: the dilemma the trigger's event named, while it is beneath a mission. Elsewhere it stays.
    const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
    const slot = id === undefined ? -1 : table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));
    const moved = slot >= 0 ? moveCards(table, [id!], { to: 'dilemmaPile', position: 'bottom' }) : null;
    return {
      table: moved ?? table,
      record: { step: 'overcomeToPile', ...(moved ? { card: cardName(table, id!), mission: missionName(table, slot) } : {}) },
    };
  }
  if (pair === 'overcomeDilemma>beneathMission') {
    // Playing by the Rules (#2491): the dilemma the trigger's event named, while it is the face-up top card of the
    // stack, beneath the picked mission instead of its return to the dilemma pile. Its Resolve ends there, so its
    // snapshot is resolved and the press moves it no more. With no dilemma or no mission it stays, and returns.
    if (!pick || !('beneath' in pick)) return null;
    const { beneath, missionIndex } = pick;
    const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
    const top = table.dilemmaStack[0];
    if (id === undefined) return null;
    if (top?.id !== id || top.face !== 'up' || !beneath.length)
      return missionIndex === undefined ? { table, record: { step: 'beneath', card: cardName(table, id) } } : null;
    if (typeof missionIndex !== 'number' || !beneath.includes(missionIndex)) return null;
    const moved = moveCards(table, [id], { to: { zone: 'missionPile', missionIndex, pile: 'underMission' } });
    if (!moved) return null;
    const attempt = moved.attempt;
    const snapshot = attempt?.revealSnapshot;
    const placed =
      attempt && snapshot?.dilemmaId === id && !snapshot.resolved
        ? { ...moved, attempt: { ...attempt, revealSnapshot: { ...snapshot, resolved: true as const } } }
        : moved;
    return { table: placed, record: { step: 'beneath', card: cardName(table, id), mission: missionName(table, missionIndex) } };
  }
  if (pair === 'dilemmaPileTop>beneathEventMission' && step.of.kind === 'dilemmaPileTop') {
    // A British Tar (#2644): the top of the dilemma pile, face up, beneath the mission of the trigger's event, as the use
    // recorded it, turned face up. A short pile places what it holds; with no mission there, none.
    const slot = used?.kind === 'triggerUsed' ? used.eventMission : undefined;
    const ids = slot !== undefined && table.missions[slot]?.mission ? table.dilemmaPile.slice(0, step.of.count).map((c) => c.id) : [];
    const moved = ids.length
      ? moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot!, pile: 'underMission' }, face: 'up' })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'dilemmasBeneath',
        cards: ids.map((id) => cardName(table, id)),
        ...(ids.length ? { mission: missionName(table, slot!) } : {}),
      },
    };
  }
  if (
    pair === 'dilemmaPileTop>beneathMission' &&
    step.of.kind === 'dilemmaPileTop' &&
    step.to.kind === 'beneathMission' &&
    'title' in step.to
  ) {
    // (#2839) "place the top card of the opponent on your left's dilemma pile beneath this mission": the top `count` cards,
    // face up, beneath the first slot of the player's mission of that card title, with no pick, as Kol's place of the draw
    // deck. A placed dilemma is overcome (Glossary › dilemmas, p. 17). With no such mission, or an empty pile, nothing
    // moves (Glossary › actions › Effects, p. 15).
    const slot = titledMissionOf(table, step.to.title);
    const ids = slot >= 0 ? table.dilemmaPile.slice(0, step.of.count).map((c) => c.id) : [];
    const moved = ids.length
      ? moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' }, face: 'up' })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'dilemmasBeneath',
        cards: ids.map((id) => cardName(table, id)),
        ...(ids.length ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'dilemmaPileTop>beneathMission' && step.of.kind === 'dilemmaPileTop') {
    // Ja'chuq (#2734): the top of the dilemma pile, face up, beneath the mission the player picks. "A dilemma being placed
    // beneath a mission for any reason is being overcome" (Glossary › dilemmas, p. 17). An empty pile places none, and
    // needs no mission (Glossary › actions › Effects, p. 15).
    if (!pick || !('beneath' in pick)) return null;
    const { beneath, missionIndex } = pick;
    const ids = table.dilemmaPile.slice(0, step.of.count).map((c) => c.id);
    if (!ids.length || !beneath.length)
      return missionIndex === undefined ? { table, record: { step: 'dilemmasBeneath', cards: [] } } : null;
    if (typeof missionIndex !== 'number' || !beneath.includes(missionIndex)) return null;
    const moved = moveCards(table, ids, { to: { zone: 'missionPile', missionIndex, pile: 'underMission' }, face: 'up' });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'dilemmasBeneath', cards: ids.map((id) => cardName(table, id)), mission: missionName(table, missionIndex) },
    };
  }
  if (pair === 'unchosenDilemmas>onThis' && step.of.kind === 'unchosenDilemmas') {
    // Storage Compartment, Heightened Perception: the picked unchosen dilemmas, from the dilemma pile onto the trigger's
    // card, which must still be in the core. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const max = step.of.upTo === 'any' ? pick.candidates.length : step.of.upTo;
    if (ids.length !== pick.ids.length || ids.length > max || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const picked = ids as string[];
    if (!picked.length) return { table, record: { step: 'unchosenOnThis', cards: [] } };
    if (source === undefined || !table.core.some((c) => c.id === source)) return null;
    const moved = moveCards(table, picked, { to: { zone: 'on', targetId: source } });
    if (!moved) return null;
    return { table: moved, record: { step: 'unchosenOnThis', cards: picked.map((id) => cardName(table, id)) } };
  }
  return null;
}

/** The prompt of a place of dilemmas: the unchosen dilemmas the player picks (#2317). */
export function dilemmasPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const { game, send, pendingTrigger } = ctx;
  const picked = missionPickPrompt(step, ctx);
  if (picked) return picked;
  // The verb place of the player's pick (#2317): Storage Compartment, Heightened Perception (#2177), the event's
  // unchosen dilemmas still on the pile, the panel's words the selector's. Every other place needs no input.
  const of = step.of;
  if (of.kind !== 'unchosenDilemmas' || !pendingTrigger) return undefined;
  const cards = unchosenCandidatesOf(game, pendingTrigger);
  const count = of.upTo === 'any' ? cards.length : of.upTo;
  const task = of.upTo === 'any' ? `Place any ${of.testText} on this event` : `Place up to ${of.upTo} ${of.testText} on this event`;
  return { step: 'orderCost', task, action: 'Place', count, upTo: true, cards, onPay: (ids) => send({ ids }) };
}

/** The records of a place of dilemmas (#2166, #2177, #2644). */
export type DilemmasRecord =
  // The top cards of the dilemma pile a place put beneath the event's mission (#2644, A British Tar), by name; no
  // `mission` when none was placed.
  | { step: 'dilemmasBeneath'; cards: string[]; mission?: string }
  // The overcome dilemma a trigger's event named (#2166, Shran In Archer's Debt), by name, and the mission it left
  // for the bottom of the dilemma pile; neither when it was no longer beneath a mission.
  | { step: 'overcomeToPile'; card?: string; mission?: string }
  // The unchosen dilemmas a place (`unchosenOnThis`, #2317) put on the trigger's card (#2177), by name, none for a pick of 0.
  | { step: 'unchosenOnThis'; cards: string[] };

type DilemmasSpecs = { [N in DilemmasRecord['step']]: RecordSpec<Extract<DilemmasRecord, { step: N }>> };

export const dilemmasRecords: DilemmasSpecs = {
  dilemmasBeneath: {
    isValid: (s) => isNames(s.cards) && (s.mission === undefined || (typeof s.mission === 'string' && s.mission !== '')),
    // A British Tar (#2644): "placed Invented Dilemma and Other Dilemma beneath Moab IV".
    clauses: (s) => [
      s.mission && s.cards.length ? `placed ${cardsText(s.cards)} beneath ${s.mission}` : 'placed no dilemma beneath that mission',
    ],
  },
  overcomeToPile: {
    isValid: (s) => (s.card === undefined ? s.mission === undefined : typeof s.card === 'string' && typeof s.mission === 'string'),
    // "placed Command Decisions from beneath Bilana System on the bottom of the dilemma pile, face up"
    clauses: (s) => [
      s.card ? `placed ${s.card} from beneath ${s.mission} on the bottom of the dilemma pile, face up` : 'found no overcome dilemma',
    ],
  },
  unchosenOnThis: {
    isValid: (s) => isNames(s.cards),
    clauses: (s) => [
      s.cards.length ? `placed ${cardsText(s.cards)} on this event instead of beneath the dilemma pile` : 'placed no dilemma on this event',
    ],
  },
};
