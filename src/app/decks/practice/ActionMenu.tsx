'use client';

// A list of actions over the table (#1341, #3117): "Move to…" of the attempt row, and the picks of an ability of a
// personnel in it. It opens in the middle of the screen, in a portal, so the row's scroll area never clips it, and it
// adds no zone to the layout. A tap on an action takes it; a tap on the backdrop, or Escape, closes the list.

import Dialog from '../../../components/Dialog';
import IconText from '../../../components/IconText';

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
  return (
    <Dialog
      onClose={onClose}
      label={label}
      backdropLabel={closeLabel}
      title={<IconText text={title} />}
      role="menu"
      compact
      portal
      testId={testId}
      maxWidth="18rem"
      maxHeightVh={90}
      bodyClassName="flex flex-col gap-1"
    >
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
          className="rounded px-2 py-1 text-left text-3xs text-text-primary hover:bg-white/10"
        >
          <IconText text={action.text} />
        </button>
      ))}
    </Dialog>
  );
}
