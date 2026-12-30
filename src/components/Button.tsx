import type { ButtonHTMLAttributes } from 'react';

// The shared button (#3128). Three variants:
// - `primary`: the main action of a screen or a bar, the look of `btn-primary`.
// - `secondary`: the quiet action beside a primary one, a transparent outline button.
// - `icon`: a square button that holds only a glyph, the look of `btn-icon`, or with `size="sm"` of
//   `btn-icon-sm`; give it an `aria-label`.
// Primary and icon apply the classes of `globals.css`, so they stay identical to the buttons that still
// use those classes. Secondary is written as utilities here and has no CSS class (#3127: a look is shared
// as a component, not as one more class). There is no `tailwind-merge`, so two utilities of one property
// are decided by CSS order, not by class order: a caller's `className` carries only layout (`w-full`,
// `self-start`), and the size of the text is the `size` prop.
// `type` defaults to "button", so a Button inside a form never submits it by accident.

type Variant = 'primary' | 'secondary' | 'icon';
type Size = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant: Variant;
  size?: Size;
}

const SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-md border border-white/10 bg-transparent font-medium text-text-tertiary ' +
  'transition-colors duration-150 enabled:hover:border-white/20 enabled:hover:text-text-secondary disabled:opacity-50';

function variantClass(variant: Variant, size: Size): string {
  switch (variant) {
    case 'primary':
      return 'btn-primary';
    case 'icon':
      return size === 'sm' ? 'btn-icon btn-icon-sm' : 'btn-icon';
    case 'secondary':
      return `${SECONDARY} ${size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm'}`;
  }
}

export default function Button({ variant, size = 'md', type = 'button', className = '', ...props }: ButtonProps) {
  return <button type={type} className={`${variantClass(variant, size)} ${className}`.trim()} {...props} />;
}
