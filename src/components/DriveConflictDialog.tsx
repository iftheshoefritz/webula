import React, { useState } from 'react';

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" role="dialog" aria-labelledby="drive-conflict-title">
      <div className="bg-gray-800 border border-gray-600 rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
        <h2 id="drive-conflict-title" className="text-lg font-semibold text-white mb-3">The Drive copy changed</h2>
        <p className="text-gray-300 text-sm mb-4">
          The Google Drive copy of {deckTitle} changed since you loaded it, so the save you made offline
          did not go to Drive. Overwrite the Drive copy with this deck, or save this deck under another title.
        </p>
        <label className="block text-sm text-gray-300 mb-1" htmlFor="drive-conflict-new-title">New title</label>
        <input
          id="drive-conflict-new-title"
          type="text"
          className="input w-full mb-4"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <div className="flex flex-col gap-3">
          <button
            className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm disabled:opacity-50"
            disabled={trimmed.length === 0}
            onClick={() => onSaveUnderTitle(trimmed)}
          >
            Save under the new title
          </button>
          <button
            className="w-full px-4 py-2 bg-red-700 hover:bg-red-600 text-white rounded text-sm"
            onClick={onOverwrite}
          >
            Overwrite the Drive copy
          </button>
          <button
            className="w-full px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded text-sm"
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default DriveConflictDialog;
