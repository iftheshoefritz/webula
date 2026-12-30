import type { ButtonHTMLAttributes, ReactNode } from 'react';

// The shared option that a player picks (#3131, of #3127): a row of a picker's list, a card image, or a chip.
// It owns the three looks of an option, normal, selected and disabled, and sets `aria-pressed` from `selected`.
// Selected is green (`accent`) everywhere, as the selected card of a card list panel, of the carousel and of the
// hand is: no picker option is blue. A selected option differs by more than its colour:
// - `row`: a list row of at least 44 px, with a check mark at its leading edge. The slot of the mark is there in
//   both states, and the border has one width in both, so a pick moves no text. The caller passes the name and the
//   note as children.
// - `image`: a card with an optional label. Selected shows a 2 px green frame, where the normal one is
//   transparent, and a badge at its top right corner: the caller's `badge` (the number of an ordered pick, #2366),
//   or a check mark. The caller sets the width in `style`; the card gives the height.
// - `chip`: the chip of a step's choice (#2362, #2377): the corners and the height of a secondary button, and a
//   solid green fill with white text when chosen.
// Disabled is 50% opacity with the default cursor. There is no `tailwind-merge`: a caller's `className` carries
// only layout (`flex-col`), never a colour or a border.

type Variant = 'row' | 'image' | 'chip';

export interface ChoiceOptionProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'aria-pressed'> {
  variant: Variant;
  selected: boolean;
  // The `image` variant's badge while selected; a check mark when none is given.
  badge?: ReactNode;
}

const DISABLED = 'disabled:cursor-default disabled:opacity-50';

export function choiceOptionClassName(variant: Variant, selected: boolean): string {
  switch (variant) {
    case 'row':
      return `flex min-h-11 items-center gap-2 rounded border px-2 text-left text-2xs text-text-primary ${DISABLED} ${
        selected ? 'border-accent bg-accent/20' : 'border-white/10'
      }`;
    case 'image':
      return `relative shrink-0 rounded-sm border-2 ${DISABLED} ${selected ? 'border-accent bg-accent/20' : 'border-transparent'}`;
    case 'chip':
      return `min-h-11 rounded border px-2 text-2xs ${DISABLED} ${
        selected ? 'border-accent bg-accent text-white' : 'border-white/10 text-text-primary'
      }`;
  }
}

function CheckMark({ className }: { className: string }) {
  return (
    <svg
      data-testid="choice-check"
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
    >
      <path d="M3 8.5l3.2 3L13 4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ChoiceOption({ variant, selected, badge, className = '', children, ...props }: ChoiceOptionProps) {
  return (
    <button type="button" aria-pressed={selected} className={`${choiceOptionClassName(variant, selected)} ${className}`.trim()} {...props}>
      {variant === 'row' && (
        <span className="flex w-3.5 shrink-0 justify-center text-accent">{selected && <CheckMark className="h-3.5 w-3.5" />}</span>
      )}
      {children}
      {variant === 'image' && selected && (
        <span className="pointer-events-none absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-2xs leading-[inherit] font-semibold text-white">
          {badge ?? <CheckMark className="h-3 w-3" />}
        </span>
      )}
    </button>
  );
}
