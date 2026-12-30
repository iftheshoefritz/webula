'use client';

import React, { type CSSProperties, type ReactNode } from 'react';
import { useEscapeLayer } from '../hooks/useEscapeLayer';
import { SAFE_INSET_CSS } from '../hooks/useSafeAreaInsets';
import { FRAME_BOX_CLASS, FrameBackdrop, FrameColumn } from './FrameParts';

// A small view that opens from a place on the screen (#3155), such as the abilities and the cost of a play above the
// dilemma pile. `Dialog` is always in the centre and always dims; a popover sits where the caller puts it, and leaves
// the cards beside it in view. It shares the backdrop, the look of the box and its column with `Dialog`
// (`FrameParts.tsx`).
//
// - The place: the caller's `right` and `bottom`, CSS lengths, such as `useAnchorAbovePile` gives them.
// - The size: at most the width of the screen left of `right`, and the room above `bottom`, each less 0.5rem and the
//   safe area. The caller gives a preferred `width`, or the box takes the width of its content. Only the body scrolls.
// - The layer: the caller's one layer class, for the backdrop and the box, the backdrop first.
// - Closing: the X (`PanelCloseButton`), a tap outside, and Escape through `useEscapeLayer` while `escapeActive`.
// - The backdrop does not dim, so the table stays in view; `dim` is for a view the game waits on, such as a mandatory
//   response.
// - `hidden` keeps it mounted with no visibility and no pointer events, as during a drag; Escape then does nothing.
export default function Popover({
  onClose,
  label,
  backdropLabel,
  title,
  titleClassName,
  layer,
  right,
  bottom,
  width,
  dim = false,
  hidden = false,
  escapeActive = true,
  top,
  footer,
  children,
  scroll = true,
  testId,
  backdropTestId,
  data,
}: {
  onClose: () => void;
  // The name of the box for a screen reader.
  label: string;
  // The name of the backdrop button.
  backdropLabel: string;
  title: ReactNode;
  titleClassName?: string;
  layer: string;
  right: string;
  bottom: string;
  width?: string;
  dim?: boolean;
  hidden?: boolean;
  escapeActive?: boolean;
  top?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  testId?: string;
  backdropTestId?: string;
  // More `data-*` attributes of the box.
  data?: Record<string, string | undefined>;
}) {
  useEscapeLayer(() => {
    if (!hidden) onClose();
  }, escapeActive);
  const hiddenStyle: CSSProperties = hidden ? { visibility: 'hidden', pointerEvents: 'none' } : {};
  const dataAttributes = Object.fromEntries(Object.entries(data ?? {}).map(([key, value]) => [`data-${key}`, value]));
  return (
    <>
      <FrameBackdrop layer={layer} dim={dim} label={backdropLabel} onClose={onClose} testId={backdropTestId} style={hiddenStyle} />
      <div
        role="dialog"
        aria-label={label}
        data-testid={testId}
        {...dataAttributes}
        className={`fixed ${layer} ${FRAME_BOX_CLASS} gap-1 p-2 animate-fade-in`}
        style={{
          right,
          bottom,
          width,
          maxWidth: `calc(100vw - ${right} - 0.5rem - ${SAFE_INSET_CSS.left})`,
          maxHeight: `calc(100dvh - ${bottom} - 0.5rem - ${SAFE_INSET_CSS.top})`,
          ...hiddenStyle,
        }}
      >
        <FrameColumn onClose={onClose} title={title} titleClassName={titleClassName} top={top} footer={footer} scroll={scroll}>
          {children}
        </FrameColumn>
      </div>
    </>
  );
}
