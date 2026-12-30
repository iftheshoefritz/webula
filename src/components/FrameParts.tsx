import React, { type CSSProperties, type ReactNode, type Ref, type UIEventHandler } from 'react';
import PanelCloseButton from './PanelCloseButton';

// The parts that `Dialog` and `Popover` share (#3155), so the two close and scroll the same way: the backdrop, the
// look of the box, and the column inside it. The backdrop is the one full-screen element that closes on a tap outside
// a `Dialog` or a `Popover`; `dialogFrame.test.ts` fails on a new one in any other file.

// The look of the box of a dialog and of a popover; the caller adds the place, the layer and the padding.
export const FRAME_BOX_CLASS = 'flex flex-col rounded-sm border border-white/10 bg-bg-secondary shadow-lg';

// A full-screen button under the box: a tap on it closes the box. `dim` darkens the screen around the box: a dialog
// always dims, and a popover only when the game waits for its answer.
export function FrameBackdrop({
  layer,
  dim,
  label,
  onClose,
  testId,
  style,
}: {
  layer: string;
  dim: boolean;
  // The name of the button, such as "Close game log": the tests click it by that name.
  label: string;
  onClose: () => void;
  testId?: string;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      data-dim={dim || undefined}
      className={`fixed inset-0 ${layer} ${dim ? 'bg-black/40' : 'bg-transparent'}`}
      style={style}
      onClick={onClose}
      aria-label={label}
    />
  );
}

// The column inside the box: a header that does not scroll (the title, the caller's `headerExtra` controls, the X),
// an optional `top` that does not scroll either, the body, and an optional `footer` that does not scroll. Only the
// body scrolls, so on a small screen the X and the last button stay in view. A caller whose list scrolls on its own
// passes `scroll={false}` and owns that one scrolling element inside the body.
export function FrameColumn({
  onClose,
  title,
  titleClassName = 'text-2xs font-semibold text-text-primary',
  headerExtra,
  top,
  footer,
  children,
  scroll = true,
  bodyRef,
  bodyTestId,
  onBodyScroll,
  bodyClassName = '',
}: {
  onClose: () => void;
  // The visible heading; absent leaves the X alone on the header line.
  title?: ReactNode;
  titleClassName?: string;
  headerExtra?: ReactNode;
  top?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  bodyRef?: Ref<HTMLDivElement>;
  bodyTestId?: string;
  onBodyScroll?: UIEventHandler<HTMLDivElement>;
  bodyClassName?: string;
}) {
  return (
    <>
      <div
        data-testid="dialog-header"
        className={`flex shrink-0 items-center gap-2 ${title === undefined ? 'justify-end' : 'justify-between'}`}
      >
        {title !== undefined && <h2 className={titleClassName}>{title}</h2>}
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
    </>
  );
}
