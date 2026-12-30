import React, { useState } from 'react';
import Button from './Button';
import Dialog from './Dialog';

type DriveConflictDialogProps = {
  deckTitle: string;
  /** Writes the deck over the Drive copy. */
  onOverwrite: () => void;
  /** Saves the deck as a new Drive file under the given title; the Drive copy stays as it is. */
  onSaveUnderTitle: (title: string) => void;
  onCancel: () => void;
};

// The deck was saved offline, and its Drive file changed since it was loaded (#2255). The next
// Save asks which copy to keep: overwrite the Drive copy, or save this deck under another title.
export const DriveConflictDialog: React.FC<DriveConflictDialogProps> = ({ deckTitle, onOverwrite, onSaveUnderTitle, onCancel }) => {
  const [newTitle, setNewTitle] = useState(`${deckTitle} (offline copy)`);
  const trimmed = newTitle.trim();

  // The X, the backdrop and Escape act as Cancel (#3130): none of them ever overwrites a copy.
  return (
    <Dialog
      onClose={onCancel}
      label="The Drive copy changed"
      backdropLabel="Close the Drive conflict"
      title="The Drive copy changed"
      maxWidth="28rem"
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" className="w-full" disabled={trimmed.length === 0} onClick={() => onSaveUnderTitle(trimmed)}>
            Save under the new title
          </Button>
          <Button variant="danger" className="w-full" onClick={onOverwrite}>
            Overwrite the Drive copy
          </Button>
          <Button variant="secondary" className="w-full" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      }
    >
      <p className="text-text-secondary text-2xs mb-4">
        The Google Drive copy of {deckTitle} changed since you loaded it, so the save you made offline did not go to Drive. Overwrite the
        Drive copy with this deck, or save this deck under another title.
      </p>
      <label className="block text-2xs text-text-secondary mb-1" htmlFor="drive-conflict-new-title">
        New title
      </label>
      <input
        id="drive-conflict-new-title"
        type="text"
        className="input w-full mb-2"
        value={newTitle}
        onChange={(e) => setNewTitle(e.target.value)}
      />
    </Dialog>
  );
};

export default DriveConflictDialog;
