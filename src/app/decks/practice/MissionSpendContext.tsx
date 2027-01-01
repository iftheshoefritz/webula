'use client';

// The spends of counters a mission's text allows (#1754, #2098), by mission slot. `PracticeTable` provides the
// offers of `missionSpendOffersOf` that stand now, and the mission card shows `MissionSpendButton` at its top-left
// corner, a button of its own, so the card's tap, double-tap, hold and drop halves stay as they are. The button is
// the amber icon of an available ability with the number of counters it costs (#3261): what the spend does is the
// mission's text, right under it, so it shows no words, and its `aria-label` is the offer's `label`. The charge chip,
// with no mission beside it, shows the `short` words, "Spend 1: draw 2".

import { createContext, useContext } from 'react';
import { AbilityIcon } from './practiceIcons';
import { ABILITY_ICON_CLASSNAME, useTableCardUse } from './TableCardUseContext';

export interface MissionSpendOffer {
  label: string;
  short: string;
  // The counters the spend costs: the number beside the icon.
  counters: number;
  onPress: () => void;
}

const MissionSpendContext = createContext<ReadonlyMap<number, MissionSpendOffer>>(new Map());

export const MissionSpendProvider = MissionSpendContext.Provider;

// The button at the top-left corner of the mission card of slot `missionIndex` that offers a spend. It
// carries no `data-zone` and no `data-card-id`, and a press on it starts no drag and no tap of the card. A mission
// that offers a use too (`TableCardUseBadge`, at the same corner) puts it below that icon.
export function MissionSpendButton({ missionIndex, missionId }: { missionIndex: number; missionId: string }) {
  const offer = useContext(MissionSpendContext).get(missionIndex);
  const belowUse = !!useTableCardUse(missionId);
  if (!offer) return null;
  return (
    <button
      type="button"
      data-testid={`mission-spend-${missionIndex}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        offer.onPress();
      }}
      aria-label={offer.label}
      className={`absolute ${belowUse ? 'top-8' : 'top-0.5'} left-0.5 z-10 ${ABILITY_ICON_CLASSNAME} flex items-center justify-center pointer-events-auto`}
    >
      <AbilityIcon />
      <span aria-hidden="true">{offer.counters}</span>
    </button>
  );
}
