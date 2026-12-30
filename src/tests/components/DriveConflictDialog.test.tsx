import { fireEvent, render, screen, within } from '@testing-library/react';
import { DriveConflictDialog } from '../../components/DriveConflictDialog';

// The Drive conflict (#2255) in the shared dialog (#3130): the X, the backdrop and Escape act as Cancel, and never
// overwrite the Drive copy or save a new one.
describe('DriveConflictDialog', () => {
  const setup = () => {
    const props = { deckTitle: 'Invented Deck', onOverwrite: jest.fn(), onSaveUnderTitle: jest.fn(), onCancel: jest.fn() };
    render(<DriveConflictDialog {...props} />);
    return props;
  };

  it('keeps its three actions, in their order, with Overwrite as the danger button', () => {
    setup();
    const footer = within(screen.getByRole('dialog', { name: 'The Drive copy changed' })).getByTestId('dialog-footer');
    expect(
      within(footer)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Save under the new title', 'Overwrite the Drive copy', 'Cancel']);
    expect(screen.getByRole('button', { name: 'Overwrite the Drive copy' })).toHaveClass('bg-danger');
  });

  it.each([
    ['the X', () => fireEvent.click(screen.getByRole('button', { name: 'Close panel' }))],
    ['the backdrop', () => fireEvent.click(screen.getByRole('button', { name: 'Close the Drive conflict' }))],
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
  ])('cancels on %s', (_, close) => {
    const props = setup();
    close();
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onOverwrite).not.toHaveBeenCalled();
    expect(props.onSaveUnderTitle).not.toHaveBeenCalled();
  });

  it('saves under the typed title', () => {
    const props = setup();
    fireEvent.change(screen.getByLabelText('New title'), { target: { value: ' Another ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save under the new title' }));
    expect(props.onSaveUnderTitle).toHaveBeenCalledWith('Another');
  });
});
