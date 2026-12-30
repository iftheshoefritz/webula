'use client';

import React, { type ReactNode, type Ref, type UIEventHandler } from 'react';
import { createPortal } from 'react-dom';
import { LAYER_MODAL, LAYER_MODAL_BACKDROP, LAYER_NESTED_MODAL, LAYER_NESTED_MODAL_BACKDROP } from '../lib/layers';
import { useEscapeLayer } from '../hooks/useEscapeLayer';
import { safeModalMaxHeight, safeModalWidth } from '../hooks/useSafeAreaInsets';
import PanelCloseButton from './PanelCloseButton';

// The one frame of a dialog (#3129): the practice table's dialogs and the deck builder's (#3130) render through it,
// so each closes, sizes and scrolls the same way.
//
// - The layers: a full-screen backdrop button on `LAYER_MODAL_BACKDROP`, `bg-black/40`, and the centred box on
//   `LAYER_MODAL`. No other file names `LAYER_MODAL_BACKDROP` (`dialogFrame.test.ts`). A dialog opened over another
//   dialog passes `nested`, which puts both on the two layers above `LAYER_MODAL` (#3130).
// - Closing: the X (`PanelCloseButton`, #1780) on every dialog, a tap on the backdrop, and Escape. Escape goes
//   through the stack of `useEscapeLayer` (#1467), so it closes only the top layer: a dialog opened over a card
//   list panel closes and leaves the panel open.
// - The size: `safeModalWidth(maxWidth)` and `safeModalMaxHeight(maxHeightVh)` (#1384), so the box keeps clear of
//   the safe area of an iPhone in landscape.
// - The layout: a column of a header that does not scroll (the title, the caller's `headerExtra` controls, the X),
//   an optional `top` that does not scroll either (a search box), the body, and an optional `footer` that does not
//   scroll (the row of buttons). Only the body scrolls, so at 667×375 the X and the last button stay in view. A
//   caller whose list scrolls on its own, with a `ScrollIndicator`, passes `scroll={false}` and owns that one
//   scrolling element inside the body.
export default function Dialog({
  onClose,
  label,
  backdropLabel,
  title,
  headerExtra,
  top,
  footer,
  children,
  maxWidth,
  maxHeightVh = 85,
  role = 'dialog',
  compact = false,
  nested = false,
  portal = false,
  scroll = true,
  testId,
  data,
  bodyRef,
  bodyTestId,
  onBodyScroll,
  bodyClassName = '',
}: {
  onClose: () => void;
  // The name of the box for a screen reader.
  label: string;
  // The name of the backdrop button, such as "Close game log": the tests click it by that name.
  backdropLabel: string;
  // The visible heading; absent leaves the X alone on the header line (the Decklist panel, #898).
  title?: ReactNode;
  headerExtra?: ReactNode;
  top?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  // The widest the box gets, such as `'24rem'`.
  maxWidth: string;
  maxHeightVh?: number;
  // `menu` for a list of actions whose children are `menuitem`s; the X stays a plain button.
  role?: 'dialog' | 'menu';
  // The action menu's tighter padding and smaller title.
  compact?: boolean;
  // A dialog over another dialog, such as the Drive picker's Move dialog.
  nested?: boolean;
  // Renders in a portal on `document.body`, so a scroll area of the caller never clips it.
  portal?: boolean;
  scroll?: boolean;
  testId?: string;
  // More `data-*` attributes of the box, such as `{ platform: 'android' }` for `data-platform`.
  data?: Record<string, string | undefined>;
  bodyRef?: Ref<HTMLDivElement>;
  bodyTestId?: string;
  onBodyScroll?: UIEventHandler<HTMLDivElement>;
  bodyClassName?: string;
}) {
  useEscapeLayer(onClose);
  const dataAttributes = Object.fromEntries(Object.entries(data ?? {}).map(([key, value]) => [`data-${key}`, value]));
  const frame = (
    <>
      <button
        type="button"
        className={`fixed inset-0 ${nested ? LAYER_NESTED_MODAL_BACKDROP : LAYER_MODAL_BACKDROP} bg-black/40`}
        onClick={onClose}
        aria-label={backdropLabel}
      />
      <div
        role={role}
        aria-label={label}
        data-testid={testId}
        {...dataAttributes}
        className={`fixed left-1/2 top-1/2 ${nested ? LAYER_NESTED_MODAL : LAYER_MODAL} flex -translate-x-1/2 -translate-y-1/2 flex-col rounded-sm border border-white/10 bg-bg-secondary shadow-lg ${
          compact ? 'gap-1 p-2' : 'gap-2 p-3'
        }`}
        style={{ maxHeight: safeModalMaxHeight(maxHeightVh), width: safeModalWidth(maxWidth) }}
      >
        <div
          data-testid="dialog-header"
          className={`flex shrink-0 items-center gap-2 ${title === undefined ? 'justify-end' : 'justify-between'}`}
        >
          {title !== undefined && (
            <h2 className={compact ? 'px-1 text-3xs font-semibold text-text-primary' : 'text-2xs font-semibold text-text-primary'}>
              {title}
            </h2>
          )}
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra}
            <PanelCloseButton onClose={onClose} />
          </div>
        </div>
        {top !== undefined && <div className="shrink-0">{top}</div>}
        <div
          ref={bodyRef}
          onScroll={onBodyScroll}
          data-testid={bodyTestId ?? 'dialog-body'}
          className={`min-h-0 ${scroll ? 'overflow-y-auto overscroll-contain' : 'flex flex-col'} ${bodyClassName}`}
        >
          {children}
        </div>
        {footer !== undefined && (
          <div data-testid="dialog-footer" className="shrink-0">
            {footer}
          </div>
        )}
      </div>
    </>
  );
  if (!portal) return frame;
  if (typeof document === 'undefined') return null;
  return createPortal(frame, document.body);
}
