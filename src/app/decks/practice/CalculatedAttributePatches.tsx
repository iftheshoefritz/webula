'use client';

// The calculated attributes of a card in play over the printed boxes of its whole card (#3097), for
// the views that show the plain picture of a card: the carousel (`PileCarousel`), the large preview
// (`CardPreview`) and the played card of the resolving panel (`PlayedCard`). A personnel patches its
// Integrity, Cunning and Strength, a ship its Range, Weapons and Shields, as the whole cards of the
// table and the grid panel do (#1676). These views show the card's attributes, not the range left
// this turn (#1636), so a ship's Range patches only when card text changes it.
//
// Only a card in play shows them: the map of `useRangeUsed().attributes` (`attributesOnTableOf`) has an
// entry only for the personnel and the ships at a mission, so a card in the hand, a pile, or among the
// cards a download, an examine or a reveal offers keeps its printed values with no check here. A text
// that changes the attributes of cards "you own" would reach a card out of play too, but no card of the
// card data has one.
//
// `imageSrc` is the image the view shows, so a flipped card's patch repaints its own face. `className`
// greys the patches with the image (`STOPPED_IMAGE_CLASSNAME`): the patches repaint the scan in colour.
// A view whose image has a size in px passes it; a view that sizes its image by CSS uses
// `MeasuredAttributePatches`.

import { useRef, type CSSProperties } from 'react';
import type { CardInstance } from './tableReducer';
import { useElementSize } from '../../../hooks/useElementSize';
import { useRangeUsed } from './RangeUsedContext';
import { ShipRangeLeftBox, WholeCardAttributeBoxes, hasShipOverlay, shipRangeShown } from './PersonnelOverlay';

export default function CalculatedAttributePatches({
  instance,
  imageSrc,
  width,
  height,
  className = '',
}: {
  instance: CardInstance;
  imageSrc: string;
  width: number;
  height: number;
  className?: string;
}) {
  const onTable = useRangeUsed().attributes?.[instance.id];
  if (!onTable || width <= 0 || height <= 0) return null;
  const { card } = instance;
  const range = hasShipOverlay(card) ? shipRangeShown(card, null, onTable) : null;
  return (
    <div className={`absolute left-0 top-0 pointer-events-none ${className}`} style={{ width, height }}>
      {range && <ShipRangeLeftBox imageSrc={imageSrc} width={width} height={height} range={range} />}
      <WholeCardAttributeBoxes card={card} imageSrc={imageSrc} width={width} height={height} onTable={onTable} />
    </div>
  );
}

// The patches of a view that sizes its image by CSS: the large preview and the played card. A box with
// the image's own placement and size classes (`className`, `style`, the image's aspect ratio among them)
// stands over the image, and the patches draw in it once it is measured. It draws nothing for a card
// with no calculated attributes.
export function MeasuredAttributePatches({
  instance,
  imageSrc,
  className = '',
  style,
}: {
  instance: CardInstance;
  imageSrc: string;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(ref);
  // The box stays mounted, so it is measured when card text changes the attributes later.
  return (
    <div ref={ref} data-testid="measured-attribute-patches" className={`pointer-events-none ${className}`} style={style}>
      <CalculatedAttributePatches instance={instance} imageSrc={imageSrc} width={width} height={height} />
    </div>
  );
}
