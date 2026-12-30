import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Popover from '../../components/Popover';

// #3155: a small view that opens from a place on the screen, with the frame of `Dialog`.

function Shown(props: Partial<React.ComponentProps<typeof Popover>>) {
  const [open, setOpen] = React.useState(true);
  return open ? (
    <Popover
      onClose={() => setOpen(false)}
      label="Invented view"
      backdropLabel="Close the invented view"
      title="Invented"
      layer="z-[147]"
      right="12px"
      bottom="80px"
      testId="popover"
      backdropTestId="popover-backdrop"
      {...props}
    >
      <p>Body</p>
    </Popover>
  ) : (
    <p>Closed</p>
  );
}

describe('Popover (#3155)', () => {
  it('sits at the given place, and fits the room left of it and above it', () => {
    render(<Shown width="16rem" />);
    const box = screen.getByRole('dialog', { name: 'Invented view' });
    expect(box.style.right).toBe('12px');
    expect(box.style.bottom).toBe('80px');
    expect(box.style.width).toBe('16rem');
    expect(box.style.maxHeight).toContain('100dvh - 80px - 0.5rem');
    expect(box.style.maxWidth).toContain('100vw - 12px - 0.5rem');
    expect(screen.getByRole('heading', { name: 'Invented' })).toBeInTheDocument();
  });

  it('does not dim unless told to', () => {
    const { unmount } = render(<Shown />);
    expect(screen.getByTestId('popover-backdrop')).not.toHaveClass('bg-black/40');
    unmount();
    render(<Shown dim />);
    expect(screen.getByTestId('popover-backdrop')).toHaveClass('bg-black/40');
  });

  it.each([
    ['the X', () => fireEvent.click(screen.getByRole('button', { name: 'Close panel' }))],
    ['a tap outside', () => fireEvent.click(screen.getByRole('button', { name: 'Close the invented view' }))],
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
  ])('closes by %s', (_, close) => {
    render(<Shown />);
    close();
    expect(screen.getByText('Closed')).toBeInTheDocument();
  });

  it('ignores Escape while hidden or not active', () => {
    const { unmount } = render(<Shown hidden />);
    expect(screen.getByTestId('popover').style.visibility).toBe('hidden');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('popover')).toBeInTheDocument();
    unmount();
    render(<Shown escapeActive={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('popover')).toBeInTheDocument();
  });
});
