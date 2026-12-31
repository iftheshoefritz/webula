'use client';

// Whether each card of the hand can be played now (#2998, `handPlayableOf` in `handPlayable.ts`), by instance id.
// `PracticeTable` provides it, the hand rings each playable card (`HandPlayableRing`), a `CardListPanel` rings a card
// placed on a core card that plays as if from the hand (#2517), the drag overlay shows a no entry sign on a card that is
// not (`DragNotPlayableSign`, #3235), and the open hand's card button gives its reason as `title` and `aria-description`.

import { createContext, useContext } from 'react';
import type { HandPlayable } from './handPlayable';

const HandPlayableContext = createContext<ReadonlyMap<string, HandPlayable>>(new Map());

export const HandPlayableProvider = HandPlayableContext.Provider;

export function useHandPlayable(id: string): HandPlayable | undefined {
  return useContext(HandPlayableContext).get(id);
}

// The steady ring over a playable hand card, in the `playable` colour: not the green of a selected card nor of the
// transient `LandedRing`, and not the amber of an available ability.
export function HandPlayableRing({ id }: { id: string }) {
  if (!useHandPlayable(id)?.playable) return null;
  return (
    <span
      aria-hidden="true"
      data-testid="hand-playable-ring"
      data-playable={id}
      className="pointer-events-none absolute inset-0 rounded-md ring-2 ring-playable"
    />
  );
}
