// The data half of the play family (#3296, batch 3 of #3184): the shapes and the specs of `played` and `aboutToPlay`,
// and the filters of the "When you play …" rows (#1904). The game half, the readers of the log, is
// `src/app/decks/practice/game/events/play.ts`. A new filter changes this file and the card definition that uses it; a
// new fact on an event changes this file's shape and the game half's reader.
//
// - `played`: a play of the player's: the card, its lowercased type, the traits a standing rule tests (absent in an
//   entry from before #1703), and where it landed. An interrupt's play gives it too (#2520), in the resolving zone,
//   whether it is played by an order, as a response from the hand or as an attempt ability: "Interrupts have no cost."
//   (Types of Cards › Interrupt, p. 5);
// - `aboutToPlay` (#2057): the play of a card that enters play (a personnel, a ship, an equipment, an event that plays in
//   the core or on a card), pending (`TableState.heldPlay`): its cost is paid (step 4) and the card is not in play yet.
//   It carries what `played` carries, the place the player dropped it on, so one filter reads both. The prevents of
//   steps 5–6 answer it; Skip or Pass then lands the card (step 7), and its `played` event follows (steps 8–9). Only a
//   play that a row of this kind answers is held, so with none every play lands at once, as before.
//
// The rows are in the card definitions (`src/lib/cards/`); the filters name no card.

import type { CostTurnPlay } from '../../costModels/model';
import { personnel, type TableView, type ViewTableCard } from '../../tableView';
import type { GameEventCard, GameEventOf, PlayedPlace } from '../model';
import type { EventSpec } from './contract';

/** What a play and a pending play carry, the same fields, so one filter reads both. */
interface PlayBody {
  card: GameEventCard;
  type: string;
  traits?: CostTurnPlay;
  place: PlayedPlace;
  missionIndex?: number;
  shipId?: string;
}

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface PlayEventBodyOf {
  played: PlayBody & {
    kind: 'played';
    // `attempt` (#2950): the attempt in progress at the play, as a stop's (#2643), so a row hears a play "if this
    // personnel is attempting a mission" (K'rad). Absent outside an attempt.
    attempt?: { missionIndex: number; shipId?: string };
  };
  aboutToPlay: PlayBody & { kind: 'aboutToPlay' };
}

type PlayKind = keyof PlayEventBodyOf;

const atMission = (e: { missionIndex?: number }): number | undefined => e.missionIndex;

/**
 * Their specs: the step of a play (Glossary › playing a card, step 8, p. 18) and of its prevents, the played card, and
 * its slot. A row that acts on the personnel its use names hears the played card as its one subject (#2950, Eleven of
 * Eighteen's "that interrupt"); a pending play has none.
 */
export const playSpecs: { [K in PlayKind]: EventSpec<GameEventOf<K>> } = {
  played: {
    step: 'play.played',
    subjects: (e) => [e.card],
    missionIndex: atMission,
    perSubject: (e) => (e.card.id ? [{ id: e.card.id, event: e }] : []),
  },
  aboutToPlay: { step: 'play.prevent', subjects: (e) => [e.card], missionIndex: atMission },
};

/**
 * The played personnel as the table holds it now, by its instance id, or null when it is not on the table. It reads
 * `played` and `aboutToPlay` alike; an `aboutToPlay`'s card is not on the table yet, so it finds none for one.
 */
export function playedPersonnel(event: GameEventOf<PlayKind>, view: TableView): ViewTableCard | null {
  if (event.type !== 'personnel' || !event.card.id) return null;
  return personnel(view, { unstopped: false }).find((p) => p.id === event.card.id) ?? null;
}
