// #3186: a completion the mission forbids in an attempt tells the player why in the table's notice, a variant of
// `TableConfirm` with one button, not in `window.alert`, which takes the table out of fullscreen on iPadOS.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Dialog from '../../../components/Dialog';
import { useTableConfirm } from '../../../app/decks/practice/TableConfirm';

const MESSAGE = 'Cannot complete: You cannot complete this mission if an invented clause holds.';

// A layer under the notice, as the attempt layout is: Escape must not reach it.
function Harness({ onLowerClose, onClosed }: { onLowerClose: () => void; onClosed: () => void }) {
  const { notice, dialog } = useTableConfirm();
  return (
    <>
      <Dialog onClose={onLowerClose} label="Under" backdropLabel="Close under" testId="under" maxWidth="30rem">
        <button type="button" onClick={() => void notice(MESSAGE).then(onClosed)}>
          Complete
        </button>
      </Dialog>
      {dialog}
    </>
  );
}

function open() {
  const onLowerClose = jest.fn();
  const onClosed = jest.fn();
  render(<Harness onLowerClose={onLowerClose} onClosed={onClosed} />);
  fireEvent.click(screen.getByRole('button', { name: 'Complete' }));
  expect(screen.getByTestId('table-notice')).toHaveTextContent(MESSAGE);
  return { onLowerClose, onClosed };
}

describe('the notice of the practice table (#3186)', () => {
  it('shows the message with one button, OK, and no Cancel', () => {
    open();
    expect(screen.getByTestId('table-notice-ok')).toHaveTextContent('OK');
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.queryByTestId('table-confirm')).toBeNull();
  });

  it.each([
    ['OK', () => fireEvent.click(screen.getByTestId('table-notice-ok'))],
    ['the backdrop', () => fireEvent.click(screen.getByRole('button', { name: 'Close notice' }))],
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
  ])('%s closes it and only it', async (_name, close) => {
    const { onLowerClose, onClosed } = open();
    await act(async () => close());
    expect(screen.queryByTestId('table-notice')).toBeNull();
    expect(screen.getByTestId('under')).toBeInTheDocument();
    expect(onLowerClose).not.toHaveBeenCalled();
    expect(onClosed).toHaveBeenCalledTimes(1);
  });
});
