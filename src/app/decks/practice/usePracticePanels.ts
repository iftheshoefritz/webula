import { useState } from 'react';
import { MissionPileName, findInstanceAnywhere, CardInstance, ReorderZone, TableState } from './tableReducer';
import { CarouselPile } from './PileCarousel';
import { PlacedOnGroup, placedOnGroupOf } from './MissionRow';
import { PanelLocation } from './CardListPanel';
import type { Dispatch, SetStateAction } from 'react';

// The zones whose panel `openFlatLocation` tracks: the core and the brig (#640), the draw deck and the
// dilemma pile (#690), the dilemma stack (#733), and the discard pile (#782).
export type FlatPanelLocation = 'core' | 'brig' | 'drawDeck' | 'dilemmaPile' | 'dilemmaStack' | 'discard';

// The two piles whose panel has a Download button (#827), each with the hand its cards go to.
// The same two piles are the ones the table's Shuffle buttons shuffle (`shufflePile`).
export const DOWNLOAD_HAND = { drawDeck: 'hand', dilemmaPile: 'dilemmaHand' } as const;
export type DownloadPile = keyof typeof DOWNLOAD_HAND;

// The panels of the practice table (#2224): the card list panels of the missions, the core, the brig, the piles,
// the dilemma stack, the crews and the ship rows, the reveal panels, the carousel, the panel of placed cards, the
// decklist and the game log. Only one card list panel is open at a time. It holds page state, no game rule.
export interface PracticePanelsArgs {
  pileCarouselOn: boolean;
  attemptViewShows: boolean;
  setGameMenuOpen: Dispatch<SetStateAction<boolean>>;
  table: TableState;
}

export type PracticePanels = ReturnType<typeof usePracticePanels>;

export function usePracticePanels({ pileCarouselOn, attemptViewShows, setGameMenuOpen, table }: PracticePanelsArgs) {
  const { missions, core, brig, drawDeck, dilemmaPile, discard, dilemmaStack } = table;
  // `play` marks the panel a play opened on the cards it revealed (#1738).
  const [openReveal, setOpenReveal] = useState<{ pile: DownloadPile; end: 'top' | 'bottom'; ids: string[]; play?: true } | null>(null);

  const [openPile, setOpenPile] = useState<{ missionIndex: number; pile: MissionPileName } | null>(null);
  // Which of the core's/the brig's own card list panel (#640), or the draw pile's/the dilemma pile's
  // own download panel (#690), is open, if any — only one at a time. Tracked the same way
  // `openPile` tracks a mission's open pile: a piece of UI state with no effect on the table.
  const [openFlatLocation, setOpenFlatLocation] = useState<FlatPanelLocation | null>(null);
  // The dilemma stack mounts only in the attempt view, flat or leaned (#1170, #2247), so its panel closes with it,
  // adjusted during render on the change of `attemptViewShows`.
  const [prevAttemptViewShows, setPrevAttemptViewShows] = useState(attemptViewShows);
  if (attemptViewShows !== prevAttemptViewShows) {
    setPrevAttemptViewShows(attemptViewShows);
    if (!attemptViewShows && openFlatLocation === 'dilemmaStack') setOpenFlatLocation(null);
  }
  // Which ship's crew panel (#664) is open, if any, named by the ship's own instance id (not a
  // mission index, since a ship stays reachable by its own id regardless of which mission's ship
  // row currently holds it — the same reasoning `crewDropId` already follows). Tracked the same
  // way as `openPile`/`openFlatLocation`: a piece of UI state with no effect on the table. A tap on a
  // ship (`handleShipClick` below) opens it.
  const [openCrewShipId, setOpenCrewShipId] = useState<string | null>(null);
  // Whose panel of placed cards (#810) is open, if any, named by that card's own instance id, the same way
  // `openCrewShipId` names a ship. A tap on a card in the core or the brig with cards on it opens it.
  const [openPlacedOnTargetId, setOpenPlacedOnTargetId] = useState<string | null>(null);
  // The group a mission card's badge opened (#1081): only its events or only its dilemmas. Null for
  // a core or brig card, whose panel shows every card placed on it.
  const [openPlacedOnGroup, setOpenPlacedOnGroup] = useState<PlacedOnGroup | null>(null);
  // Which mission's ship-row list panel (#713) is open, if any, named by mission index the same
  // way `openPile` is — only one at a time, tracked the same way as the other three panels
  // below. Opened once a mission's ship row holds more ships than fit without overlap
  // (`MissionRow.tsx`'s `ShipRow`), so every ship on that row stays reachable for a tap and a
  // drag, not just the one on top.
  const [openShipRowMissionIndex, setOpenShipRowMissionIndex] = useState<number | null>(null);
  // The open reveal panel of the draw deck's or the dilemma pile's top or bottom cards (#1070,
  // #1078), if any: the pile, the end of the pile shown, and the ids of the cards revealed so far
  // from that end. The panel shows one end at a time. UI state like the panels above, never saved,
  // and cleared on every close, so the next open starts empty. The panel lists the pile's cards
  // whose ids are here, in pile order, read from the pile on every render. A plain count would
  // show cards the player never revealed once a card goes to the bottom.
  // The cards checked in the currently open card list panel (#677), by id. UI state, scoped to
  // whichever panel is open — only one panel is ever open at a time — and cleared whenever a
  // panel closes, the same as the panels themselves.
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  // The faced dilemma's choice in the carousel (#2250): the revealed dilemma, the preview's text at the tap, its
  // title, and the personnel it lets the player choose, in row order. The page closes it once the choice it
  // serves is gone. Its close keeps the selection, the Resolve's choice.
  const [openChoice, setOpenChoice] = useState<{ dilemmaId: string; title: string; ids: string[] } | null>(null);

  const [decklistOpen, setDecklistOpen] = useState(false);
  const [gameLogOpen, setGameLogOpen] = useState(false);

  // The game menu's Decklist item (#779): closes the menu and opens the read-only deck list.
  const handleDecklistClick = () => {
    setGameMenuOpen(false);
    setDecklistOpen(true);
  };

  // The game log button of the corner column (#1065, #1399): closes the menu, if it is open, and
  // opens the log.
  const handleGameLogClick = () => {
    setGameMenuOpen(false);
    setGameLogOpen(true);
  };

  // A tap on a ship opens its crew panel, which shows the ship in its own section above the
  // crew (#832). A ship with no crew opens the panel too, with an empty crew area.
  const handleShipClick = (shipId: string) => {
    if (findInstanceAnywhere(table, shipId)) {
      openOnlyCrewPanel(shipId);
    } else {
      setOpenCrewShipId(null);
    }
  };

  // #711: `openPile`, `openFlatLocation`, `openCrewShipId`, and, since #713, `openShipRowMissionIndex`
  // each open a panel, but none of them used to clear the others, so tapping a second panel open
  // (e.g. a core/brig card while a mission's card list panel is still open) left two of these set at
  // once. `openPanelCards`, below, only reads one of them at a time — whichever this file checks
  // first — so the second panel rendered showed the first panel's cards until it was closed and
  // reopened. These four helpers are the only way any of the four states is ever set to a
  // non-null value, so routing every "open a panel" call through one of them, each clearing the
  // other three first, restores the invariant the comments elsewhere in this file already
  // claimed.
  const openOnlyMissionPile = (missionIndex: number, pile: MissionPileName) => {
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setOpenChoice(null);
    setSelectedCardIds([]);
    setOpenPile({ missionIndex, pile });
  };

  const openOnlyFlatZone = (zone: FlatPanelLocation) => {
    setOpenPile(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setOpenChoice(null);
    setSelectedCardIds([]);
    setOpenFlatLocation(zone);
  };

  const openOnlyCrewPanel = (shipId: string) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setOpenChoice(null);
    setSelectedCardIds([]);
    setOpenCrewShipId(shipId);
  };

  const openOnlyShipRowPanel = (missionIndex: number) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setOpenChoice(null);
    setSelectedCardIds([]);
    setOpenShipRowMissionIndex(missionIndex);
  };

  const openOnlyPlacedOnPanel = (targetId: string, group?: PlacedOnGroup) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenReveal(null);
    setOpenChoice(null);
    setSelectedCardIds([]);
    setOpenPlacedOnGroup(group ?? null);
    setOpenPlacedOnTargetId(targetId);
  };

  const openOnlyRevealPanel = (pile: DownloadPile) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenChoice(null);
    setSelectedCardIds([]);
    setOpenReveal({ pile, end: 'top', ids: [] });
  };

  // The choice opens alone, its selection trimmed to the eligible personnel (#2250).
  const openOnlyChoice = (choice: { dilemmaId: string; title: string; ids: string[] }) => {
    setOpenPile(null);
    setOpenFlatLocation(null);
    setOpenCrewShipId(null);
    setOpenShipRowMissionIndex(null);
    setOpenPlacedOnTargetId(null);
    setOpenReveal(null);
    setSelectedCardIds((ids) => ids.filter((id) => choice.ids.includes(id)));
    setOpenChoice(choice);
  };

  // "Reveal top" and "Reveal bottom" (#1070, #1078): add the card nearest that end of the pile not
  // yet revealed. Nothing moves. A tap for the other end first forgets the cards revealed so far,
  // so the revealed cards are always one run at one end of the pile.
  const revealFrom = (end: 'top' | 'bottom') => {
    if (!openReveal) return;
    const ids = end === openReveal.end ? openReveal.ids : [];
    const pile = table[openReveal.pile];
    const next = (end === 'top' ? pile : [...pile].reverse()).find((c) => !ids.includes(c.id));
    if (next) setOpenReveal({ ...openReveal, end, ids: [...ids, next.id] });
  };

  const openCrewShip = openCrewShipId ? findInstanceAnywhere(table, openCrewShipId)?.instance : null;
  // The pile that shows as a carousel, or null for the grid panel. The search of the draw deck, the
  // dilemma pile or the discard pile (#1899, #1900, #1901) is always the carousel (#2061); a dilemma's
  // choice, a mission's away team or a ship's crew (#2249, #2250) is the carousel while the setting
  // "Choose cards in a carousel" is on. No open state of its own: it reads the panel that is open.
  const carouselPile: CarouselPile | null =
    openFlatLocation === 'drawDeck' || openFlatLocation === 'dilemmaPile' || openFlatLocation === 'discard'
      ? openFlatLocation
      : !pileCarouselOn
        ? null
        : openChoice
          ? 'dilemmaChoice'
          : openPile?.pile === 'awayTeam'
            ? 'awayTeam'
            : openCrewShip
              ? 'crew'
              : null;

  const openPlacedOnTarget = openPlacedOnTargetId ? findInstanceAnywhere(table, openPlacedOnTargetId)?.instance : null;
  // The cards of whichever card list panel is currently open, if any — only one panel is ever open
  // at a time. Used both to build a multi-select drag's group (`handleDragStart`) and to pass
  // the right card list to whichever `<CardListPanel>` below is rendered.
  // The reveal panel's cards (#1070): the pile's revealed cards, in pile order.
  const revealedCards = openReveal ? table[openReveal.pile].filter((c) => openReveal.ids.includes(c.id)) : null;
  const choiceCards = openChoice
    ? openChoice.ids.flatMap((id) => {
        const instance = findInstanceAnywhere(table, id)?.instance;
        return instance ? [instance] : [];
      })
    : null;
  const openPanelCards: CardInstance[] | null = choiceCards
    ? choiceCards
    : revealedCards
      ? revealedCards
      : openPile
        ? missions[openPile.missionIndex][openPile.pile]
        : openFlatLocation
          ? openFlatLocation === 'core'
            ? core
            : openFlatLocation === 'brig'
              ? brig
              : openFlatLocation === 'drawDeck'
                ? drawDeck
                : openFlatLocation === 'dilemmaPile'
                  ? dilemmaPile
                  : openFlatLocation === 'discard'
                    ? discard
                    : dilemmaStack
          : openCrewShip
            ? (openCrewShip.crew ?? [])
            : openPlacedOnTarget
              ? (openPlacedOnTarget.placedOn ?? []).filter((c) => !openPlacedOnGroup || placedOnGroupOf(c) === openPlacedOnGroup)
              : openShipRowMissionIndex !== null
                ? missions[openShipRowMissionIndex].ships
                : null;
  // A drag that started from a card inside the dilemma stack's own popup (#632's reorder) needs
  // that popup to stay on screen for the rest of the drag: the card the player is aiming at, a
  // neighbour still in the stack, is inside the popup too, so hiding it (the same
  // `hidden={draggingInstance !== null}` every other panel below still uses, `CardListPanel`'s own
  // #598/#611 convention) leaves nothing for the player to aim at. `table` still holds the
  // dragged card in `dilemmaStack` for the whole drag — the reorder/move dispatch only runs at
  // the drop, in `handleDragEnd` — so re-deriving the drag's origin zone here, the same way
  // `dragOrigin` does inside `handleDragEnd` itself, reliably answers "did this drag start in the
  // stack popup" for as long as the drag runs, including one that ends by dropping the card
  // somewhere else entirely (the dilemma hand, a mission): that drop still moves the card, same
  // as before this popup started staying visible for it.
  // The reveal panel of a pile's top cards (#1070) is the other ordered panel, and works the same
  // way. `orderedPanel` names whichever of the two is open: its zone, its cards and its location.
  // The stack's panel counts only in the dilemma choice (#1209): in the facing phase nothing
  // reorders the stack, so its panel hides during a drag like every other flat panel.
  const orderedPanel: { zone: ReorderZone; cards: CardInstance[]; location: PanelLocation } | null =
    openReveal && revealedCards
      ? { zone: openReveal.pile, cards: revealedCards, location: `${openReveal.pile}Reveal` }
      : openFlatLocation === 'dilemmaStack' && table.attempt?.phase === 'choose'
        ? { zone: 'dilemmaStack', cards: dilemmaStack, location: 'dilemmaStack' }
        : null;

  return {
    openReveal,
    setOpenReveal,
    openPile,
    setOpenPile,
    openFlatLocation,
    setOpenFlatLocation,
    carouselPile,
    setOpenCrewShipId,
    setOpenPlacedOnTargetId,
    openPlacedOnGroup,
    openShipRowMissionIndex,
    setOpenShipRowMissionIndex,
    selectedCardIds,
    setSelectedCardIds,
    decklistOpen,
    setDecklistOpen,
    gameLogOpen,
    setGameLogOpen,
    handleDecklistClick,
    handleGameLogClick,
    handleShipClick,
    openOnlyMissionPile,
    openOnlyFlatZone,
    openOnlyShipRowPanel,
    openOnlyPlacedOnPanel,
    openOnlyRevealPanel,
    openChoice,
    setOpenChoice,
    openOnlyChoice,
    revealFrom,
    openCrewShip,
    openPlacedOnTarget,
    openPanelCards,
    openCrewShipId,
    openPlacedOnTargetId,
    orderedPanel,
  };
}
