import React, { useState } from 'react';
import { FaFolder, FaFolderPlus, FaCheck, FaTimes } from 'react-icons/fa';
import { FOLDER_MIME_TYPE } from '../app/api/drive/mimeTypes';
import { useEscapeLayer } from '../hooks/useEscapeLayer';
import Button from './Button';
import Dialog from './Dialog';
import { DRIVE_LIST_ROW_CLASS } from './drivePicker/DriveListRow';

type DriveFile = { id: string; name: string; mimeType?: string; parents?: string[] };

// Folders only ever live at the appDataFolder root today (no nesting), so an item is a
// root item when it has no parents info (folders weren't requested) or its parents
// include the appDataFolder root.
const isRootItem = (file: { parents?: string[] }) => !file.parents || file.parents.includes('appDataFolder');

type SaveAsDialogProps = {
  deckTitle: string;
  /** Root-level folders and decks, as fetched via GET /api/drive?includeFolders=true. */
  driveFiles: DriveFile[];
  /** True while driveFiles is still being fetched. */
  inProgress: boolean;
  /** Called with the chosen destination's id ('appDataFolder' for root) to confirm the save. */
  onConfirm: (targetParentId: string) => void;
  /** Called with a name when the user confirms creating a new folder. */
  onCreateFolder: (name: string) => void;
  onClose: () => void;
};

export const SaveAsDialog: React.FC<SaveAsDialogProps> = ({ deckTitle, driveFiles, inProgress, onConfirm, onCreateFolder, onClose }) => {
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const isFolder = (file: { mimeType?: string }) => file.mimeType === FOLDER_MIME_TYPE;
  const folders = driveFiles.filter((f) => isFolder(f) && isRootItem(f));

  const startCreateFolder = () => {
    setCreatingFolder(true);
    setNewFolderName('');
  };
  const cancelCreateFolder = () => {
    setCreatingFolder(false);
    setNewFolderName('');
  };
  const confirmCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (trimmed) onCreateFolder(trimmed);
    setCreatingFolder(false);
    setNewFolderName('');
  };

  // While a new folder is typed, Escape cancels it and leaves the dialog open (#3130): this layer joins the Escape
  // stack after the dialog's, so it is on top, and the next Escape closes the dialog.
  useEscapeLayer(cancelCreateFolder, creatingFolder);

  return (
    <Dialog
      onClose={onClose}
      label={`Save ${deckTitle}`}
      backdropLabel="Close the save dialog"
      title={<span title={deckTitle}>Save &quot;{deckTitle}&quot; to&hellip;</span>}
      maxWidth="28rem"
    >
      <ul className="w-full divide-y divide-white/[0.06]">
        {inProgress && <li className="text-text-primary px-3 py-1">please wait...</li>}
        {!inProgress && (
          <>
            <li className={DRIVE_LIST_ROW_CLASS}>
              <button
                type="button"
                aria-label="Save to Root"
                className="w-full px-3 text-left text-text-primary hover:text-text-secondary"
                onClick={() => onConfirm('appDataFolder')}
              >
                Root
              </button>
            </li>
            {folders.map((folder) => (
              <li key={folder.id} className={DRIVE_LIST_ROW_CLASS}>
                <button
                  type="button"
                  aria-label={`Save to ${folder.name}`}
                  className="w-full px-3 text-left text-text-primary hover:text-text-secondary truncate"
                  onClick={() => onConfirm(folder.id)}
                  title={folder.name}
                >
                  <FaFolder className="inline mr-2" />
                  {folder.name}
                </button>
              </li>
            ))}
            <li className={DRIVE_LIST_ROW_CLASS}>
              {creatingFolder ? (
                <>
                  <input
                    type="text"
                    aria-label="New folder name"
                    className="input flex-1 min-w-0 mx-3"
                    value={newFolderName}
                    autoFocus
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') confirmCreateFolder();
                    }}
                  />
                  <div className="flex items-center gap-1">
                    <Button variant="icon" size="sm" aria-label="Save new folder" onClick={confirmCreateFolder}>
                      <FaCheck />
                    </Button>
                    <Button variant="icon" size="sm" aria-label="Cancel new folder" onClick={cancelCreateFolder}>
                      <FaTimes />
                    </Button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  className="flex-1 min-w-0 px-3 text-left text-text-primary hover:text-text-secondary"
                  onClick={startCreateFolder}
                >
                  <FaFolderPlus className="inline mr-2" />
                  New folder
                </button>
              )}
            </li>
          </>
        )}
      </ul>
    </Dialog>
  );
};
