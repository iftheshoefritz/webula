'use client';

// The uses the cards on the table offer for this turn's plays (#1713), by the instance id of the card:
// Delivery Boy in the core, Nathan Samuels or Guinan in an away team or a crew. `PracticeTable` provides
// the open, available uses of the current turn's charges, the latest charge first, and each card that
// has one shows `TableCardUseBadge`: an amber border on the card and an icon button of its own, so the card's tap, hold
// and drag stay as they are. In the orders segment the same map holds the orders of the cards (#1866).
// No text where the card image explains what to do (#3258): the icon carries no word, and the ability's text is
// only its `aria-label`; a press and hold on the card reads it.

import { createContext, useContext } from 'react';
import { AbilityIcon } from './practiceIcons';

export interface TableCardUse {
  // The ability's text: the icon's `aria-label`, never visible (#3258).
  label: string;
  // A short name of the use (#1866), "Order" or "Use 1", for the log and the tests; the icon shows none of it.
  short?: string;
  onUse: () => void;
  // The counters the use costs (#3284, a placed card's spend): the number beside the icon, as `MissionSpendButton`'s.
  counters?: number;
  // The other uses of the same card (#2023), each a badge beside the first: the second order of a card with two.
  more?: TableCardUse[];
}

const TableCardUseContext = createContext<ReadonlyMap<string, TableCardUse>>(new Map());

export const TableCardUseProvider = TableCardUseContext.Provider;

// Every offered use, by card id: the attempt row draws the cards that have one first (#3117).
export function useTableCardUses(): ReadonlyMap<string, TableCardUse> {
  return useContext(TableCardUseContext);
}

export function useTableCardUse(id: string): TableCardUse | undefined {
  return useContext(TableCardUseContext).get(id);
}

// The mark of a card that offers a use (#3258): a still, solid amber border over the card's box, and at its top left
// a round amber icon button that takes the use. Neither carries a `data-zone` or a `data-card-id`, the border takes
// no pointer events, and a press on the icon starts no drag of the card under it. The border is amber and still, so it
// reads apart from the moving blue shimmer of a playable card (`HandPlayableRing`) and the green of a selection, and it
// stacks with both. A card with several uses shows an icon for each, numbered "1", "2": the only text of the mark. A
// use that spends counters (#3284) shows their number instead.
// A ship (#1866) puts the icon at the bottom left, clear of its crew badge and its placed-on pill, and hanging over its
// lower edge (#3284): at the minimum screen a ship is about 34 × 43 px, and an icon inside it covers the ship's centre, so
// a tap meant for the ship took the use. A turned mission
// passes its `turnedScale`, so the border turns with the card.
export function TableCardUseBadge({
  id,
  corner = 'topLeft',
  turnedScale,
}: {
  id: string;
  corner?: 'topLeft' | 'bottomLeft';
  turnedScale?: number;
}) {
  const use = useTableCardUse(id);
  if (!use) return null;
  const position = `absolute ${corner === 'topLeft' ? 'top-0.5' : '-bottom-2.5'} left-0.5 z-10`;
  const uses = [use, ...(use.more ?? [])];
  return (
    <>
      <TableCardUseBorder id={id} turnedScale={turnedScale} />
      {uses.length === 1 ? (
        <UseButton id={id} use={use} number={use.counters} className={position} />
      ) : (
        <div className={`${position} flex gap-0.5`}>
          {uses.map((u, i) => (
            <UseButton key={u.label} id={id} use={u} number={u.counters ?? i + 1} />
          ))}
        </div>
      )}
    </>
  );
}

// The border alone, over the box of the card's wrapper, the same pattern as `HandPlayableRing`.
function TableCardUseBorder({ id, turnedScale }: { id: string; turnedScale?: number }) {
  return (
    <span
      aria-hidden="true"
      data-testid="table-card-use-border"
      data-use-card={id}
      className={`pointer-events-none absolute inset-0 rounded-sm ${BORDER_CLASSNAME}`}
      style={turnedScale !== undefined ? { transform: `rotate(90deg) scale(${turnedScale})` } : undefined}
    />
  );
}

// The mark as a mark (#3115), for a card inside a button of its own: the closed hand, whose tap opens the hand, where the
// icon is no button. Without it an offer of a hand card, such as a start-of-turn one, shows nowhere while the hand is closed.
export function TableCardUseMark({ id }: { id: string }) {
  const use = useTableCardUse(id);
  if (!use) return null;
  return (
    <>
      <TableCardUseBorder id={id} />
      <span
        data-testid="table-card-use-mark"
        data-use-card={id}
        aria-hidden="true"
        className={`absolute top-0.5 left-0.5 ${ABILITY_ICON_CLASSNAME} flex items-center justify-center`}
      >
        <AbilityIcon />
      </span>
    </>
  );
}

// The amber of an available ability: the border of the card and its icon, which a mission's spend of counters shares
// (`MissionSpendButton`, #3261).
const BORDER_CLASSNAME = 'ring-2 ring-amber-400';
export const ABILITY_ICON_CLASSNAME =
  'min-w-6 h-6 px-1 gap-px rounded-full border border-amber-200 bg-amber-500 text-3xs font-bold leading-none text-black shadow-md';

function UseButton({ id, use, number, className = '' }: { id: string; use: TableCardUse; number?: number; className?: string }) {
  return (
    <button
      type="button"
      data-testid="table-card-use"
      data-use-card={id}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        use.onUse();
      }}
      aria-label={use.label}
      className={`${className} ${ABILITY_ICON_CLASSNAME} flex items-center justify-center`}
    >
      <AbilityIcon />
      {number !== undefined && <span aria-hidden="true">{number}</span>}
    </button>
  );
}
