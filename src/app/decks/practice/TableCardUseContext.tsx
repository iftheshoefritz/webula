'use client';

// The uses the cards on the table offer for this turn's plays (#1713), by the instance id of the card:
// Delivery Boy in the core, Nathan Samuels or Guinan in an away team or a crew. `PracticeTable` provides
// the open, available uses of the current turn's charges, the latest charge first, and each card that
// has one shows `TableCardUseBadge`, a button of its own, so the card's tap, hold and drag stay as they are.
// In the orders segment the same map holds the orders of the cards (#1866), each badge reading "Order".

import { createContext, useContext } from 'react';

export interface TableCardUse {
  label: string;
  // The badge's own text (#1866), "Order"; absent, the cost change of the label, "−3", or "Use".
  short?: string;
  onUse: () => void;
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

// The badge at the top left of a card that offers a use: a tap takes it. It carries no `data-zone` and
// no `data-card-id`, and a press on it starts no drag of the card under it.
// A ship (#1866) puts it at the bottom left, clear of its crew badge and its placed-on pill.
export function TableCardUseBadge({ id, corner = 'topLeft' }: { id: string; corner?: 'topLeft' | 'bottomLeft' }) {
  const use = useTableCardUse(id);
  if (!use) return null;
  const position = `absolute ${corner === 'topLeft' ? 'top-0.5' : 'bottom-0.5'} left-0.5 z-10`;
  if (!use.more?.length) return <UseButton id={id} use={use} className={position} />;
  return (
    <div className={`${position} flex gap-0.5`}>
      {[use, ...use.more].map((u) => (
        <UseButton key={u.label} id={id} use={u} />
      ))}
    </div>
  );
}

// The badge as a mark (#3115), for a card inside a button of its own: the closed hand, whose tap opens the hand, where the
// badge is a button. Without it an offer of a hand card, such as a start-of-turn one, shows nowhere while the hand is closed.
export function TableCardUseMark({ id }: { id: string }) {
  const use = useTableCardUse(id);
  if (!use) return null;
  return (
    <span
      data-testid="table-card-use-mark"
      data-use-card={id}
      className={`absolute top-0.5 left-0.5 ${BADGE_CLASSNAME} flex items-center justify-center`}
    >
      {shortOf(use)}
    </span>
  );
}

const BADGE_CLASSNAME =
  'min-w-6 h-6 px-1 rounded-full border border-amber-200 bg-amber-500 text-[10px] font-bold leading-none text-black shadow-md';
const shortOf = (use: TableCardUse): string => use.short ?? use.label.match(/−\d+$/)?.[0] ?? 'Use';

function UseButton({ id, use, className = '' }: { id: string; use: TableCardUse; className?: string }) {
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
      title={use.label}
      className={`${className} ${BADGE_CLASSNAME}`}
    >
      {shortOf(use)}
    </button>
  );
}
