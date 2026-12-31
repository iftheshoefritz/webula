// The place of the cards at one mission (`atOneMission`, #2623, #3231): Invasive Transporters' cards at a mission aboard
// a ship there, and Robin Lefler Mission Specialist's beam (#3056), of the game half of `place`
// (`game/instructions/place/`): its run and its prompt. It writes `atHeadquarters` (`hand.ts`) and owns no record.

import { cardDisplayName } from '../../../../../../lib/cardCount';
import { type AtOneMissionOf, downloadTakes, type PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { missionOfCard } from '../../../orders';
import type { CardInstance, TableState } from '../../../tableReducer';
import { moveCards } from '../../move';
import { cardName, missionName } from '../../record/entryFor';
import type { PromptContext } from '../stage';
import type { PlaceArgs, PlaceRan } from './run';

/**
 * Where an `atOneMission` place may put its cards (#2623, Invasive Transporters): each ship of the player's, by slot, and
 * with a destination that beams down (`orDown`, #3056) each planet or headquarters mission with no `ship`, each with a
 * card at its mission that the place may take (`atOneMissionCandidates`). With `here` (#3056), only the mission the card
 * `sourceId` is at.
 */
export const atOneMissionShips = (
  table: TableState,
  of: AtOneMissionOf,
  to?: PlaceInstruction['to'],
  sourceId?: string,
): { missionIndex: number; ship?: CardInstance }[] => {
  const here = of.here ? (sourceId === undefined ? undefined : missionOfCard(table, sourceId)) : null;
  const down = to?.kind === 'aboardShipThere' && !!to.orDown;
  return table.missions.flatMap((slot, missionIndex) =>
    here !== null && here !== missionIndex
      ? []
      : [
          ...slot.ships.map((ship): { missionIndex: number; ship?: CardInstance } => ({ missionIndex, ship })),
          ...(down && beamsDownTo(slot) ? [{ missionIndex }] : []),
        ].filter((t) => atOneMissionCandidates(table, of, missionIndex, t.ship?.id).length > 0),
  );
};

/** Whether a slot's mission is one a beam may put cards down on (#3056): a planet or headquarters mission. */
const beamsDownTo = (slot: TableState['missions'][number]): boolean => {
  const card = slot.mission?.card;
  const type = String(card?.missiontype ?? card?.mission ?? '').toLowerCase();
  return type === 'p' || type === 'h';
};

/**
 * The cards an `atOneMission` place may put aboard the ship `shipId` at the slot `missionIndex` (#2623): those of the
 * slot's away team and of the crews of its other ships that pass the test, personnel and equipment, stopped or not, or
 * with `stopped` (#3056) stopped only. None when the ship is not at that slot. With no `shipId`, a beam down (#3056):
 * the crews of the slot's ships, none at a space mission.
 */
export function atOneMissionCandidates(
  table: TableState,
  of: AtOneMissionOf,
  missionIndex: number,
  shipId: string | undefined,
): CardInstance[] {
  const slot = table.missions[missionIndex];
  if (!slot) return [];
  if (shipId === undefined ? !beamsDownTo(slot) : !slot.ships.some((s) => s.id === shipId)) return [];
  const there = [...(shipId === undefined ? [] : slot.awayTeam), ...slot.ships.filter((s) => s.id !== shipId).flatMap((s) => s.crew ?? [])];
  return there.filter((c) => downloadTakes({ test: of.test }, c.card) && (!of.stopped || !!c.stopped));
}

/**
 * A place of the cards at one mission aboard a ship there (`atOneMission`, #2623): the table after it and its record
 * (`runPlace`), or null for another pair.
 */
export function runAtOneMissionPlace(args: PlaceArgs): PlaceRan | null {
  const { table, source, step, pick, pair } = args;
  if (pair === 'atOneMission>aboardShipThere' && step.of.kind === 'atOneMission') {
    // Invasive Transporters, Dimensional Shifting (#2623): the cards the player picks at one mission, any number of
    // them, aboard the ship the player picks there (`at`). A place, so no Range is used and no cost paid (Glossary › play
    // and place, p. 18). With no such ship, or none picked, nothing moves.
    // Robin Lefler Mission Specialist (#3056): the verb beam, the stopped personnel at the order's mission aboard a ship
    // there, or down to the mission with no ship picked (`orDown`).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const { missionIndex, shipId } = pick.at ?? {};
    const none = { table, record: { step: 'atHeadquarters' as const, cards: [], from: 'play' as const } };
    const targets = atOneMissionShips(table, step.of, step.to, source);
    if (!targets.length) return missionIndex === undefined && !pick.ids.length ? none : null;
    if (typeof missionIndex !== 'number' || (shipId !== undefined && typeof shipId !== 'string')) return null;
    if (!targets.some((t) => t.missionIndex === missionIndex && t.ship?.id === shipId)) return null;
    const candidates = atOneMissionCandidates(table, step.of, missionIndex, shipId);
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
    const moved = ids.length
      ? moveCards(table, ids as string[], {
          to: shipId === undefined ? { zone: 'missionPile', missionIndex, pile: 'awayTeam' } : { zone: 'crew', shipId },
        })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: (ids as string[]).map((id) => cardName(table, id)),
        from: 'play',
        ...(shipId === undefined ? {} : { ship: cardName(table, shipId) }),
        mission: missionName(table, missionIndex),
      },
    };
  }
  return null;
}

/** The prompt of a place of the cards at one mission (#2623), or a beam (#3056). */
export function atOneMissionPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, send, pendingOrder, optionPick, setOptionPick } = ctx;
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
  return undefined;
}
