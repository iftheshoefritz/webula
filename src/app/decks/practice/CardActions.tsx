'use client';

// The row of card actions of a place (#3132): one list for the grid panel (`CardListPanel`) and the carousel
// (`PileCarousel`), so a crew or an away team offers the same actions whichever view the setting "Choose cards in a
// carousel" opens. `cardActions` decides which actions show, their labels, their order and when each one is
// disabled; `CardActions` draws them as siblings, so each view keeps its own container around them.
//
// The rules:
// - An action shows when the view passes its handler. Stop all, Select all and Select at random show only in a crew
//   or an away team (`placeWide`), whatever the view: the place decides, not the handler.
// - An action that cannot act yet shows disabled, never hidden, so the carousel's row keeps its width as the
//   selection changes. Stop needs a selected personnel; Flip, Download, Discard, Top, Bottom and Remove from game
//   need a selected card.
// - Each action takes the selected ids in the order of `cards`.
// - Shuffle reorders the whole pile and never reads the selection. It is the one action of the `pile` group, so a
//   view can draw it apart: the carousel keeps it in its top bar, so its row still fits at 667×375 (#3124).
// - The actions of `VIEW_ONLY_ACTIONS` show in one view only, each with its reason. The parity test
//   (`cardActionsParity.test.tsx`) reads them from there.
//
// The reveal panel's Reveal top and Reveal bottom, and the carousel's choice mode (Confirm, Choose none, Cancel), are
// not actions on the cards of a place, so they stay in their views.

import React from 'react';
import Button from '../../../components/Button';
import { CardInstance } from './tableReducer';
import { randomSelection, randomlySelectable, selectAllButton, stopButtons } from './stopRules';

// A plain inline icon (not react-icons, the same reasoning `MissionRow.tsx`'s small badge icons
// document): every test that renders this page mocks `react-icons/fa` with an explicit list of
// the icons `page.tsx` itself imports, so a new react-icons import here would need every one of
// those mocks updated too, for a component this small.
export function ShuffleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-3 h-3"
      aria-hidden="true"
    >
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

export type CardActionsView = 'grid' | 'carousel';

export type CardActionKey =
  | 'count'
  | 'clear'
  | 'attempt'
  | 'stop'
  | 'stopAll'
  | 'selectAll'
  | 'selectAtRandom'
  | 'flip'
  | 'download'
  | 'discard'
  | 'top'
  | 'bottom'
  | 'removeFromGame'
  | 'shuffle';

// `row` acts on the selection or on the place's cards; `pile` reorders the pile.
export type CardActionGroup = 'row' | 'pile';

// The actions one view draws and the other does not, and why.
export const VIEW_ONLY_ACTIONS: Partial<Record<CardActionKey, { view: CardActionsView; reason: string }>> = {
  count: {
    view: 'carousel',
    reason: 'The carousel shows one card at a time, so the selection is not in sight; the grid shows a ✓ on each selected card.',
  },
  clear: {
    view: 'carousel',
    reason: 'With the count: the grid deselects a card where it sees it, and its backdrop closes the panel and the selection.',
  },
};

// A place whose personnel the player stops, selects and picks at random as a group: a ship's crew and a mission's
// away team.
export const placeWide = (place: string): boolean => place === 'crew' || place === 'awayTeam';

export interface CardActionsInput {
  view: CardActionsView;
  // The place, a `PanelLocation` or a `CarouselPile`: only `placeWide` reads it.
  place: string;
  cards: CardInstance[];
  selectedIds: string[];
  // The pile Top and Bottom send to, for their labels: "draw deck".
  pileName?: string;
  onSelectIds?: (ids: string[]) => void;
  // Select at random's pick, after the selection takes it: the carousel brings it to the middle.
  onRandomPick?: (id: string) => void;
  onAttempt?: () => void;
  onSetStopped?: (ids: string[], stopped: boolean) => void;
  onFlip?: (ids: string[]) => void;
  onDownload?: (ids: string[]) => void;
  onDiscard?: (ids: string[]) => void;
  onSendToDeck?: (ids: string[], position: 'top' | 'bottom') => void;
  onSetRemovedFromGame?: (ids: string[], removedFromGame: boolean) => void;
  onShuffle?: () => void;
}

export interface CardAction {
  key: CardActionKey;
  group: CardActionGroup;
  label: string;
  disabled: boolean;
  onClick: () => void;
  ariaLabel?: string;
  testId?: string;
}

// The actions a place offers in a view, in their one order.
export function cardActions(input: CardActionsInput): CardAction[] {
  const { view, place, cards, selectedIds, pileName = 'pile', onSelectIds, onSetStopped, onSendToDeck, onSetRemovedFromGame } = input;
  const selected = cards.filter((instance) => selectedIds.includes(instance.id)).map((instance) => instance.id);
  const none = selected.length === 0;
  const { selectedPersonnel, allSelectedStopped, unstoppedPersonnel, stoppedPersonnel, allPersonnelStopped } = stopButtons(
    cards,
    selectedIds,
  );
  const { allSelected, nextSelection } = selectAllButton(cards, selectedIds);
  const allSelectedRemoved = !none && cards.every((instance) => !selected.includes(instance.id) || instance.removedFromGame);
  const group = placeWide(place);
  const onSelection = (action: (ids: string[]) => void) => () => {
    if (!none) action(selected);
  };

  const actions: (CardAction | false | undefined)[] = [
    view === 'carousel' && {
      key: 'count',
      group: 'row',
      label: `${selected.length} selected`,
      disabled: false,
      onClick: () => {},
      testId: 'pile-carousel-count',
    },
    view === 'carousel' &&
      onSelectIds && {
        key: 'clear',
        group: 'row',
        label: 'Clear',
        disabled: none,
        onClick: () => onSelectIds([]),
        testId: 'pile-carousel-clear',
      },
    input.onAttempt && {
      key: 'attempt',
      group: 'row',
      label: 'Attempt',
      disabled: false,
      onClick: input.onAttempt,
      testId: 'attempt-button',
    },
    // Stop (#681) sets every selected personnel to one value: Unstop once each one is stopped.
    onSetStopped && {
      key: 'stop',
      group: 'row',
      label: allSelectedStopped ? 'Unstop' : 'Stop',
      disabled: selectedPersonnel.length === 0,
      onClick: () =>
        onSetStopped(
          selectedPersonnel.map((instance) => instance.id),
          !allSelectedStopped,
        ),
    },
    // Stop all (#995) stops every personnel of the place, with or without a selection, and reads Unstop all once
    // every one is stopped (#1560).
    group &&
      onSetStopped && {
        key: 'stopAll',
        group: 'row',
        label: allPersonnelStopped ? 'Unstop all' : 'Stop all',
        disabled: !allPersonnelStopped && unstoppedPersonnel.length === 0,
        onClick: () =>
          allPersonnelStopped
            ? onSetStopped(
                stoppedPersonnel.map((instance) => instance.id),
                false,
              )
            : onSetStopped(
                unstoppedPersonnel.map((instance) => instance.id),
                true,
              ),
      },
    // Select all (#1781) selects every card of the place, the equipment too, and reads Select none once all are.
    group &&
      onSelectIds && {
        key: 'selectAll',
        group: 'row',
        label: allSelected ? 'Select none' : 'Select all',
        disabled: cards.length === 0,
        onClick: () => onSelectIds(nextSelection),
        testId: 'panel-select-all',
      },
    // Select at random (#3118) adds one unstopped personnel that is not selected yet.
    group &&
      onSelectIds && {
        key: 'selectAtRandom',
        group: 'row',
        label: 'Select at random',
        disabled: randomlySelectable(cards, selectedIds).length === 0,
        onClick: () => {
          const id = randomSelection(cards, selectedIds);
          if (!id) return;
          onSelectIds([...selectedIds, id]);
          input.onRandomPick?.(id);
        },
        testId: 'pile-carousel-select-random',
      },
    input.onFlip && { key: 'flip', group: 'row', label: 'Flip', disabled: none, onClick: onSelection(input.onFlip) },
    input.onDownload && { key: 'download', group: 'row', label: 'Download', disabled: none, onClick: onSelection(input.onDownload) },
    input.onDiscard && { key: 'discard', group: 'row', label: 'Discard', disabled: none, onClick: onSelection(input.onDiscard) },
    onSendToDeck && {
      key: 'top',
      group: 'row',
      label: 'Top',
      disabled: none,
      onClick: onSelection((ids) => onSendToDeck(ids, 'top')),
      ariaLabel: `Selected cards to the top of the ${pileName}`,
    },
    onSendToDeck && {
      key: 'bottom',
      group: 'row',
      label: 'Bottom',
      disabled: none,
      onClick: onSelection((ids) => onSendToDeck(ids, 'bottom')),
      ariaLabel: `Selected cards to the bottom of the ${pileName}`,
    },
    // Remove from game (#1564) reads Return to game once every selected card is removed.
    onSetRemovedFromGame && {
      key: 'removeFromGame',
      group: 'row',
      label: allSelectedRemoved ? 'Return to game' : 'Remove from game',
      disabled: none,
      onClick: onSelection((ids) => onSetRemovedFromGame(ids, !allSelectedRemoved)),
      testId: 'remove-from-game-button',
    },
    // Shuffle (#680) acts on the whole pile, so it is never disabled.
    input.onShuffle && { key: 'shuffle', group: 'pile', label: 'Shuffle', disabled: false, onClick: input.onShuffle },
  ];
  return actions.filter((action): action is CardAction => !!action);
}

const BUTTON_CLASSNAME = 'shrink-0 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed';

// The actions as siblings, with no container: the view's row holds them. `groups` picks the groups to draw.
export default function CardActions({ actions, groups = ['row', 'pile'] }: { actions: CardAction[]; groups?: CardActionGroup[] }) {
  return (
    <>
      {actions
        .filter((action) => groups.includes(action.group))
        .map((action) => {
          if (action.key === 'count') {
            return (
              <span
                key={action.key}
                data-card-action={action.key}
                data-testid={action.testId}
                className="text-3xs text-text-secondary whitespace-nowrap tabular-nums"
              >
                {action.label}
              </span>
            );
          }
          if (action.key === 'clear') {
            // Always laid out, hidden while nothing is selected, so the row keeps its width and stays centred.
            return (
              <button
                key={action.key}
                type="button"
                data-card-action={action.key}
                data-testid={action.testId}
                onClick={action.onClick}
                disabled={action.disabled}
                aria-hidden={action.disabled}
                tabIndex={action.disabled ? -1 : undefined}
                className={`text-3xs underline text-text-secondary px-1 ${action.disabled ? 'invisible' : ''}`}
              >
                {action.label}
              </button>
            );
          }
          return (
            <Button
              key={action.key}
              variant="primary"
              data-card-action={action.key}
              data-testid={action.testId}
              onClick={action.onClick}
              disabled={action.disabled}
              aria-label={action.ariaLabel}
              className={action.key === 'shuffle' ? `${BUTTON_CLASSNAME} flex items-center justify-center gap-1` : BUTTON_CLASSNAME}
            >
              {action.key === 'shuffle' && <ShuffleIcon />}
              {action.label}
            </Button>
          );
        })}
    </>
  );
}
