import type { ButtonHTMLAttributes } from 'react';

// The shared button (#3128). Four variants:
// - `primary`: the main action of a screen or a bar, the look of `btn-primary`.
// - `secondary`: the quiet action beside a primary one, a transparent outline button.
// - `danger`: an action that overwrites or discards, such as "Overwrite the Drive copy" (#3130), filled with the
//   theme's `danger` red.
// - `icon`: a square button that holds only a glyph, the look of `btn-icon`, or with `size="sm"` of
//   `btn-icon-sm`; give it an `aria-label`.
// Primary and icon apply the classes of `globals.css`, so they stay identical to the buttons that still
// use those classes. Secondary and danger are written as utilities here and have no CSS class (#3127: a look is shared
// as a component, not as one more class). There is no `tailwind-merge`, so two utilities of one property
// are decided by CSS order, not by class order: a caller's `className` carries only layout (`w-full`,
// `self-start`), and the size of the text is the `size` prop.
// `size="sm"` makes primary, secondary and danger small: `px-2 py-1 text-3xs`.
// `type` defaults to "button", so a Button inside a form never submits it by accident.

type Variant = 'primary' | 'secondary' | 'danger' | 'icon';
type Size = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant: Variant;
  size?: Size;
}

const SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-sm border border-white/10 bg-transparent font-medium text-text-muted ' +
  'transition-colors duration-150 enabled:hover:border-white/20 enabled:hover:text-text-secondary disabled:opacity-50';

const DANGER =
  'inline-flex items-center justify-center gap-2 rounded-sm bg-danger font-medium text-text-primary ' +
  'transition-all duration-150 enabled:hover:brightness-110 disabled:opacity-50';

const sizeClass = (size: Size) => (size === 'sm' ? 'px-2 py-1 text-3xs' : 'px-3 py-1.5 text-2xs');

function variantClass(variant: Variant, size: Size): string {
  switch (variant) {
    case 'primary':
      // `btn-primary` has no disabled look, so a disabled primary, such as an empty title's Save, dims here.
      // The utilities of `sm` override `btn-primary`'s padding and text, which sit in `@layer components` (#3155).
      return size === 'sm' ? `btn-primary disabled:opacity-50 ${sizeClass('sm')}` : 'btn-primary disabled:opacity-50';
    case 'icon':
      return size === 'sm' ? 'btn-icon btn-icon-sm' : 'btn-icon';
    case 'secondary':
      return `${SECONDARY} ${sizeClass(size)}`;
    case 'danger':
      return `${DANGER} ${sizeClass(size)}`;
  }
}

export default function Button({ variant, size = 'md', type = 'button', className = '', ...props }: ButtonProps) {
  return <button type={type} className={`${variantClass(variant, size)} ${className}`.trim()} {...props} />;
}
