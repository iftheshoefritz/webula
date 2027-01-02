// The contract of an event kind's module (#3256, batch 0 of #3184): what the places across kinds ask of a kind. The
// registry (`index.ts`) holds one spec for each `GameEventKind`.

import type { TimingEvent } from '../../cards/model';
import type { GameEvent, GameEventCard } from '../model';

/** What an event kind answers for the questions across kinds. */
export interface EventSpec<E extends GameEvent> {
  /** The step of the timing sequences the kind is (`STEP_OF_EVENT`, #2005). */
  step: TimingEvent;
  /** The cards the event is about, for "this personnel" (`eventSubjects`). */
  subjects: (e: E) => GameEventCard[];
  /** The mission slot the event is at (`eventMissionIndex`); a kind with none has no mission. */
  missionIndex?: (e: E) => number | undefined;
  /**
   * The subjects a row that acts on the personnel its use names may be used on (`preventableSubjectsOf`, #2600): each
   * card's id with the event narrowed to that card alone, which the row's filter must still take. A kind with none
   * offers no such subject by this field.
   */
  perSubject?: (e: E) => { id: string; event: E }[];
}
