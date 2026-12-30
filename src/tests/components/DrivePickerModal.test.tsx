import { render, screen, fireEvent, within } from '@testing-library/react';
import { DrivePickerModal } from '../../components/DrivePickerModal';
import { FOLDER_MIME_TYPE } from '../../app/api/drive/mimeTypes';

const baseProps = {
  driveFiles: [],
  loadDriveFile: jest.fn(),
  deleteDriveFile: jest.fn(),
  inProgress: false,
  onClose: jest.fn(),
  isSignedIn: true,
  hasDriveScope: true,
  onSignIn: jest.fn(),
};

describe('DrivePickerModal – Google Drive section', () => {
  it('shows "no files found" when signed in with no drive files', () => {
    render(<DrivePickerModal {...baseProps} isSignedIn={true} driveFiles={[]} />);
    expect(screen.getByText('no files found')).toBeInTheDocument();
    expect(screen.queryByText(/sign in with google/i)).not.toBeInTheDocument();
  });

  it('shows drive files when signed in', () => {
    const driveFiles = [{ id: '1', name: 'My Deck' }];
    render(<DrivePickerModal {...baseProps} isSignedIn={true} driveFiles={driveFiles} />);
    expect(screen.getByText('My Deck')).toBeInTheDocument();
    expect(screen.queryByText(/sign in/i)).not.toBeInTheDocument();
  });

  it('shows a sign-in button when not signed in', () => {
    render(<DrivePickerModal {...baseProps} isSignedIn={false} driveFiles={[]} />);
    expect(screen.getByText(/sign in with google/i)).toBeInTheDocument();
    expect(screen.queryByText('no files found')).not.toBeInTheDocument();
  });

  it('calls onSignIn when the sign-in button is clicked', () => {
    const onSignIn = jest.fn();
    render(<DrivePickerModal {...baseProps} isSignedIn={false} onSignIn={onSignIn} />);
    fireEvent.click(screen.getByText(/sign in with google/i));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('does not show sign-in button when signed in', () => {
    render(<DrivePickerModal {...baseProps} isSignedIn={true} hasDriveScope={true} />);
    expect(screen.queryByText(/sign in with google/i)).not.toBeInTheDocument();
  });

  it('shows grant drive access button when signed in but missing drive scope', () => {
    render(<DrivePickerModal {...baseProps} isSignedIn={true} hasDriveScope={false} driveFiles={[]} />);
    expect(screen.getByText(/grant google drive access/i)).toBeInTheDocument();
    expect(screen.queryByText(/sign in with google/i)).not.toBeInTheDocument();
    expect(screen.queryByText('no files found')).not.toBeInTheDocument();
  });

  it('calls onSignIn when grant drive access button is clicked', () => {
    const onSignIn = jest.fn();
    render(<DrivePickerModal {...baseProps} isSignedIn={true} hasDriveScope={false} onSignIn={onSignIn} />);
    fireEvent.click(screen.getByText(/grant google drive access/i));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });
});

describe('DrivePickerModal – Google Drive header', () => {
  it('does not show a "This Browser" section header, nor a "Google Drive" heading (#1109)', () => {
    render(<DrivePickerModal {...baseProps} />);
    expect(screen.queryByText('This Browser')).not.toBeInTheDocument();
    expect(screen.queryByText('Google Drive')).not.toBeInTheDocument();
  });

  it('always shows drive content without requiring a click to expand', () => {
    const driveFiles = [{ id: '1', name: 'Drive Deck' }];
    render(<DrivePickerModal {...baseProps} isSignedIn={true} driveFiles={driveFiles} />);
    expect(screen.getByText('Drive Deck')).toBeInTheDocument();
  });
});

describe('DrivePickerModal – folders in load mode', () => {
  const driveFiles = [
    { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] },
    { id: 'd1', name: 'My Deck', mimeType: 'application/json', parents: ['appDataFolder'] },
  ];

  it('renders a folder-shaped item as a read-only folder row, not a deck row', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} />);

    expect(screen.getByRole('button', { name: /^my folder$/i })).toBeInTheDocument();
    expect(screen.getByText('My Deck')).toBeInTheDocument();
    // Only the deck row gets a pile-subset select; the folder row has no controls.
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it('does not show "no files found" when only a folder is present', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[driveFiles[0]]} />);
    expect(screen.getByText('My Folder')).toBeInTheDocument();
    expect(screen.queryByText('no files found')).not.toBeInTheDocument();
  });

  it('renders folder rows in compare mode too', () => {
    render(<DrivePickerModal {...baseProps} mode="compare" driveFiles={driveFiles} />);
    expect(screen.getByRole('button', { name: /^my folder$/i })).toBeInTheDocument();
    expect(screen.getByText('My Deck')).toBeInTheDocument();
  });

  it('renders folder rows in compare-multi mode too', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    expect(screen.getByRole('button', { name: /^my folder$/i })).toBeInTheDocument();
    expect(screen.getByText('My Deck')).toBeInTheDocument();
  });

  it('does not render folder rows in reports mode', () => {
    render(<DrivePickerModal {...baseProps} mode="reports" driveFiles={driveFiles} />);
    expect(screen.queryByText('My Folder')).not.toBeInTheDocument();
    expect(screen.getByText('My Deck')).toBeInTheDocument();
  });
});

describe('DrivePickerModal – deleting a folder in load mode', () => {
  const confirmSpy = jest.spyOn(window, 'confirm');

  afterEach(() => {
    confirmSpy.mockReset();
  });

  it('renders a delete button on a folder row', () => {
    const emptyFolder = { id: 'f1', name: 'Empty Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[emptyFolder]} />);
    expect(screen.getByRole('button', { name: /delete empty folder/i })).toBeInTheDocument();
  });

  it('deletes an empty folder with the single-item confirmation copy', () => {
    confirmSpy.mockReturnValue(true);
    const deleteDriveFile = jest.fn();
    const emptyFolder = { id: 'f1', name: 'Empty Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[emptyFolder]} deleteDriveFile={deleteDriveFile} />);

    fireEvent.click(screen.getByRole('button', { name: /delete empty folder/i }));

    expect(confirmSpy).toHaveBeenCalledWith('This will permanently delete "Empty Folder" from your Google Drive. Are you sure?');
    expect(deleteDriveFile).toHaveBeenCalledWith(emptyFolder);
  });

  it('warns that contents will also be deleted for a non-empty folder', () => {
    confirmSpy.mockReturnValue(true);
    const deleteDriveFile = jest.fn();
    const nonEmptyFolder = { id: 'f1', name: 'Full Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
    const childDeck = { id: 'd1', name: 'Child Deck', mimeType: 'application/json', parents: ['f1'] };
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[nonEmptyFolder, childDeck]} deleteDriveFile={deleteDriveFile} />);

    fireEvent.click(screen.getByRole('button', { name: /delete full folder/i }));

    expect(confirmSpy).toHaveBeenCalledWith(
      'This will permanently delete "Full Folder" and everything inside it from your Google Drive. Are you sure?',
    );
    expect(deleteDriveFile).toHaveBeenCalledWith(nonEmptyFolder);
  });

  it('does not call deleteDriveFile when the confirmation is dismissed', () => {
    confirmSpy.mockReturnValue(false);
    const deleteDriveFile = jest.fn();
    const emptyFolder = { id: 'f1', name: 'Empty Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[emptyFolder]} deleteDriveFile={deleteDriveFile} />);

    fireEvent.click(screen.getByRole('button', { name: /delete empty folder/i }));

    expect(deleteDriveFile).not.toHaveBeenCalled();
  });
});

describe('DrivePickerModal – renaming a folder in load mode', () => {
  const folder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };

  it('renders a rename control on a folder row', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[folder]} />);
    expect(screen.getByRole('button', { name: /rename my folder/i })).toBeInTheDocument();
  });

  it('renames a folder via the inline rename control', () => {
    const onRenameFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[folder]} onRenameFile={onRenameFile} />);

    fireEvent.click(screen.getByRole('button', { name: /rename my folder/i }));
    const input = screen.getByRole('textbox', { name: /rename my folder/i });
    fireEvent.change(input, { target: { value: 'Renamed Folder' } });
    fireEvent.click(screen.getByRole('button', { name: /save name for my folder/i }));

    expect(onRenameFile).toHaveBeenCalledWith(folder, 'Renamed Folder');
    expect(screen.queryByRole('textbox', { name: /rename my folder/i })).not.toBeInTheDocument();
  });

  it('cancels a folder rename without calling onRenameFile', () => {
    const onRenameFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[folder]} onRenameFile={onRenameFile} />);

    fireEvent.click(screen.getByRole('button', { name: /rename my folder/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /rename my folder/i }), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: /cancel rename/i }));

    expect(onRenameFile).not.toHaveBeenCalled();
    expect(screen.getByText('My Folder')).toBeInTheDocument();
  });

  it('does not call onRenameFile when the name is unchanged', () => {
    const onRenameFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[folder]} onRenameFile={onRenameFile} />);

    fireEvent.click(screen.getByRole('button', { name: /rename my folder/i }));
    fireEvent.click(screen.getByRole('button', { name: /save name for my folder/i }));

    expect(onRenameFile).not.toHaveBeenCalled();
  });
});

describe('DrivePickerModal – browsing a folder in load mode', () => {
  const folder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const rootDeck = { id: 'd1', name: 'Root Deck', mimeType: 'application/json', parents: ['appDataFolder'] };
  const folderDeck = { id: 'd2', name: 'Folder Deck', mimeType: 'application/json', parents: ['f1'] };
  const driveFiles = [folder, rootDeck, folderDeck];

  it('only shows root-level decks and folders when no folder is being browsed', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} />);
    expect(screen.getByRole('button', { name: /^my folder$/i })).toBeInTheDocument();
    expect(screen.getByText('Root Deck')).toBeInTheDocument();
    expect(screen.queryByText('Folder Deck')).not.toBeInTheDocument();
  });

  it('calls onBrowseFolder with the folder when a folder row is clicked', () => {
    const onBrowseFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} onBrowseFolder={onBrowseFolder} />);
    fireEvent.click(screen.getByRole('button', { name: /^my folder$/i }));
    expect(onBrowseFolder).toHaveBeenCalledWith(folder);
  });

  it("shows only the browsed folder's decks, not root decks or other folders, when browsing", () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} browsedFolder={folder} />);
    expect(screen.getByText('Folder Deck')).toBeInTheDocument();
    expect(screen.queryByText('Root Deck')).not.toBeInTheDocument();
    // The only folder button present is the back control; no clickable folder row is rendered in the list.
    expect(screen.getAllByRole('button', { name: /my folder/i })).toHaveLength(1);
  });

  it('does not show "New folder" while browsing a folder', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} browsedFolder={folder} />);
    expect(screen.queryByText('New folder')).not.toBeInTheDocument();
  });

  it('shows a back control with the folder name while browsing', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} browsedFolder={folder} />);
    expect(screen.getByRole('button', { name: /my folder/i })).toBeInTheDocument();
  });

  it('calls onBrowseFolder with null when the back control is clicked', () => {
    const onBrowseFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} browsedFolder={folder} onBrowseFolder={onBrowseFolder} />);
    fireEvent.click(screen.getByRole('button', { name: /my folder/i }));
    expect(onBrowseFolder).toHaveBeenCalledWith(null);
  });
});

describe.each(['compare', 'compare-multi'] as const)('DrivePickerModal – browsing a folder in %s mode', (mode) => {
  const folder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const rootDeck = { id: 'd1', name: 'Root Deck', mimeType: 'application/json', parents: ['appDataFolder'] };
  const folderDeck = { id: 'd2', name: 'Folder Deck', mimeType: 'application/json', parents: ['f1'] };
  const driveFiles = [folder, rootDeck, folderDeck];

  it('only shows root-level decks and folders when no folder is being browsed', () => {
    render(<DrivePickerModal {...baseProps} mode={mode} driveFiles={driveFiles} />);
    expect(screen.getByRole('button', { name: /^my folder$/i })).toBeInTheDocument();
    expect(screen.getByText('Root Deck')).toBeInTheDocument();
    expect(screen.queryByText('Folder Deck')).not.toBeInTheDocument();
  });

  it('navigates into a folder and shows its decks, hiding root decks', () => {
    const onBrowseFolder = jest.fn();
    const { rerender } = render(<DrivePickerModal {...baseProps} mode={mode} driveFiles={driveFiles} onBrowseFolder={onBrowseFolder} />);
    fireEvent.click(screen.getByRole('button', { name: /^my folder$/i }));
    expect(onBrowseFolder).toHaveBeenCalledWith(folder);

    rerender(<DrivePickerModal {...baseProps} mode={mode} driveFiles={driveFiles} browsedFolder={folder} />);
    expect(screen.getByText('Folder Deck')).toBeInTheDocument();
    expect(screen.queryByText('Root Deck')).not.toBeInTheDocument();
  });

  it('shows a back-to-root control that calls onBrowseFolder with null', () => {
    const onBrowseFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode={mode} driveFiles={driveFiles} browsedFolder={folder} onBrowseFolder={onBrowseFolder} />);
    fireEvent.click(screen.getByRole('button', { name: /my folder/i }));
    expect(onBrowseFolder).toHaveBeenCalledWith(null);
  });

  it('does not render rename or delete controls on a folder row', () => {
    render(<DrivePickerModal {...baseProps} mode={mode} driveFiles={driveFiles} />);
    expect(screen.queryByRole('button', { name: /rename my folder/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete my folder/i })).not.toBeInTheDocument();
  });

  it('does not render a "New folder" control', () => {
    render(<DrivePickerModal {...baseProps} mode={mode} driveFiles={driveFiles} browsedFolder={folder} />);
    expect(screen.queryByText('New folder')).not.toBeInTheDocument();
  });
});

describe('DrivePickerModal – compare-multi selection persists across folder navigation', () => {
  const folder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const rootDeck = { id: 'd1', name: 'Root Deck', mimeType: 'application/json', parents: ['appDataFolder'] };
  const folderDeck = { id: 'd2', name: 'Folder Deck', mimeType: 'application/json', parents: ['f1'] };
  const driveFiles = [folder, rootDeck, folderDeck];

  it('keeps a root deck checked and counted after navigating into and back out of a folder', () => {
    const { rerender } = render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /select root deck/i }));
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    rerender(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} browsedFolder={folder} />);
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /select root deck/i })).not.toBeInTheDocument();

    rerender(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    expect(screen.getByRole('checkbox', { name: /select root deck/i })).toBeChecked();
    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });
});

describe('DrivePickerModal – moving a deck via the folder-picker modal in load mode', () => {
  const folder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const rootDeck = { id: 'd1', name: 'Root Deck', mimeType: 'application/json', parents: ['appDataFolder'] };
  const folderDeck = { id: 'd2', name: 'Folder Deck', mimeType: 'application/json', parents: ['f1'] };
  const driveFiles = [folder, rootDeck, folderDeck];

  it('renders a move icon button per deck row and no folder indicator on the row itself', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} />);
    expect(screen.getByRole('button', { name: /move root deck/i })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /move/i })).not.toBeInTheDocument();
  });

  it('does not render a move button outside load mode', () => {
    render(<DrivePickerModal {...baseProps} mode="compare" driveFiles={driveFiles} />);
    expect(screen.queryByRole('button', { name: /move root deck/i })).not.toBeInTheDocument();
  });

  it('opens a destination modal listing root and every folder, regardless of the browsed view', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} browsedFolder={folder} />);
    fireEvent.click(screen.getByRole('button', { name: /move folder deck/i }));

    expect(screen.getByText('Move "Folder Deck"')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move to Root' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move to My Folder' })).toBeInTheDocument();
  });

  it('calls onMoveFile with the chosen destination and closes the modal', () => {
    const onMoveFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} onMoveFile={onMoveFile} />);
    fireEvent.click(screen.getByRole('button', { name: /move root deck/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Move to My Folder' }));

    expect(onMoveFile).toHaveBeenCalledWith(rootDeck, 'f1');
    expect(screen.queryByText('Move "Root Deck"')).not.toBeInTheDocument();
  });

  it('does not call onMoveFile when the chosen destination matches the current folder', () => {
    const onMoveFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} onMoveFile={onMoveFile} />);
    fireEvent.click(screen.getByRole('button', { name: /move root deck/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Move to Root' }));

    expect(onMoveFile).not.toHaveBeenCalled();
  });

  it('closes the destination modal via the close button without calling onMoveFile', () => {
    const onMoveFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} onMoveFile={onMoveFile} />);
    fireEvent.click(screen.getByRole('button', { name: /move root deck/i }));
    expect(screen.getByText('Move "Root Deck"')).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('dialog', { name: 'Move Root Deck' })).getByRole('button', { name: 'Close panel' }));

    expect(onMoveFile).not.toHaveBeenCalled();
    expect(screen.queryByText('Move "Root Deck"')).not.toBeInTheDocument();
  });
});

describe('DrivePickerModal – creating a folder in load mode', () => {
  it('shows a "New folder" control in load mode', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[]} />);
    expect(screen.getByText('New folder')).toBeInTheDocument();
  });

  it('does not show a "New folder" control outside load mode', () => {
    render(<DrivePickerModal {...baseProps} mode="compare" driveFiles={[]} />);
    expect(screen.queryByText('New folder')).not.toBeInTheDocument();
  });

  it('creates a folder via the inline new-folder control', () => {
    const onCreateFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[]} onCreateFolder={onCreateFolder} />);

    fireEvent.click(screen.getByText('New folder'));
    const input = screen.getByRole('textbox', { name: /new folder name/i });
    fireEvent.change(input, { target: { value: 'My Archive' } });
    fireEvent.click(screen.getByRole('button', { name: /save new folder/i }));

    expect(onCreateFolder).toHaveBeenCalledWith('My Archive');
    expect(screen.queryByRole('textbox', { name: /new folder name/i })).not.toBeInTheDocument();
  });

  it('cancels creating a folder without calling onCreateFolder', () => {
    const onCreateFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[]} onCreateFolder={onCreateFolder} />);

    fireEvent.click(screen.getByText('New folder'));
    fireEvent.change(screen.getByRole('textbox', { name: /new folder name/i }), { target: { value: 'Discard me' } });
    fireEvent.click(screen.getByRole('button', { name: /cancel new folder/i }));

    expect(onCreateFolder).not.toHaveBeenCalled();
    expect(screen.getByText('New folder')).toBeInTheDocument();
  });

  it('does not call onCreateFolder with a blank name', () => {
    const onCreateFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[]} onCreateFolder={onCreateFolder} />);

    fireEvent.click(screen.getByText('New folder'));
    fireEvent.change(screen.getByRole('textbox', { name: /new folder name/i }), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /save new folder/i }));

    expect(onCreateFolder).not.toHaveBeenCalled();
  });
});

describe('DrivePickerModal – compare mode', () => {
  const driveFiles = [{ id: '1', name: 'Drive Deck' }];

  it('does not render the pile-subset select in compare mode', () => {
    render(<DrivePickerModal {...baseProps} mode="compare" driveFiles={driveFiles} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('renders the pile-subset select and move icon button in load mode (default)', () => {
    render(<DrivePickerModal {...baseProps} driveFiles={driveFiles} />);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /move drive deck/i })).toBeInTheDocument();
  });

  it('calls loadDriveFile with no piles argument when a file is opened in compare mode', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="compare" driveFiles={driveFiles} loadDriveFile={loadDriveFile} />);
    fireEvent.click(screen.getByRole('button', { name: 'Load Drive Deck' }));
    expect(loadDriveFile).toHaveBeenCalledWith(driveFiles[0]);
    expect(loadDriveFile.mock.calls[0]).toHaveLength(1);
  });

  it('shows a "Compare deck" title in compare mode', () => {
    render(<DrivePickerModal {...baseProps} mode="compare" driveFiles={driveFiles} />);
    expect(screen.getByText('Compare deck')).toBeInTheDocument();
    expect(screen.queryByText('Your decks')).not.toBeInTheDocument();
  });
});

describe('DrivePickerModal – compare-multi mode', () => {
  const driveFiles = [
    { id: '1', name: 'Deck One' },
    { id: '2', name: 'Deck Two' },
    { id: '3', name: 'Deck Three' },
    { id: '4', name: 'Deck Four' },
    { id: '5', name: 'Deck Five' },
    { id: '6', name: 'Deck Six' },
  ];

  it('shows a "Compare decks" title', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    expect(screen.getByText('Compare decks')).toBeInTheDocument();
    expect(screen.queryByText('Your decks')).not.toBeInTheDocument();
  });

  it('renders a checkbox per file instead of the pile-subset select or open button', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(driveFiles.length);
  });

  it('updates the "N selected" indicator as checkboxes are toggled', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    expect(screen.getByText('0 selected')).toBeInTheDocument();

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    expect(screen.getByText('2 selected')).toBeInTheDocument();

    fireEvent.click(checkboxes[0]);
    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });

  it('prevents checking a 6th file once 5 are selected', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    const checkboxes = screen.getAllByRole('checkbox');
    checkboxes.slice(0, 5).forEach((cb) => fireEvent.click(cb));
    expect(screen.getByText('5 selected')).toBeInTheDocument();

    fireEvent.click(checkboxes[5]);
    expect(screen.getByText('5 selected')).toBeInTheDocument();
    expect(checkboxes[5]).not.toBeChecked();
  });

  it('enables the confirm button at 0, 1, and 2-5 selections', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    const checkboxes = screen.getAllByRole('checkbox');

    expect(screen.getByRole('button', { name: /compare 0 decks/i })).toBeEnabled();

    fireEvent.click(checkboxes[0]);
    expect(screen.getByRole('button', { name: /compare 1 deck/i })).toBeEnabled();

    fireEvent.click(checkboxes[1]);
    expect(screen.getByRole('button', { name: /compare 2 decks/i })).toBeEnabled();
  });

  it('confirms with an empty selection', () => {
    const onConfirmSelection = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} onConfirmSelection={onConfirmSelection} />);

    fireEvent.click(screen.getByRole('button', { name: /compare 0 decks/i }));

    expect(onConfirmSelection).toHaveBeenCalledWith([]);
  });

  it('confirms with a single selected file', () => {
    const onConfirmSelection = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} onConfirmSelection={onConfirmSelection} />);

    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: /compare 1 deck/i }));

    expect(onConfirmSelection).toHaveBeenCalledWith([driveFiles[0]]);
  });

  it('confirms with the full list of selected files and closes', () => {
    const onConfirmSelection = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} onConfirmSelection={onConfirmSelection} />);
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[2]);

    fireEvent.click(screen.getByRole('button', { name: /compare 2 decks/i }));

    expect(onConfirmSelection).toHaveBeenCalledWith([driveFiles[0], driveFiles[2]]);
  });

  it('does not render a delete button per file', () => {
    render(<DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} />);
    // Only the backdrop, the X and the confirm-selection button should be buttons; no per-file delete buttons.
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('pre-checks files passed in preSelectedFiles', () => {
    render(
      <DrivePickerModal {...baseProps} mode="compare-multi" driveFiles={driveFiles} preSelectedFiles={[driveFiles[0], driveFiles[1]]} />,
    );
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).toBeChecked();
    expect(checkboxes[2]).not.toBeChecked();
  });
});

describe('DrivePickerModal – reports mode', () => {
  const driveFiles = [
    { id: '1', name: 'Report One' },
    { id: '2', name: 'Report Two' },
  ];

  it('shows a "Your Reports" title', () => {
    render(<DrivePickerModal {...baseProps} mode="reports" driveFiles={driveFiles} />);
    expect(screen.getByText('Your Reports')).toBeInTheDocument();
  });

  it('does not render the pile-subset select or checkboxes', () => {
    render(<DrivePickerModal {...baseProps} mode="reports" driveFiles={driveFiles} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('calls loadDriveFile with no piles argument when a report is loaded', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="reports" driveFiles={driveFiles} loadDriveFile={loadDriveFile} />);
    fireEvent.click(screen.getByRole('button', { name: /load report one/i }));
    expect(loadDriveFile).toHaveBeenCalledWith(driveFiles[0]);
    expect(loadDriveFile.mock.calls[0]).toHaveLength(1);
  });

  it('renames a report via the inline rename control', () => {
    const onRenameFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="reports" driveFiles={driveFiles} onRenameFile={onRenameFile} />);

    fireEvent.click(screen.getByRole('button', { name: /rename report one/i }));
    const input = screen.getByRole('textbox', { name: /rename report one/i });
    fireEvent.change(input, { target: { value: 'Renamed Report' } });
    fireEvent.click(screen.getByRole('button', { name: /save name for report one/i }));

    expect(onRenameFile).toHaveBeenCalledWith(driveFiles[0], 'Renamed Report');
    expect(screen.queryByRole('textbox', { name: /rename report one/i })).not.toBeInTheDocument();
  });

  it('cancels a rename without calling onRenameFile', () => {
    const onRenameFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="reports" driveFiles={driveFiles} onRenameFile={onRenameFile} />);

    fireEvent.click(screen.getByRole('button', { name: /rename report one/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /rename report one/i }), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: /cancel rename/i }));

    expect(onRenameFile).not.toHaveBeenCalled();
    expect(screen.getByText('Report One')).toBeInTheDocument();
  });
});

describe('DrivePickerModal – layer (#897)', () => {
  // The practice table's pile count badges sit at `z-[140]`, and the splash of its game menu at
  // `z-[160]`. At `z-50` the badges drew through the picker.
  it('stacks the picker above the pile count badges and the menu splash', () => {
    const { container } = render(<DrivePickerModal {...baseProps} />);
    const zIndex = (container.firstElementChild as HTMLElement).className.match(/\bz-\[(\d+)\]/);
    expect(zIndex).not.toBeNull();
    expect(Number(zIndex![1])).toBeGreaterThan(160);
  });
});

describe('DrivePickerModal – the Championship decks folder (#1310)', () => {
  const championshipDeck = (event: string, deckName: string, player: string) => ({
    event,
    tournamentId: 1,
    deckId: 2,
    deckName,
    player,
    file: `${event} - ${deckName} - ${player}.txt`,
    source: 'https://www.trekcc.org/decklists/?mode=viewdeck&deckID=2',
    authorizedUse: false,
  });
  const ledos = championshipDeck('2026 Worlds Day One', 'Common Ledos Deck', 'Michael Van Breemen');
  const borg = championshipDeck('2026 Trek Masters', 'Big Borg Worlds', 'Eric R');
  const championshipEvents = [
    { event: '2026 Trek Masters', decks: [borg] },
    { event: '2026 Worlds Day One', decks: [ledos] },
  ];
  const gatedProps = { ...baseProps, showChampionshipDecks: true, championshipEvents };
  const driveFolder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const driveDeck = { id: 'd1', name: 'Drive Deck', parents: ['appDataFolder'] };

  it('lists the folder at the root in load mode, and no "no files found"', () => {
    render(<DrivePickerModal {...gatedProps} />);
    expect(screen.getByRole('button', { name: 'Championship decks' })).toBeInTheDocument();
    expect(screen.queryByText('no files found')).not.toBeInTheDocument();
  });

  it('lists one folder per event in order, and the deck name and player inside an event', () => {
    render(<DrivePickerModal {...gatedProps} driveFiles={[driveFolder, driveDeck]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    const events = screen.getAllByRole('button').map((b) => b.textContent);
    expect(events.indexOf('2026 Trek Masters')).toBeLessThan(events.indexOf('2026 Worlds Day One'));
    expect(screen.queryByText('Drive Deck')).not.toBeInTheDocument();
    expect(screen.queryByText('My Folder')).not.toBeInTheDocument();
    expect(screen.queryByText('New folder')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    expect(screen.getByText('Common Ledos Deck')).toBeInTheDocument();
    expect(screen.getByText(/Michael Van Breemen/)).toBeInTheDocument();
    expect(screen.queryByText('Big Borg Worlds')).not.toBeInTheDocument();
  });

  it('goes back from an event to the folder, and from the folder to the root', () => {
    render(<DrivePickerModal {...gatedProps} driveFiles={[driveDeck]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    expect(screen.getByRole('button', { name: '2026 Trek Masters' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    expect(screen.getByText('Drive Deck')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Championship decks' })).toBeInTheDocument();
  });

  it('shows no delete, rename or move action on a championship row', () => {
    render(<DrivePickerModal {...gatedProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    expect(screen.queryByRole('button', { name: /^(Rename|Delete)/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    const row = screen.getByTestId('championship-deck-row');
    const labels = Array.from(row.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['Load Common Ledos Deck - Michael Van Breemen']);
  });

  it('never lists the championship folders as Move destinations', () => {
    render(<DrivePickerModal {...gatedProps} driveFiles={[driveFolder, driveDeck]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Drive Deck' }));
    expect(screen.getByRole('button', { name: 'Move to My Folder' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Move to (Championship decks|2026)/ })).not.toBeInTheDocument();
  });

  it('loads a deck by its championship id with the chosen pile', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...gatedProps} loadDriveFile={loadDriveFile} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    const label = 'Common Ledos Deck - Michael Van Breemen';
    fireEvent.click(screen.getByRole('button', { name: `Load ${label}` }));
    const id = `championship:${ledos.file}`;
    const name = 'Common Ledos Deck - Michael Van Breemen - 2026 Worlds Day One';
    expect(loadDriveFile).toHaveBeenLastCalledWith({ id, name }, undefined);
    fireEvent.change(screen.getByRole('combobox', { name: `Load mode for ${label}` }), { target: { value: 'mission' } });
    fireEvent.click(screen.getByRole('button', { name: `Load ${label}` }));
    expect(loadDriveFile).toHaveBeenLastCalledWith({ id, name }, ['mission']);
  });

  it('shows no folder in reports mode', () => {
    render(<DrivePickerModal {...gatedProps} mode="reports" />);
    expect(screen.queryByText('Championship decks')).not.toBeInTheDocument();
  });

  it.each(['compare', 'compare-multi'] as const)('lists the folder, its events and decks in %s mode (#1311)', (mode) => {
    render(<DrivePickerModal {...gatedProps} mode={mode} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    expect(screen.getByText('Common Ledos Deck')).toBeInTheDocument();
    expect(screen.getByText(/Michael Van Breemen/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Rename|Delete|Move)/ })).not.toBeInTheDocument();
  });

  it('loads a Championship deck under its title in compare mode, with no pile choice (#1311)', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...gatedProps} mode="compare" loadDriveFile={loadDriveFile} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load Common Ledos Deck - Michael Van Breemen' }));
    expect(loadDriveFile).toHaveBeenCalledWith({
      id: `championship:${ledos.file}`,
      name: 'Common Ledos Deck - Michael Van Breemen - 2026 Worlds Day One',
    });
  });

  it('confirms the checked Championship decks with the Drive decks in compare-multi mode (#1311)', () => {
    const onConfirmSelection = jest.fn();
    render(<DrivePickerModal {...gatedProps} mode="compare-multi" driveFiles={[driveDeck]} onConfirmSelection={onConfirmSelection} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Drive Deck' }));
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Common Ledos Deck - Michael Van Breemen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare 2 decks' }));
    expect(onConfirmSelection).toHaveBeenCalledWith([
      driveDeck,
      { id: `championship:${ledos.file}`, name: 'Common Ledos Deck - Michael Van Breemen - 2026 Worlds Day One' },
    ]);
  });

  it('checks a pre-selected Championship deck again, and keeps it on confirm (#1311)', () => {
    const onConfirmSelection = jest.fn();
    const borgRef = { id: `championship:${borg.file}`, name: 'Big Borg Worlds - Eric R - 2026 Trek Masters' };
    render(<DrivePickerModal {...gatedProps} mode="compare-multi" preSelectedFiles={[borgRef]} onConfirmSelection={onConfirmSelection} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Trek Masters' }));
    expect(screen.getByRole('checkbox', { name: 'Select Big Borg Worlds - Eric R' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Compare 1 deck' }));
    expect(onConfirmSelection).toHaveBeenCalledWith([borgRef]);
  });

  it('checks the row of a pre-selected old tournament: id, and confirms it under the new id (#1326)', () => {
    const onConfirmSelection = jest.fn();
    const name = 'Big Borg Worlds - Eric R - 2026 Trek Masters';
    render(
      <DrivePickerModal
        {...gatedProps}
        mode="compare-multi"
        preSelectedFiles={[{ id: `tournament:${borg.file}`, name }]}
        onConfirmSelection={onConfirmSelection}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Trek Masters' }));
    expect(screen.getByRole('checkbox', { name: 'Select Big Borg Worlds - Eric R' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Compare 1 deck' }));
    expect(onConfirmSelection).toHaveBeenCalledWith([{ id: `championship:${borg.file}`, name }]);
  });

  it('keeps a pre-selected Championship deck on confirm before the index loads (#1311)', () => {
    const onConfirmSelection = jest.fn();
    const borgRef = { id: `championship:${borg.file}`, name: 'Big Borg Worlds - Eric R - 2026 Trek Masters' };
    render(
      <DrivePickerModal
        {...gatedProps}
        championshipEvents={[]}
        mode="compare-multi"
        preSelectedFiles={[borgRef]}
        onConfirmSelection={onConfirmSelection}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Compare 1 deck' }));
    expect(onConfirmSelection).toHaveBeenCalledWith([borgRef]);
  });

  it('shows no folder with the gate off', () => {
    render(<DrivePickerModal {...baseProps} championshipEvents={championshipEvents} />);
    expect(screen.queryByText('Championship decks')).not.toBeInTheDocument();
    expect(screen.getByText('no files found')).toBeInTheDocument();
  });

  it('shows the folder below the sign-in rows to a signed-out user, and loads a deck from it (#1327)', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...gatedProps} isSignedIn={false} hasDriveScope={false} loadDriveFile={loadDriveFile} />);
    expect(screen.getByText(/sign in with google/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    expect(screen.queryByText(/sign in with google/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    fireEvent.click(screen.getByRole('button', { name: 'Load Common Ledos Deck - Michael Van Breemen' }));
    expect(loadDriveFile).toHaveBeenCalledWith(expect.objectContaining({ id: `championship:${ledos.file}` }), undefined);
  });

  it('shows the folder to a signed-in user without Drive scope, in compare mode too (#1327)', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...gatedProps} mode="compare" hasDriveScope={false} loadDriveFile={loadDriveFile} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Trek Masters' }));
    fireEvent.click(screen.getByRole('button', { name: /^Load / }));
    expect(loadDriveFile).toHaveBeenCalledWith(expect.objectContaining({ id: `championship:${borg.file}` }));
  });

  it('lets a signed-out user compare Championship decks in compare-multi mode (#1327)', () => {
    const onConfirmSelection = jest.fn();
    render(
      <DrivePickerModal
        {...gatedProps}
        mode="compare-multi"
        isSignedIn={false}
        hasDriveScope={false}
        onConfirmSelection={onConfirmSelection}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Trek Masters' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: '2026 Trek Masters' }));
    fireEvent.click(screen.getByRole('button', { name: '2026 Worlds Day One' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /compare 2 decks/i }));
    expect(onConfirmSelection).toHaveBeenCalledWith([
      expect.objectContaining({ id: `championship:${borg.file}` }),
      expect.objectContaining({ id: `championship:${ledos.file}` }),
    ]);
  });

  it('shows no folder to a signed-out user when it holds no deck for them', () => {
    render(<DrivePickerModal {...baseProps} isSignedIn={false} hasDriveScope={false} showChampionshipDecks={false} />);
    expect(screen.getByText(/sign in with google/i)).toBeInTheDocument();
    expect(screen.queryByText('Championship decks')).not.toBeInTheDocument();
  });
});

describe('DrivePickerModal – the Beginner decks folder (#1323)', () => {
  const beginnerDeck = (deckName: string, complexity: number, style: string) => ({
    deckId: 1,
    deckName,
    player: 'Lucas Thompson',
    file: `${deckName} - Lucas Thompson.txt`,
    source: 'https://www.trekcc.org/decklists/?mode=viewdeck&deckID=1',
    complexity,
    style,
    article: 'An article',
    articleUrl: 'https://www.trekcc.org/articles/?viewArticle=1',
    authorizedUse: true,
  });
  const klingon = beginnerDeck('Klingon Beginner Deck', 1, 'Mission Solver/Speed');
  const tng = beginnerDeck('TNG Beginner Deck', 3, 'Mission Solver/Midrange');
  const klingonId = `beginner:${klingon.file}`;
  const klingonTitle = 'Klingon Beginner Deck - Lucas Thompson';
  const ledos = {
    event: '2026 Worlds Day One',
    tournamentId: 1,
    deckId: 2,
    deckName: 'Common Ledos Deck',
    player: 'Michael Van Breemen',
    file: '2026 Worlds Day One - Common Ledos Deck - Michael Van Breemen.txt',
    source: 'https://www.trekcc.org/decklists/?mode=viewdeck&deckID=2',
    authorizedUse: false,
  };
  const gatedProps = { ...baseProps, showBeginnerDecks: true, beginnerDecks: [klingon, tng] };
  const driveFolder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const driveDeck = { id: 'd1', name: 'Drive Deck', parents: ['appDataFolder'] };

  it.each(['load', 'compare', 'compare-multi'] as const)('lists the folder at the root in %s mode', (mode) => {
    render(<DrivePickerModal {...gatedProps} mode={mode} />);
    expect(screen.getByRole('button', { name: 'Beginner decks' })).toBeInTheDocument();
    expect(screen.queryByText('no files found')).not.toBeInTheDocument();
  });

  it('shows no folder in reports mode, inside a Drive folder, or with the gate off', () => {
    const { unmount } = render(<DrivePickerModal {...gatedProps} mode="reports" />);
    expect(screen.queryByText('Beginner decks')).not.toBeInTheDocument();
    unmount();
    const browsed = render(<DrivePickerModal {...gatedProps} driveFiles={[driveFolder]} browsedFolder={driveFolder} />);
    expect(screen.queryByText('Beginner decks')).not.toBeInTheDocument();
    browsed.unmount();
    render(<DrivePickerModal {...baseProps} beginnerDecks={[klingon]} />);
    expect(screen.queryByText('Beginner decks')).not.toBeInTheDocument();
    expect(screen.getByText('no files found')).toBeInTheDocument();
  });

  it('lists the decks flat with their name, level and style, and goes back to the root', () => {
    render(<DrivePickerModal {...gatedProps} driveFiles={[driveFolder, driveDeck]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    const rows = screen.getAllByTestId('beginner-deck-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Klingon Beginner Deck — Level 1 · Mission Solver/Speed');
    expect(rows[1]).toHaveTextContent('TNG Beginner Deck — Level 3 · Mission Solver/Midrange');
    expect(screen.queryByText('Drive Deck')).not.toBeInTheDocument();
    expect(screen.queryByText('My Folder')).not.toBeInTheDocument();
    expect(screen.queryByText('New folder')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    expect(screen.getByText('Drive Deck')).toBeInTheDocument();
    expect(screen.queryByTestId('beginner-deck-row')).not.toBeInTheDocument();
  });

  it('shows please wait while the list is empty', () => {
    render(<DrivePickerModal {...gatedProps} beginnerDecks={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    expect(screen.getByText('please wait...')).toBeInTheDocument();
  });

  it('gives a row only the Load button, and no link', () => {
    render(<DrivePickerModal {...gatedProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    const row = screen.getAllByTestId('beginner-deck-row')[0];
    const labels = Array.from(row.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['Load Klingon Beginner Deck']);
    expect(row.querySelector('a')).toBeNull();
  });

  it('never lists the folder as a Move destination', () => {
    render(<DrivePickerModal {...gatedProps} driveFiles={[driveFolder, driveDeck]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Drive Deck' }));
    expect(screen.queryByRole('button', { name: 'Move to Beginner decks' })).not.toBeInTheDocument();
  });

  it('loads a deck by its beginner id with the chosen pile', () => {
    const loadDriveFile = jest.fn();
    render(<DrivePickerModal {...gatedProps} loadDriveFile={loadDriveFile} />);
    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Load Klingon Beginner Deck' }));
    expect(loadDriveFile).toHaveBeenLastCalledWith({ id: klingonId, name: klingonTitle }, undefined);
    fireEvent.change(screen.getByRole('combobox', { name: 'Load mode for Klingon Beginner Deck' }), { target: { value: 'mission' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load Klingon Beginner Deck' }));
    expect(loadDriveFile).toHaveBeenLastCalledWith({ id: klingonId, name: klingonTitle }, ['mission']);
  });

  it('confirms the checked Beginner decks with the Drive decks in compare-multi mode', () => {
    const onConfirmSelection = jest.fn();
    render(<DrivePickerModal {...gatedProps} mode="compare-multi" driveFiles={[driveDeck]} onConfirmSelection={onConfirmSelection} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Drive Deck' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Klingon Beginner Deck' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare 2 decks' }));
    expect(onConfirmSelection).toHaveBeenCalledWith([driveDeck, { id: klingonId, name: klingonTitle }]);
  });

  it('keeps a pre-selected Beginner deck on confirm before the index loads', () => {
    const onConfirmSelection = jest.fn();
    const ref = { id: klingonId, name: klingonTitle };
    render(
      <DrivePickerModal
        {...gatedProps}
        beginnerDecks={[]}
        mode="compare-multi"
        preSelectedFiles={[ref]}
        onConfirmSelection={onConfirmSelection}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Compare 1 deck' }));
    expect(onConfirmSelection).toHaveBeenCalledWith([ref]);
  });

  it('lists the Championship decks folder beside it, and each opens on its own', () => {
    render(<DrivePickerModal {...gatedProps} showChampionshipDecks championshipEvents={[{ event: ledos.event, decks: [ledos] }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    expect(screen.queryByRole('button', { name: 'Beginner decks' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: ledos.event }));
    expect(screen.getByTestId('championship-deck-row')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: ledos.event }));
    fireEvent.click(screen.getByRole('button', { name: 'Championship decks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
    expect(screen.getAllByTestId('beginner-deck-row')).toHaveLength(2);
    expect(screen.queryByTestId('championship-deck-row')).not.toBeInTheDocument();
  });

  describe('without Drive (#1387)', () => {
    const noDrive = [
      ['signed out', { isSignedIn: false, hasDriveScope: false }],
      ['signed in without the Drive scope', { isSignedIn: true, hasDriveScope: false }],
    ] as const;

    it.each(noDrive)('lists the folder below the sign-in rows and the Championship folder when %s', (_label, auth) => {
      render(
        <DrivePickerModal {...gatedProps} {...auth} showChampionshipDecks championshipEvents={[{ event: ledos.event, decks: [ledos] }]} />,
      );
      const championship = screen.getByRole('button', { name: 'Championship decks' });
      const beginner = screen.getByRole('button', { name: 'Beginner decks' });
      expect(championship.compareDocumentPosition(beginner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getByText(/sign in with google|grant google drive access/i)).toBeInTheDocument();
    });

    it.each(noDrive)('opens the folder in place of the sign-in rows and loads a deck when %s', (_label, auth) => {
      const loadDriveFile = jest.fn();
      render(<DrivePickerModal {...gatedProps} {...auth} loadDriveFile={loadDriveFile} />);
      fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
      expect(screen.getAllByTestId('beginner-deck-row')).toHaveLength(2);
      expect(screen.queryByText(/sign in with google|grant google drive access/i)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Load Klingon Beginner Deck' }));
      expect(loadDriveFile).toHaveBeenLastCalledWith({ id: klingonId, name: klingonTitle }, undefined);
      fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
      expect(screen.queryByTestId('beginner-deck-row')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Beginner decks' })).toBeInTheDocument();
    });

    it('confirms checked decks in compare-multi mode when signed out', () => {
      const onConfirmSelection = jest.fn();
      render(
        <DrivePickerModal
          {...gatedProps}
          isSignedIn={false}
          hasDriveScope={false}
          mode="compare-multi"
          onConfirmSelection={onConfirmSelection}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Beginner decks' }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Select Klingon Beginner Deck' }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Select TNG Beginner Deck' }));
      fireEvent.click(screen.getByRole('button', { name: 'Compare 2 decks' }));
      expect(onConfirmSelection).toHaveBeenCalledWith([
        { id: klingonId, name: klingonTitle },
        { id: `beginner:${tng.file}`, name: 'TNG Beginner Deck - Lucas Thompson' },
      ]);
    });

    it('shows no folder in reports mode when signed out', () => {
      render(<DrivePickerModal {...gatedProps} isSignedIn={false} hasDriveScope={false} mode="reports" />);
      expect(screen.queryByText('Beginner decks')).not.toBeInTheDocument();
    });
  });
});

describe('DrivePickerModal – the shared dialog and Escape (#3130)', () => {
  const folder = { id: 'f1', name: 'My Folder', mimeType: FOLDER_MIME_TYPE, parents: ['appDataFolder'] };
  const rootDeck = { id: 'd1', name: 'Root Deck', mimeType: 'application/json', parents: ['appDataFolder'] };
  const driveFiles = [folder, rootDeck];
  const escape = () => fireEvent.keyDown(window, { key: 'Escape' });

  it('cancels a new folder on the first Escape and closes the picker on the second', () => {
    const onClose = jest.fn();
    const onCreateFolder = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[]} onClose={onClose} onCreateFolder={onCreateFolder} />);
    fireEvent.click(screen.getByText('New folder'));
    fireEvent.change(screen.getByRole('textbox', { name: 'New folder name' }), { target: { value: 'Typed' } });

    escape();
    expect(screen.queryByRole('textbox', { name: 'New folder name' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onCreateFolder).not.toHaveBeenCalled();

    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cancels a rename on the first Escape and closes the picker on the second', () => {
    const onClose = jest.fn();
    const onRenameFile = jest.fn();
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={[folder]} onClose={onClose} onRenameFile={onRenameFile} />);
    fireEvent.click(screen.getByRole('button', { name: /rename my folder/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /rename my folder/i }), { target: { value: 'Changed' } });

    escape();
    expect(screen.queryByRole('textbox', { name: /rename my folder/i })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onRenameFile).not.toHaveBeenCalled();

    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('puts the Move dialog over the picker, and Escape closes Move and leaves the picker open', () => {
    const onClose = jest.fn();
    const z = (el: HTMLElement) => Number(el.className.match(/\bz-\[(\d+)\]/)![1]);
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /move root deck/i }));

    const picker = screen.getByRole('dialog', { name: 'Your decks' });
    const move = screen.getByRole('dialog', { name: 'Move Root Deck' });
    expect(z(screen.getByRole('button', { name: 'Close Move Root Deck' }))).toBeGreaterThan(z(picker));
    expect(z(move)).toBeGreaterThan(z(picker));

    escape();
    expect(screen.queryByRole('dialog', { name: 'Move Root Deck' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Your decks' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('caps the picker at 36rem, as before, so an iPad mini keeps its width (#1396)', () => {
    render(<DrivePickerModal {...baseProps} mode="load" driveFiles={driveFiles} />);
    expect(screen.getByRole('dialog', { name: 'Your decks' }).style.width).toContain('36rem');
  });
});
