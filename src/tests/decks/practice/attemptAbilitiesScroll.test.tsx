// Issue #3019: an ability that may name each personnel present shows one button for each, such as U.S.S. Pasteur Medical
// Ship's. They filled the attempt's strip and pushed "Attempt done" off the screen. jsdom draws no layout, so this checks
// the box that scrolls and what is in it; the PR's browser check read the positions.
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import AttemptLayout, { type AttemptAbilityButton } from '../../../app/decks/practice/AttemptLayout';
import type { Attempt, MissionSlot } from '../../../app/decks/practice/tableReducer';
import { computeAttemptChoiceLayout, computeAttemptLayout } from '../../../app/decks/practice/tableScale';

const slot = {
  mission: { id: 'm0', card: { name: 'Moab IV', originalName: 'Moab IV', type: 'mission', imagefile: 'm0' }, face: 'up' },
  ships: [],
  awayTeam: [],
  underMission: [],
} as unknown as MissionSlot;
const attempt: Attempt = { missionIndex: 0, personnel: 20, subtract: 0, draw: 20, spend: 20, phase: 'choose', drawn: 0 };
const noop = () => {};

const renderStrip = (abilities: AttemptAbilityButton[]) => {
  const face = computeAttemptLayout(667, 280, false, 0, 1, { count: 20, space: false });
  render(
    <AttemptLayout
      attempt={attempt}
      slot={slot}
      sizes={{ ...face, choice: computeAttemptChoiceLayout(667, 280, false, 0, 1, face, false) }}
      personnelCount={20}
      desktop={false}
      dilemmaStack={null}
      layoutRef={noop}
      stripRef={noop}
      onViewFullTable={noop}
      onEndAttempt={noop}
      onOpenPile={noop}
      onShipClick={noop}
      onOpenShipRow={noop}
      onOpenPlacedOn={noop}
      onFlipMission={noop}
      onSetMissionCompleted={noop}
      selectedIds={[]}
      onToggleSelect={noop}
      onSelectIds={noop}
      onSetStopped={noop}
      onShuffle={noop}
      moveDestinations={[]}
      onMoveSelection={noop}
      canDrawDilemma
      onDrawDilemma={noop}
      onSetPhase={noop}
      abilities={abilities}
    />,
  );
};

describe('the ability buttons of the attempt strip (#3019)', () => {
  it('scroll in a box of their own that gives way, with the buttons of the attempt outside it', () => {
    renderStrip(
      Array.from({ length: 20 }, (_, i) => ({ key: `a${i}`, cardId: 'ship', label: `Gain a skill (${i})`, title: 'text', onUse: noop })),
    );
    const box = screen.getByTestId('attempt-abilities');
    expect(within(box).getAllByTestId('attempt-ability')).toHaveLength(20);
    expect(box).toHaveClass('min-w-0', 'overflow-x-auto');
    expect(box).not.toContainElement(screen.getByTestId('attempt-view-full-table'));
    expect(box).not.toContainElement(screen.getByRole('button', { name: 'Attempt done' }));
  });

  it('take no room with no ability', () => {
    renderStrip([]);
    expect(screen.queryByTestId('attempt-abilities')).toBeNull();
  });
});
