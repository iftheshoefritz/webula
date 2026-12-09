import { render, screen, fireEvent } from '@testing-library/react';
import { DrivePickerModal } from '../../components/DrivePickerModal';
import type { PendingDriveSave } from '../../lib/pendingDriveSaves';

// The picker offline (#2255): no Drive files, a note that Drive is not available, and the saves
// made offline.

const baseProps = {
  driveFiles: [{ id: 'drive-1', name: 'A Drive deck' }],
  loadDriveFile: jest.fn(),
  deleteDriveFile: jest.fn(),
  inProgress: false,
  onClose: jest.fn(),
  isSignedIn: true,
  hasDriveScope: true,
  onSignIn: jest.fn(),
};

const pending: PendingDriveSave[] = [
  { driveId: null, title: 'Built offline', contents: 'TSV', savedAt: 1 },
  { driveId: 'drive-2', title: 'Edited offline', contents: 'TSV', savedAt: 2 },
];

describe('DrivePickerModal – offline (#2255)', () => {
  it('says Drive is not available and lists no Drive files and no sign-in', () => {
    render(<DrivePickerModal {...baseProps} offline isSignedIn={false} />);
    expect(screen.getByTestId('drive-offline-row')).toHaveTextContent('Google Drive is not available offline.');
    expect(screen.queryByText('A Drive deck')).not.toBeInTheDocument();
    expect(screen.queryByText(/sign in with google/i)).not.toBeInTheDocument();
  });

  it('lists the pending saves and opens one', () => {
    const onLoadPendingSave = jest.fn();
    render(<DrivePickerModal {...baseProps} offline pendingSaves={pending} onLoadPendingSave={onLoadPendingSave} />);
    expect(screen.getAllByTestId('pending-save-row')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Open Edited offline' }));
    expect(onLoadPendingSave).toHaveBeenCalledWith(pending[1]);
  });

  it('lists no pending saves in compare mode', () => {
    render(<DrivePickerModal {...baseProps} mode="compare" offline pendingSaves={pending} />);
    expect(screen.queryByTestId('pending-save-row')).not.toBeInTheDocument();
  });
});
