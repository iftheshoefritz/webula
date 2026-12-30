import React from 'react';
import Dialog from '../Dialog';

type Props = {
  title: React.ReactNode;
  /** The name of the dialog for a screen reader; its backdrop is "Close {label}". */
  label: string;
  onClose: () => void;
  /** A dialog over the picker, such as its Move dialog: it sits on the layers above the picker's box. */
  nested?: boolean;
  /** The row of buttons under the list, which does not scroll. */
  footer?: React.ReactNode;
  testId?: string;
  children: React.ReactNode;
};

// The frame every Drive picker shares (#1109), the shared `Dialog` since #3130: its backdrop, box, title, X and
// Escape. The box is capped at 36rem (#1396): a fraction of the screen made it about 375 px wide on an iPad mini,
// too narrow for a deck name and its buttons. `safeModalWidth` keeps it inside 90vw on a phone.
export const DRIVE_PICKER_MAX_WIDTH = '36rem';

export const DriveModalShell: React.FC<Props> = ({ title, label, onClose, nested = false, footer, testId, children }) => (
  <Dialog
    onClose={onClose}
    label={label}
    backdropLabel={`Close ${label}`}
    title={title}
    footer={footer}
    maxWidth={DRIVE_PICKER_MAX_WIDTH}
    nested={nested}
    testId={testId}
  >
    {children}
  </Dialog>
);
