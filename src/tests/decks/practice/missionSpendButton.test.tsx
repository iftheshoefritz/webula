import { fireEvent, render, screen } from '@testing-library/react';
import { MissionSpendButton, MissionSpendProvider, type MissionSpendOffer } from '../../../app/decks/practice/MissionSpendContext';
import { TableCardUseProvider } from '../../../app/decks/practice/TableCardUseContext';

const offer = (onPress = jest.fn()): MissionSpendOffer => ({
  label: 'Invented Mission: spend 1 counter to draw 2 cards',
  short: 'Spend 1: draw 2',
  counters: 1,
  onPress,
});

describe('MissionSpendButton (#3261)', () => {
  it('shows the amber icon and the counters, no words of the mission, and names the spend for a screen reader', () => {
    const onPress = jest.fn();
    render(
      <MissionSpendProvider value={new Map([[0, offer(onPress)]])}>
        <MissionSpendButton missionIndex={0} missionId="m" />
      </MissionSpendProvider>,
    );
    const button = screen.getByRole('button', { name: 'Invented Mission: spend 1 counter to draw 2 cards' });
    expect(button).toHaveTextContent(/^1$/);
    expect(button).not.toHaveAttribute('title');
    expect(button.querySelector('svg')).not.toBeNull();
    expect(button.className).toContain('bg-amber-500');
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalled();
  });

  it('sits below the use icon of a mission that offers a use too', () => {
    render(
      <TableCardUseProvider value={new Map([['m', { label: 'Invented Mission: an order', onUse: jest.fn() }]])}>
        <MissionSpendProvider value={new Map([[0, offer()]])}>
          <MissionSpendButton missionIndex={0} missionId="m" />
        </MissionSpendProvider>
      </TableCardUseProvider>,
    );
    expect(screen.getByTestId('mission-spend-0').className).toContain('top-8');
  });

  it('shows nothing for a slot with no offer', () => {
    render(<MissionSpendButton missionIndex={0} missionId="m" />);
    expect(screen.queryByTestId('mission-spend-0')).toBeNull();
  });
});
