// Issue #3109: every control that hides a panel, a carousel or a layout to show the table is the same eye button.
jest.mock('@dnd-kit/core', () => ({
  ...jest.requireActual('@dnd-kit/core'),
  useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
  useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AttemptStrip } from '../../../app/decks/practice/AttemptLayout';
import PileCarousel from '../../../app/decks/practice/PileCarousel';
import { ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';
import type { Attempt, CardInstance, MissionSlot } from '../../../app/decks/practice/tableReducer';

const card = {
  id: 'ev',
  card: { collectorsinfo: 'ev', imagefile: 'ev', type: 'event', name: 'invented event', originalName: 'Invented Event', cost: '2' },
  face: 'up',
} as CardInstance;
const slot: MissionSlot = { ships: [], awayTeam: [], underMission: [] } as any;
const attempt: Attempt = { missionIndex: 0, personnel: 3, subtract: 0, draw: 3, spend: 3, phase: 'face', drawn: 0 };
const noop = () => {};

const CONTROLS: { testId: string; label: string; ui: (onView: () => void) => React.ReactElement }[] = [
  {
    testId: 'pile-carousel-hide',
    label: 'Hide the search to look at the table',
    ui: () => <PileCarousel pile="drawDeck" cards={[card]} onClose={noop} selectedIds={[]} onToggleSelect={noop} onSelectIds={noop} />,
  },
  {
    testId: 'resolving-view-table',
    label: 'Hide the panel to look at the table',
    ui: (onView) => <ResolvingPanel instance={card} hidden={false} escapeActive={false} onDiscard={noop} onViewTable={onView} />,
  },
  {
    testId: 'attempt-view-full-table',
    label: 'View the full table',
    ui: (onView) => (
      <AttemptStrip
        attempt={attempt}
        slot={slot}
        onViewFullTable={onView}
        onEndAttempt={noop}
        canDrawDilemma={false}
        onDrawDilemma={noop}
        onSetPhase={noop}
      />
    ),
  },
];

const buttonOf = ({ testId, ui }: (typeof CONTROLS)[number]) => {
  const { unmount } = render(ui(noop));
  const button = screen.getByTestId(testId);
  const look = { className: button.className, icon: button.innerHTML, text: button.textContent };
  unmount();
  return look;
};

describe('the eye button that shows the table (#3109)', () => {
  it('looks the same in the carousel, the resolving panel and the attempt strip', () => {
    const [carousel, ...others] = CONTROLS.map(buttonOf);
    expect(carousel.icon).toContain('<svg');
    expect(carousel.text).toBe('');
    for (const other of others) expect(other).toEqual(carousel);
  });

  it.each(CONTROLS)('$testId says what it does', ({ testId, label, ui }) => {
    render(ui(noop));
    expect(screen.getByTestId(testId)).toHaveAccessibleName(label);
  });

  it.each(CONTROLS.slice(1))('$testId calls its handler', ({ testId, ui }) => {
    const onView = jest.fn();
    render(ui(onView));
    fireEvent.click(screen.getByTestId(testId));
    expect(onView).toHaveBeenCalledTimes(1);
  });
});
