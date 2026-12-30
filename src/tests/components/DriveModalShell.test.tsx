import { fireEvent, render, screen } from '@testing-library/react';
import { DriveModalShell } from '../../components/drivePicker/DriveModalShell';

describe('DriveModalShell', () => {
  // #1396: the box was a fraction of the screen, a third of it at `lg`, so an iPad mini drew it
  // about 375 px wide. It is the shared Dialog since #3130, capped at 36rem.
  it('caps the box at 36rem, with no screen fractions', () => {
    render(
      <DriveModalShell title="Load deck" label="Load deck" onClose={jest.fn()} testId="shell">
        <p>content</p>
      </DriveModalShell>,
    );
    const box = screen.getByRole('dialog', { name: 'Load deck' });
    expect(box).toHaveAttribute('data-testid', 'shell');
    expect(box.style.width).toContain('36rem');
    for (const fraction of ['w-11/12', 'lg:w-1/3', 'md:w-1/2', 'sm:w-3/4']) expect(box).not.toHaveClass(fraction);
  });

  it('closes on the X, the backdrop and Escape (#3130)', () => {
    const onClose = jest.fn();
    render(
      <DriveModalShell title="Load deck" label="Load deck" onClose={onClose}>
        <p>content</p>
      </DriveModalShell>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close Load deck' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
