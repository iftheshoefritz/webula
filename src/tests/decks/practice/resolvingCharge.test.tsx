import React from 'react';
import { act, render, renderHook, screen, within } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { useFloatingCharge, type ChargeChipEntry } from '../../../app/decks/practice/useTurnControls';
import { CHARGE_CHIP_MS, ChargeChip, ResolvingCharge } from '../../../app/decks/practice/TurnCounters';
import { ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import type { RecordCharge } from '../../../app/decks/practice/game/record/facts';

// #3106: while a resolving panel is open, the charge shows as a row inside it, in place of the floating chip.

const charge: RecordCharge = { target: { entry: 0, move: 0, card: 0 }, card: 'Invented Event', draw: false, cost: 2 };
const EVENT: CardInstance = {
  id: 'ev',
  card: { collectorsinfo: 'ev', imagefile: 'ev', type: 'event', name: 'invented event', originalName: 'Invented Event', cost: '2' },
  face: 'up',
} as CardInstance;
const props = {
  charges: [charge],
  warnings: [{ rule: 'unique' as const, title: 'Invented Event' }],
  onCorrect: jest.fn(),
  onRaiseLimit: jest.fn(),
};

describe('the charge in the resolving panel (#3106)', () => {
  it('holds what the chip holds, with its own test id', () => {
    const { unmount } = render(<ChargeChip {...props} open escapeActive onOpen={() => {}} onClose={() => {}} />);
    // The open view is a popover (#3155): its buttons are the content's and the shared X.
    const chip = screen.getByTestId('charge-chip-open');
    const chipButtons = within(chip)
      .getAllByRole('button')
      .map((b) => b.getAttribute('data-testid'))
      .filter((id) => id !== 'panel-close');
    unmount();
    render(<ResolvingCharge {...props} />);
    expect(screen.queryByTestId('charge-chip')).toBeNull();
    const row = screen.getByTestId('resolving-charge');
    expect(row).toHaveAttribute('role', 'status');
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.getAttribute('data-testid')),
    ).toEqual(chipButtons);
    expect(within(row).getByTestId('charge-warning')).toHaveTextContent('Unique: Invented Event is already in play');
  });

  it('shows the row inside the panel of an event with no step, and no middle column without it', () => {
    const panel = (slot?: React.ReactNode) => (
      <DndContext>
        <ResolvingPanel instance={EVENT} hidden={false} escapeActive={false} onDiscard={jest.fn()} onViewTable={jest.fn()} charge={slot} />
      </DndContext>
    );
    const { rerender } = render(panel(<ResolvingCharge {...props} />));
    expect(within(screen.getByTestId('resolving-panel')).getByTestId('resolving-charge')).toBeInTheDocument();
    rerender(panel());
    expect(screen.queryByTestId('resolving-charge')).toBeNull();
    expect(screen.getByTestId('resolving-panel').children).toHaveLength(2);
  });
});

// #3110: the entry outlives the floating chip only while something is in progress, so a later panel never shows the
// charge of an earlier play.
describe('the last charge after the chip timed out (#3110)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = (state: { panelOpen: boolean; inProgress: boolean }) =>
    renderHook(
      (now: { panelOpen: boolean; inProgress: boolean }) => {
        const [chargeChip, setChargeChip] = React.useState<ChargeChipEntry | null>({ entry: 0 });
        return { chargeChip, setChargeChip, floating: useFloatingCharge({ chargeChip, setChargeChip, ...now }) };
      },
      { initialProps: state },
    );
  const wait = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });

  it('drops the entry with nothing in progress', () => {
    const { result } = setup({ panelOpen: false, inProgress: false });
    expect(result.current.floating).toBe(true);
    wait(CHARGE_CHIP_MS);
    expect(result.current).toMatchObject({ floating: false, chargeChip: null });
  });

  it('keeps the entry while the small card shows, and drops it when that ends with the panel closed', () => {
    const { result, rerender } = setup({ panelOpen: false, inProgress: true });
    wait(CHARGE_CHIP_MS);
    expect(result.current).toMatchObject({ floating: false, chargeChip: { entry: 0 } });
    rerender({ panelOpen: false, inProgress: false });
    expect(result.current.chargeChip).toBeNull();
  });

  it('starts the time again with a correction', () => {
    const { result } = setup({ panelOpen: false, inProgress: false });
    wait(CHARGE_CHIP_MS - 100);
    act(() => result.current.setChargeChip((chip) => (chip ? { ...chip } : chip)));
    wait(CHARGE_CHIP_MS - 100);
    expect(result.current.floating).toBe(true);
    wait(200);
    expect(result.current.floating).toBe(false);
  });

  it('does not time out while open, and gives the chip its full time after it closes (#3139)', () => {
    const { result } = setup({ panelOpen: false, inProgress: false });
    act(() => result.current.setChargeChip((chip) => (chip ? { ...chip, open: true } : chip)));
    wait(CHARGE_CHIP_MS * 3);
    expect(result.current).toMatchObject({ floating: true, chargeChip: { entry: 0, open: true } });
    act(() => result.current.setChargeChip((chip) => (chip ? { entry: chip.entry } : chip)));
    wait(CHARGE_CHIP_MS - 100);
    expect(result.current.floating).toBe(true);
    wait(200);
    expect(result.current.floating).toBe(false);
  });

  it('closes the open chip when a panel opens (#3139)', () => {
    const { result, rerender } = setup({ panelOpen: false, inProgress: true });
    act(() => result.current.setChargeChip((chip) => (chip ? { ...chip, open: true } : chip)));
    rerender({ panelOpen: true, inProgress: true });
    expect(result.current.chargeChip).toEqual({ entry: 0 });
  });
});
