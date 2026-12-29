'use client';

// A list of actions over the table (#1341, #3117): "Move to…" of the attempt row, and the picks of an ability of a
// personnel in it. It opens in the middle of the screen, in a portal, so the row's scroll area never clips it, and it
// adds no zone to the layout. A tap on an action takes it; a tap on the backdrop, or Escape, closes the list.

import { createPortal } from 'react-dom';
import IconText from '../../../components/IconText';
import { LAYER_MODAL, LAYER_MODAL_BACKDROP } from '../../../lib/layers';
import { useEscapeLayer } from './useEscapeLayer';
import { safeModalMaxHeight, safeModalWidth } from './useSafeAreaInsets';

export interface MenuAction {
  key: string;
  text: string;
  testId: string;
  onTake: () => void;
}

export default function ActionMenu({
  title,
  label,
  closeLabel,
  testId,
  actions,
  onClose,
}: {
  title: string;
  // The name of the list for a screen reader.
  label: string;
  closeLabel: string;
  testId: string;
  actions: MenuAction[];
  onClose: () => void;
}) {
  useEscapeLayer(onClose, true);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <>
      <button type="button" className={`fixed inset-0 ${LAYER_MODAL_BACKDROP} bg-black/40`} onClick={onClose} aria-label={closeLabel} />
      <div
        role="menu"
        aria-label={label}
        data-testid={testId}
        className={`fixed left-1/2 top-1/2 ${LAYER_MODAL} flex -translate-x-1/2 -translate-y-1/2 flex-col gap-1 overflow-y-auto overscroll-contain rounded-md border border-white/10 bg-bg-secondary p-2 shadow-lg`}
        style={{ maxHeight: safeModalMaxHeight(90), width: safeModalWidth('18rem') }}
      >
        <h2 className="px-1 text-xs font-semibold text-text-primary">
          <IconText text={title} />
        </h2>
        {actions.map((action) => (
          <button
            key={action.key}
            type="button"
            role="menuitem"
            data-testid={action.testId}
            onClick={() => {
              onClose();
              action.onTake();
            }}
            className="rounded px-2 py-1 text-left text-xs text-text-primary hover:bg-white/10"
          >
            <IconText text={action.text} />
          </button>
        ))}
      </div>
    </>,
    document.body,
  );
}
