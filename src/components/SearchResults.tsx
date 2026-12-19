import React, { useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { VirtuosoGrid, Virtuoso } from 'react-virtuoso';
import { CardDef, DeckList } from '../types';
import { AFFILIATION_ICONS } from '../lib/missionRequirements';
import { useIsClient } from '../hooks/useMediaQuery';
import { FINE_POINTER_QUERY } from '../app/decks/practice/useFinePointer';
import { CARD_IMAGE_HEIGHT, CARD_IMAGE_WIDTH, fullCardHeight } from '../app/decks/practice/viewerCardSize';
import { previewEnlarges, previewHeightFor, previewMaxWidth } from '../app/decks/practice/previewSize';
import { cardImageUrl, isPlaytestCard, showCardMissing } from '../lib/cardImageUrl';
import PlaytestBadge from './PlaytestBadge';
import CardName from './CardName';

// The hover image of the list view, and of the image view on a touch device: the trigger is text,
// or there is no hover to size it from.
export const LIST_HOVER_IMAGE_WIDTH = 230; // px

// Issue #1459: the width of the hover image over a grid card of this rect, with a fine pointer.
// As large as the native image (357 x 499 px) and the window's height allow, and null when that is not
// clearly larger than the grid card by the rule of #1458 (`previewEnlarges`).
export function gridHoverImageWidth(cardRect: { width: number; height: number }, viewportHeight: number): number | null {
  const maxHeight = previewHeightFor(viewportHeight, true);
  const width = Math.min(previewMaxWidth(), Math.floor((maxHeight * CARD_IMAGE_WIDTH) / CARD_IMAGE_HEIGHT));
  return previewEnlarges(cardRect, fullCardHeight(width), true) ? width : null;
}

// The gap between the hover image and the card, and between the image and the window's edge.
const HOVER_IMAGE_GAP = 10; // px

// The left edge of a hover image `imageWidth` wide: right of the trigger, or left of it, or, when it
// fits on neither side, beside the pointer. A name in the list view of `/` spans the whole window, so
// neither side of it has room (#1466).
export function hoverImageLeft(
  targetRect: { left: number; right: number },
  pointerX: number,
  imageWidth: number,
  viewportWidth: number,
): number {
  if (targetRect.right + HOVER_IMAGE_GAP + imageWidth <= viewportWidth) {
    return targetRect.right + HOVER_IMAGE_GAP;
  }
  if (targetRect.left - imageWidth - HOVER_IMAGE_GAP >= 0) {
    return targetRect.left - imageWidth - HOVER_IMAGE_GAP;
  }
  if (pointerX + 20 + imageWidth <= viewportWidth) return pointerX + 20;
  if (pointerX - imageWidth - 20 >= 0) return pointerX - imageWidth - 20;
  return Math.max(0, viewportWidth - imageWidth);
}

// Issue #1468: where the hover image of a card goes, in window coordinates. Left as
// `hoverImageLeft` places it; level with the card's top, raised as far as the window's bottom edge
// needs, and never above the window's top.
export function hoverImagePosition(
  targetRect: { top: number; left: number; right: number },
  image: { width: number; height: number },
  viewport: { width: number; height: number },
  pointerX: number = targetRect.left,
): { top: number; left: number } {
  const left = hoverImageLeft(targetRect, pointerX, image.width, viewport.width);

  let top = targetRect.top + 5;
  if (top + image.height > viewport.height - HOVER_IMAGE_GAP) {
    top = viewport.height - image.height - HOVER_IMAGE_GAP;
  }
  top = Math.max(0, top);

  return { top, left };
}

function finePointerNow(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(FINE_POINTER_QUERY).matches;
}

const INLINE_ICON_MAP: Record<string, string> = {
  // Personnel/card icons
  au: '/icons/icon_au.gif',
  cmd: '/icons/icon_command.gif',
  ds9: '/icons/icon_ds9.png',
  e: '/icons/icon_earth.gif',
  fut: '/icons/icon_future.gif',
  maq: '/icons/icon_maquis.gif',
  pa: '/icons/icon_past.gif',
  stf: '/icons/icon_staff.gif',
  tn: '/icons/icon_teroknor.gif',
  tng: '/icons/icon_tng.png',
  tos: '/icons/icon_tos.png',
  voy: '/icons/icon_voyager.png',
  // Affiliation icons (bracket notation)
  baj: '/icons/icon_affiliation_bajoran.gif',
  bor: '/icons/icon_affiliation_borg.gif',
  car: '/icons/icon_affiliation_cardassian.gif',
  dom: '/icons/icon_affiliation_dominion.gif',
  fed: '/icons/icon_affiliation_federation.gif',
  fer: '/icons/icon_ferengi.png',
  kli: '/icons/icon_affiliation_klingon.gif',
  na: '/icons/icon_nonaligned.png',
  rom: '/icons/icon_affiliation_romulan.gif',
  sf: '/icons/icon_affiliation_starfleet.gif',
  sta: '/icons/icon_affiliation_starfleet.gif',
  vid: '/icons/icons_affiliation_vidiian.png',
  // Mission/dilemma type icons
  d: '/icons/icon_dual.gif',
  s: '/icons/icon_space.gif',
  p: '/icons/icon_planet.gif',
  h: '/icons/icon_headquarters.gif',
  hq: '/icons/icon_headquarters.gif',
  // Card type icons
  equipment: '/icons/icon_equipment.gif',
  event: '/icons/icon_event.gif',
  interrupt: '/icons/icon_interrupt.gif',
};

// Map mission/dilemma type codes to icon paths
const TYPE_CODE_TO_ICON: Record<string, string> = {
  s: '/icons/icon_space.gif',
  p: '/icons/icon_planet.gif',
  d: '/icons/icon_dual.gif',
  h: '/icons/icon_headquarters.gif',
};

// Map quadrant codes to icon paths (for missions)
const QUADRANT_TO_ICON: Record<string, string> = {
  a: '/icons/icon_quadrant_alpha.gif',
  d: '/icons/icon_quadrant_delta.gif',
  g: '/icons/icon_quadrant_gamma.gif',
};

function renderAffiliationIcon(affiliation: string): React.ReactNode {
  if (!affiliation) return null;
  const src = AFFILIATION_ICONS[affiliation.toLowerCase()];
  if (src) {
    return <img src={src} alt={affiliation} title={affiliation} className="inline-block h-4 w-4 align-middle" />;
  }
  return affiliation;
}

function renderTypeIcon(typeCode: string, label?: string): React.ReactNode {
  if (!typeCode) return null;
  const src = TYPE_CODE_TO_ICON[typeCode.toLowerCase()];
  if (src) {
    const altText = label || typeCode.toUpperCase();
    return <img src={src} alt={altText} title={altText} className="inline-block h-4 w-4 align-middle" />;
  }
  return typeCode;
}

function renderWithIcons(text: string): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/(\[[^\]]+\])/);
  // Fast path: no bracket tags
  if (parts.length === 1) return text;
  return parts
    .map((part, i) => {
      if (!part) return null;
      const match = part.match(/^\[([^\]]+)\]$/);
      if (match) {
        const src = INLINE_ICON_MAP[match[1].toLowerCase()];
        if (src) {
          return <img key={i} src={src} alt={match[1]} title={match[1]} className="inline h-4 w-4 align-middle" />;
        }
      }
      return part;
    })
    .filter(Boolean);
}

const DEFAULT_GRID_CLASS = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';

type SearchResultsProps = {
  filteredData: any[];
  onCardSelected?: (row: CardDef) => void;
  onCardDeselected?: (event: any, row: CardDef) => void;
  currentDeck?: DeckList;
  withHover?: boolean;
  useWindowScroll?: boolean;
  gridClassName?: string;
  variant?: 'legacy' | 'styled';
  viewMode?: 'image' | 'list';
};

export default function SearchResults({
  filteredData,
  onCardSelected,
  onCardDeselected,
  currentDeck,
  withHover,
  useWindowScroll = true,
  gridClassName,
  variant = 'legacy',
  viewMode = 'image',
}: SearchResultsProps) {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [imageStyle, setImageStyle] = useState({});
  const [hoverImageWidth, setHoverImageWidth] = useState(LIST_HOVER_IMAGE_WIDTH);
  // SSR guard: document.body doesn't exist during server-side rendering
  const mounted = useIsClient();
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleHover = useCallback(
    (collectorsinfo: string, event: React.MouseEvent<HTMLElement, MouseEvent>, fromGridCard = false): void => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const targetRect = event.currentTarget.getBoundingClientRect();

      let imageWidth = LIST_HOVER_IMAGE_WIDTH;
      if (fromGridCard && finePointerNow()) {
        const gridWidth = gridHoverImageWidth(targetRect, viewportHeight);
        if (gridWidth === null) {
          // The grid card is already as large as the hover image could be: show none. The grid
          // card's own click and right-click still add and remove the card.
          setHoveredItem(null);
          setImageStyle({ display: 'none' });
          return;
        }
        imageWidth = gridWidth;
      }
      const imageHeight = fullCardHeight(imageWidth);

      setHoveredItem(collectorsinfo);
      setHoverImageWidth(imageWidth);

      const { top, left } = hoverImagePosition(
        targetRect,
        { width: imageWidth, height: imageHeight },
        { width: viewportWidth, height: viewportHeight },
        event.clientX,
      );

      setImageStyle({
        position: 'fixed',
        top,
        left,
        zIndex: 50,
      });
    },
    [],
  );

  const handleUnhover = useCallback((): void => {
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredItem(null);
      setImageStyle({ display: 'none' });
    }, 100);
  }, []);

  const handleLargeHover = useCallback(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
  }, []);

  const handleLargeUnhover = useCallback(() => {
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredItem(null);
      setImageStyle({ display: 'none' });
    }, 100);
  }, []);

  const styledGridClass = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 px-4 py-4';
  const listClassName = variant === 'styled' ? styledGridClass : gridClassName || DEFAULT_GRID_CLASS;

  const hoverPortal = useCallback(
    (row: any) => {
      if (!withHover || hoveredItem !== row.collectorsinfo || !mounted) return null;
      return createPortal(
        <div style={imageStyle}>
          <div className="relative">
            <img
              src={cardImageUrl(row)}
              onError={showCardMissing}
              width={hoverImageWidth}
              height={fullCardHeight(hoverImageWidth)}
              loading="lazy"
              alt={row.name}
              className="rounded-xl block"
              onMouseEnter={handleLargeHover}
              onMouseLeave={handleLargeUnhover}
              onClick={() => onCardSelected && onCardSelected(row)}
              onContextMenu={(event) => onCardDeselected && onCardDeselected(event, row)}
            />
            <div className="absolute inset-0 rounded-xl shadow-[inset_0_0_0_6px_black] pointer-events-none" />
          </div>
          {currentDeck && (
            <div className="absolute top-0 right-0 bg-black/50 text-white rounded-full px-2 py-1">
              {currentDeck[row.collectorsinfo]?.row?.count || 0}
            </div>
          )}
        </div>,
        document.body,
      );
    },
    [
      withHover,
      hoveredItem,
      mounted,
      imageStyle,
      hoverImageWidth,
      handleLargeHover,
      handleLargeUnhover,
      onCardSelected,
      onCardDeselected,
      currentDeck,
    ],
  );

  const itemContent = useCallback(
    (index: number) => {
      const row: CardDef = filteredData[index];
      const isStyled = variant === 'styled';

      const cardWrapperClass = isStyled
        ? 'relative rounded-lg overflow-hidden transition-transform duration-150 hover:scale-[1.02] hover:shadow-lg'
        : 'relative';

      const count = currentDeck ? currentDeck[row.collectorsinfo]?.row?.count || 0 : 0;

      return (
        <div className={cardWrapperClass}>
          <div className="relative">
            <img
              src={cardImageUrl(row)}
              onError={showCardMissing}
              width={165}
              height={229}
              loading="lazy"
              alt={row.name}
              className="w-full h-auto rounded-xl block"
              onClick={() => onCardSelected && onCardSelected(row)}
              onContextMenu={(event) => onCardDeselected && onCardDeselected(event, row)}
              onMouseEnter={(event) => handleHover(row.collectorsinfo, event, true)}
              onMouseLeave={handleUnhover}
            />
            <div className="absolute inset-0 rounded-xl shadow-[inset_0_0_0_6px_black] pointer-events-none" />
          </div>
          {isPlaytestCard(row) && <PlaytestBadge className="absolute top-2 left-2 ml-0 bg-black/80 pointer-events-none" />}
          {currentDeck && count > 0 && (
            <div className="absolute top-2 right-2 flex items-center gap-0.5 bg-black/70 rounded-full px-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onCardDeselected?.(e as any, row);
                }}
                className="w-5 h-5 flex items-center justify-center text-white text-base leading-none"
                aria-label="Remove one"
              >
                −
              </button>
              <span className="text-white text-sm font-mono w-4 text-center">{count}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onCardSelected?.(row);
                }}
                className="w-5 h-5 flex items-center justify-center text-white text-base leading-none disabled:opacity-40"
                disabled={count >= 3}
                aria-label="Add one"
              >
                +
              </button>
            </div>
          )}
          {hoverPortal(row)}
        </div>
      );
    },
    [filteredData, onCardSelected, onCardDeselected, currentDeck, variant, handleHover, handleUnhover, hoverPortal],
  );

  const renderListItem = useCallback(
    (index: number) => {
      const row: any = filteredData[index];
      const type = (row.type || '').toLowerCase();
      const deckCount = currentDeck ? (currentDeck[row.collectorsinfo]?.row?.count ?? 0) : null;

      // Determine what to show in the left position (cost for most cards, points for missions)
      // Don't show cost for interrupts and missions
      const showCost = row.cost && type !== 'interrupt' && type !== 'mission';
      const showPoints = type === 'mission' && row.points;

      // Left-side icon: affiliation for personnel/ships, type icon for event/interrupt/equipment,
      // space/planet/dual/hq icon for missions and dilemmas
      let leftIcon: React.ReactNode = null;
      if ((type === 'personnel' || type === 'ship') && row.affiliation) {
        leftIcon = renderAffiliationIcon(row.affiliation);
      } else if (type === 'event' || type === 'interrupt' || type === 'equipment') {
        const typeSrc = INLINE_ICON_MAP[type];
        if (typeSrc) {
          leftIcon = <img src={typeSrc} alt={type} title={row.type} className="inline-block h-4 w-4 align-middle" />;
        }
      } else if (type === 'mission' && row.missiontype) {
        leftIcon = renderTypeIcon(row.missiontype);
      } else if (type === 'dilemma' && row.dilemmatype) {
        leftIcon = renderTypeIcon(row.dilemmatype);
      }

      return (
        <div
          className={`flex flex-col px-3 py-2 border-b border-white/[0.06] hover:bg-white/[0.04] select-none ${onCardSelected ? 'cursor-pointer' : ''}`}
          onClick={() => onCardSelected && onCardSelected(row)}
          onContextMenu={(e) => onCardDeselected && onCardDeselected(e, row)}
        >
          {/* Header: icon immediately followed by cost/points (no gap), then name and count */}
          <div className="flex items-center h-7 gap-2 min-w-0">
            {/* Icon + cost/points grouped with no gap between them */}
            {(leftIcon || showCost || showPoints) && (
              <span className="flex items-center shrink-0">
                {leftIcon}
                {showCost && <span className="text-lg font-bold font-mono text-text-primary w-6 text-center leading-none">{row.cost}</span>}
                {showPoints && (
                  <span className="text-lg font-bold font-mono text-text-primary w-6 text-center leading-none">{row.points}</span>
                )}
              </span>
            )}
            <span
              className="font-bold text-text-primary text-lg leading-none uppercase flex-1 min-w-0 truncate"
              onMouseEnter={(e) => withHover && handleHover(row.collectorsinfo, e)}
              onMouseLeave={handleUnhover}
            >
              <CardName title={row.originalTitle} subtitle={row.originalSubtitle} name={row.name} unique={row.unique === 'y'} />
            </span>
            {isPlaytestCard(row) && <PlaytestBadge className="shrink-0" />}
            {deckCount !== null && deckCount > 0 && (
              <div className="ml-auto flex items-center gap-0.5 bg-black/70 rounded-full px-1 shrink-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCardDeselected?.(e as any, row);
                  }}
                  className="w-5 h-5 flex items-center justify-center text-white text-base leading-none"
                  aria-label="Remove one"
                >
                  −
                </button>
                <span className="text-white text-xs font-mono w-4 text-center">{deckCount}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCardSelected?.(row);
                  }}
                  className="w-5 h-5 flex items-center justify-center text-white text-base leading-none disabled:opacity-40"
                  disabled={deckCount >= 3}
                  aria-label="Add one"
                >
                  +
                </button>
              </div>
            )}
          </div>

          {/* Personnel: icons, species, INT|CUN|STR, skills, keywords */}
          {type === 'personnel' && (
            <div className="text-sm text-text-muted mt-0.5 flex flex-wrap items-center gap-x-2">
              {row.icons && <span className="flex items-center gap-0.5">{renderWithIcons(row.icons)}</span>}
              {row.species && <span>{row.species}</span>}
              {(row.integrity || row.cunning || row.strength) && (
                <span className="font-mono">
                  {row.integrity}|{row.cunning}|{row.strength}
                </span>
              )}
              {row.keywords && <span className="text-text-secondary">{row.keywords}</span>}
              {row.skills && (
                <span className="text-text-secondary w-full mt-0.5 flex items-center flex-wrap gap-x-1">{renderWithIcons(row.skills)}</span>
              )}
            </div>
          )}

          {/* Mission: quadrant icon, affiliation, span, keywords, skills */}
          {type === 'mission' && (
            <div className="text-sm text-text-muted mt-0.5 flex flex-wrap gap-x-2 items-center">
              {row.quadrant &&
                (() => {
                  const qSrc = QUADRANT_TO_ICON[row.quadrant.toLowerCase()];
                  return qSrc ? (
                    <img
                      src={qSrc}
                      alt={row.quadrant.toUpperCase()}
                      title={`${row.quadrant.toUpperCase()} Quadrant`}
                      className="inline h-4 w-4 align-middle"
                    />
                  ) : (
                    <span className="uppercase">{row.quadrant}</span>
                  );
                })()}
              {row.affiliation && <span className="flex items-center gap-0.5">{renderWithIcons(row.affiliation)}</span>}
              {row.span && <span>Span {row.span}</span>}
              {row.keywords && <span className="text-text-secondary">{row.keywords}</span>}
              {row.skills && <span className="text-text-secondary w-full mt-0.5">{renderWithIcons(row.skills)}</span>}
            </div>
          )}

          {/* Ship: class, staff icons, R/W/S, keywords */}
          {type === 'ship' && (
            <div className="text-sm text-text-muted mt-0.5 flex flex-wrap items-center gap-x-2">
              {row.class && <span>{row.class}</span>}
              {row.staff && <span className="flex items-center gap-0.5">{renderWithIcons(row.staff)}</span>}
              {(row.range || row.weapons || row.shields) && (
                <span className="font-mono">
                  R{row.range} W{row.weapons} S{row.shields}
                </span>
              )}
              {row.keywords && <span className="text-text-secondary">{row.keywords}</span>}
            </div>
          )}

          {/* Dilemma: keywords (type icon is now in header) */}
          {type === 'dilemma' && row.keywords && (
            <div className="text-sm text-text-muted mt-0.5 flex flex-wrap gap-x-2">
              <span>{row.keywords}</span>
            </div>
          )}

          {/* Event / Interrupt / Equipment: keywords */}
          {(type === 'event' || type === 'interrupt' || type === 'equipment') && row.keywords && (
            <div className="text-sm text-text-muted mt-0.5">{row.keywords}</div>
          )}

          {/* Full gametext */}
          {row.gametext && (
            <div className="text-sm text-text-muted mt-1 leading-relaxed flex flex-wrap items-center gap-x-0.5">
              {renderWithIcons(row.gametext)}
            </div>
          )}

          {hoverPortal(row)}
        </div>
      );
    },
    [filteredData, onCardSelected, onCardDeselected, currentDeck, withHover, handleHover, handleUnhover, hoverPortal],
  );

  // When not using window scroll, VirtuosoGrid/Virtuoso needs explicit height styling
  // to fill available space in scrollable containers
  const containerStyle = useWindowScroll ? undefined : { height: '100%', flex: '1 1 auto' };

  if (viewMode === 'list') {
    return (
      <Virtuoso style={containerStyle} totalCount={filteredData.length} useWindowScroll={useWindowScroll} itemContent={renderListItem} />
    );
  }

  return (
    <VirtuosoGrid
      style={containerStyle}
      totalCount={filteredData.length}
      useWindowScroll={useWindowScroll}
      listClassName={listClassName}
      itemContent={itemContent}
    />
  );
}
