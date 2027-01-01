// The place of the card itself and of the top of the draw deck (#3231): the ability's own card (`thisCard`, #2190,
// #2697), the top cards of the draw deck (`drawDeckTop`, #2317), and the cards the draw before set aside (`setAside`,
// #2569), of the game half of `place` (`game/instructions/place/`): their run, their prompt and the records they own.
// A place of the set-aside cards runs in `runPlaceStage` (`run.ts`), onto the top of the draw deck
// (`placeOnDrawDeckTop`).

import type { PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { cardsText } from '../../../logWords';
import type { TableState } from '../../../tableReducer';
import { resolvingTopRecord } from '../../effectInProgress';
import { moveCards } from '../../move';
import { titledMissionOf, withJoinedFacing } from '../../placeTo';
import { isNames } from '../../record/entries';
import { cardName, missionName } from '../../record/entryFor';
import { finishResolving } from '../../resolve';
import type { PromptContext, RecordSpec } from '../stage';
import { missionPickPrompt } from './missionPick';
import type { PlaceArgs, PlaceRan } from './run';
import { attemptGroupZone } from './source';

/**
 * The cards `ids` onto the top of the draw deck in that order, the first on top (#2569): each moved to the top in turn,
 * the last first. Null when a move does not happen.
 */
export function placeOnDrawDeckTop(table: TableState, ids: readonly string[]): TableState | null {
  let next: TableState | null = table;
  for (const id of [...ids].reverse()) {
    next = next && moveCards(next, [id], { to: 'drawDeck', position: 'top' });
    if (!next) return null;
  }
  return next;
}

/**
 * A place of the ability's own card (`thisCard`) or of the top of the draw deck (`drawDeckTop`, #2317): the table after
 * it and its record (`runPlace`), or null for another pair.
 */
export function runDeckTopPlace(args: PlaceArgs): PlaceRan | null {
  const { table, used, source, step, pair } = args;
  if (pair === 'thisCard>beneathMission' && step.to.kind === 'beneathMission' && 'title' in step.to) {
    // Oo-mox: the trigger's card, while in the core, beneath the first slot of the player's mission of that title.
    if (source === undefined) return null;
    const slot = titledMissionOf(table, step.to.title);
    const moved =
      slot >= 0 && table.core.some((c) => c.id === source)
        ? moveCards(table, [source], { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } })
        : null;
    return {
      table: moved ?? table,
      record: { step: 'beneath', card: cardName(table, source), ...(moved ? { mission: missionName(table, slot) } : {}) },
    };
  }
  if (pair === 'thisCard>beneathEventMission') {
    // (#3267) The trigger's card, while it lies on the mission of the trigger's event (the mission card's `placedOn`), beneath that
    // mission: a dilemma placed on the mission is overcome there as it is completed. "A dilemma being placed beneath a
    // mission for any reason is being overcome" (Glossary › dilemmas, p. 17). Gone from there, it stays.
    if (source === undefined) return null;
    const slot = used?.kind === 'triggerUsed' ? used.eventMission : undefined;
    const moved =
      slot !== undefined && table.missions[slot]?.mission?.placedOn?.some((c) => c.id === source)
        ? moveCards(table, [source], { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' }, face: 'up' })
        : null;
    return {
      table: moved ?? table,
      record: {
        step: 'dilemmasBeneath',
        cards: moved ? [cardName(table, source)] : [],
        ...(moved ? { mission: missionName(table, slot!) } : {}),
      },
    };
  }
  if (pair === 'thisCard>drawDeck') {
    // Historical Monitor (#2697): "shuffle this interrupt into your deck", the interrupt the order played. It leaves the
    // resolving zone for the discard pile ("which you destroy (place in your discard pile) after you play it", Types of
    // Cards › Interrupt, p. 5), then goes into the draw deck, which the row's `shuffle` after it shuffles. Gone from
    // both, or removed from the game, it stays.
    if (source === undefined) return null;
    const left = table.resolving.some((c) => c.id === source) ? finishResolving(table, source, false) : table;
    const here = left.discard.some((c) => c.id === source && !c.removedFromGame);
    const moved = here ? moveCards(left, [source], { to: 'drawDeck' }) : left;
    if (!moved) return null;
    return { table: moved, record: { step: 'fromDiscard', cards: here ? [cardName(table, source)] : [] } };
  }
  if (pair === 'drawDeckTop>drawDeckBottom' && step.of.kind === 'drawDeckTop') {
    // Vendetta (#2554): the top of the draw deck to its bottom, as the draw deck holds; the record counts them, as a place
    // of the hand on the bottom does.
    const ids = table.drawDeck.slice(0, step.of.count).map((c) => c.id);
    const moved = ids.length ? moveCards(table, ids, { to: 'drawDeck', position: 'bottom' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'bottom', count: ids.length } };
  }
  if (pair === 'drawDeckTop>onThis' && step.of.kind === 'drawDeckTop') {
    // Rule of Acquisition #102, Learning Curve: the top of the draw deck, one card at a time, onto the trigger's card in
    // the core. A card no longer in the core takes none; a short draw deck places what it holds.
    if (source === undefined) return null;
    let next = table;
    const placed: string[] = [];
    while (placed.length < step.of.count && next.drawDeck.length && next.core.some((c) => c.id === source)) {
      const top = next.drawDeck[0];
      const moved = moveCards(next, [top.id], { to: { zone: 'on', targetId: source } });
      if (!moved) break;
      next = moved;
      placed.push(cardName(table, top.id));
    }
    return { table: next, record: { step: 'topOnThis', cards: placed } };
  }
  if (pair === 'drawDeckTop>beneathMission' && step.of.kind === 'drawDeckTop' && step.to.kind === 'beneathMission' && 'title' in step.to) {
    // Kol (#2909): "place the top card of your deck beneath your {Ferenginar}", the top `count` cards beneath the first
    // slot of the player's mission of that card title, as Oo-mox's place. With no such mission, or an empty draw deck,
    // nothing moves (Glossary › actions › Effects, p. 15).
    const slot = titledMissionOf(table, step.to.title);
    const ids = slot >= 0 ? table.drawDeck.slice(0, step.of.count).map((c) => c.id) : [];
    const moved = ids.length ? moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } }) : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'cardsBeneath',
        cards: ids.map((id) => cardName(table, id)),
        ...(slot >= 0 ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'thisCard>joinsAttempt') {
    // Jeremiah Hayes Diligent Major (#2982): the trigger's own personnel, in an away team or a crew at another mission,
    // into the attempting group, so he joins the attempt in progress. With no attempt, or the card in no other group,
    // nothing moves. The record names the mission he left.
    if (source === undefined) return null;
    const zone = attemptGroupZone(table);
    const from = table.missions.findIndex(
      (m) => m.awayTeam.some((c) => c.id === source) || m.ships.some((s) => s.crew?.some((c) => c.id === source)),
    );
    const here = !!zone && from >= 0 && from !== table.attempt?.missionIndex;
    const moved = here ? moveCards(table, [source], { to: zone! }) : table;
    if (!moved) return null;
    return {
      table: here ? withJoinedFacing(moved, [source]) : moved,
      record: {
        step: 'fromDiscard',
        cards: here ? [cardName(table, source)] : [],
        to: 'attempt',
        fromMission: from >= 0 ? missionName(table, from) : '',
      },
    };
  }
  return null;
}

/** The prompt of a place of the card itself, of the top of the draw deck, or of the cards set aside. */
export function deckTopPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, send } = ctx;
  const picked = missionPickPrompt(step, ctx);
  if (picked) return picked;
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
  return undefined;
}

/** The records of a place of the card itself or of the top of the draw deck (#2190, #2317). */
export type DeckTopRecord =
  // The event a `beneathMission` instruction placed beneath a mission (#2190, Oo-mox); no `mission` when none was there.
  | { step: 'beneath'; card: string; mission?: string }
  // The cards a place of the top of the draw deck (#2190, #2317) put on the trigger's card, top first.
  | { step: 'topOnThis'; cards: string[] };

type DeckTopSpecs = { [N in DeckTopRecord['step']]: RecordSpec<Extract<DeckTopRecord, { step: N }>> };

// `beneath` is written by a place of the overcome dilemma beneath a picked mission too (#2491), and owned here once.
export const deckTopRecords: DeckTopSpecs = {
  beneath: {
    isValid: (s) =>
      typeof s.card === 'string' && s.card !== '' && (s.mission === undefined || (typeof s.mission === 'string' && s.mission !== '')),
    clauses: (s) => [
      s.mission
        ? `placed ${s.card} beneath ${s.mission}`
        : `kept ${s.card} where it was, with no mission of that title to place it beneath`,
    ],
  },
  topOnThis: {
    isValid: (s) => isNames(s.cards),
    clauses: (s) => [
      s.cards.length ? `placed ${cardsText(s.cards)} from the top of the draw deck on this card` : 'placed no card from the draw deck',
    ],
  },
};
