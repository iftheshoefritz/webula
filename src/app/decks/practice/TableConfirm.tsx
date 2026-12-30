import React, { useCallback, useRef, useState } from 'react';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';

// The one confirm of the practice table (#1473), in place of `window.confirm`: WebKit on iPadOS takes the table
// out of element fullscreen when the page shows a native dialog. Load deck, Reset, Edit current deck and the end
// of an attempt that fails ask through it. `confirm(message, confirmLabel)` resolves true on the destructive
// button and false on Cancel, the X, a tap on the backdrop or Escape, so a call site keeps the shape it had.
//
// Render `dialog` inside the game layer, never in a portal on `document.body`: element fullscreen shows only the
// fullscreen element and its descendants. It is `nested`, so it shows over the Load deck picker too.
//
// `notice(message)` is the variant with one button, in place of `window.alert` (#3186): a completion the mission
// forbids in an attempt says why through it. OK, the X, the backdrop and Escape all close it.
interface PendingConfirm {
  message: string;
  // No label: a notice, with OK alone.
  confirmLabel?: string;
  resolve: (answer: boolean) => void;
}

export function useTableConfirm() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);

  const answer = useCallback((value: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    current?.resolve(value);
  }, []);

  const open = useCallback((message: string, confirmLabel?: string): Promise<boolean> => {
    // A second confirm or notice answers the first with Cancel.
    pendingRef.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const next = { message, confirmLabel, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);
  const confirm = useCallback((message: string, confirmLabel: string) => open(message, confirmLabel), [open]);
  const notice = useCallback((message: string) => open(message).then(() => undefined), [open]);

  const dialog =
    pending && pending.confirmLabel === undefined ? (
      <Dialog
        onClose={() => answer(false)}
        label="Notice"
        backdropLabel="Close notice"
        testId="table-notice"
        maxWidth="22rem"
        nested
        footer={
          <div className="mt-1 flex justify-end gap-2">
            <Button variant="primary" data-testid="table-notice-ok" onClick={() => answer(true)}>
              OK
            </Button>
          </div>
        }
      >
        <p className="text-2xs text-text-secondary">{pending.message}</p>
      </Dialog>
    ) : (
      pending && (
        <Dialog
          onClose={() => answer(false)}
          label="Confirm"
          backdropLabel="Close confirm"
          testId="table-confirm"
          maxWidth="22rem"
          nested
          footer={
            <div className="mt-1 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => answer(false)}>
                Cancel
              </Button>
              <Button variant="danger" data-testid="table-confirm-ok" onClick={() => answer(true)}>
                {pending.confirmLabel}
              </Button>
            </div>
          }
        >
          <p className="text-2xs text-text-secondary">{pending.message}</p>
        </Dialog>
      )
    );

  return { confirm, notice, dialog };
}

export type TableConfirm = (message: string, confirmLabel: string) => Promise<boolean>;
