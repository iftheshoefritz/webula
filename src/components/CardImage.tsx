'use client';

// A card image with a text fallback (#2298, part 1 of #2213). It draws the `<img>` the caller asks
// for, and when that image does not load (offline, a card whose image is not in the offline deck
// cache) it draws a text placeholder, `data-testid="card-placeholder"`, in the image's place.
//
// The placeholder's rules:
// - It takes the image's own box: the caller's `className` and `style` (the width, the height, the
//   rounded corners, `cardBorderStyle`, and the stopped, removed and completed classes) and the
//   aspect of the `width` and `height` the `<img>` gives, so the layout does not move.
// - It shows the name (`CardName`), the type, and the cost of a draw-deck card, the span of a
//   mission or the cost of a dilemma. The name comes first, so an art crop (`TableCard`), whose art
//   normally carries the name, still shows it; `PersonnelOverlay` draws over the crop as before.
// - Only `large` (the large preview, `CardPreview` and `CardPreviewModal`) adds the game text, the
//   skills or the mission requirements, and the attributes: at table scale they cannot be read.
// - The card back (`CARD_BACK_URL`) and `CardMissing.jpg` are no card face, so a failure of one, and
//   a failure with no row, keep `showCardMissing`. A face-down card's caller passes the card back.
//   A row with no image to try (a playtest card with no version known) gets `CardMissing.jpg` from
//   `cardImageUrl`, and keeps it.
// - A playtest image that fails online (the user is no longer a playtester, a later upload removed
//   it) shows the placeholder too: the row is there, and its name tells more than `CardMissing.jpg`.
// - On the `online` event a failed image clears its failed state and mounts its `<img>` again (a
//   new `key`); a retry that fails shows the placeholder again. Nothing stores the image: the worker
//   keeps its rule (`sw.ts`), no image is stored because the player looked at it.
import React, { useEffect, useState, type CSSProperties, type ImgHTMLAttributes } from 'react';
import CardName from './CardName';
import { CARD_MISSING_URL, showCardMissing } from '../lib/cardImageUrl';
import { CARD_BACK_URL } from '../app/decks/practice/offlineCache';

// The columns of a parsed row the placeholder reads; every one is optional, as a deck row saved
// long ago may lack some.
export type CardImageRow = {
  name?: string;
  originalName?: string;
  originalTitle?: string;
  originalSubtitle?: string;
  unique?: string;
  type?: string;
  [key: string]: unknown;
};

type CardImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'onError' | 'src'> & {
  src: string;
  // The card the image shows; null or undefined for an image with no card behind it.
  row?: CardImageRow | null;
  large?: boolean;
};

const text = (value: unknown): string => (value === undefined || value === null ? '' : String(value).trim());

// The figure beside the type: a mission's span, else the cost (a draw-deck card's or a dilemma's).
function statOf(row: CardImageRow): string {
  if (text(row.type) === 'mission') {
    const span = text(row.span);
    return span ? `Span ${span}` : '';
  }
  const cost = text(row.cost);
  return cost ? `Cost ${cost}` : '';
}

const ATTRIBUTES: ReadonlyArray<[string, string]> = [
  ['integrity', 'Integrity'],
  ['cunning', 'Cunning'],
  ['strength', 'Strength'],
  ['range', 'Range'],
  ['weapons', 'Weapons'],
  ['shields', 'Shields'],
  ['points', 'Points'],
];

function PlaceholderDetails({ row }: { row: CardImageRow }) {
  const isMission = text(row.type) === 'mission';
  const skills = text(row.skills);
  const gametext = text(row.gametext);
  const attributes = ATTRIBUTES.filter(([key]) => text(row[key]) !== '').map(([key, label]) => `${label} ${text(row[key])}`);
  return (
    <>
      {skills && (
        <span data-testid="card-placeholder-skills" className="block capitalize">
          <span className="font-semibold">{isMission ? 'Requirements' : 'Skills'}:</span> {skills}
        </span>
      )}
      {gametext && (
        <span data-testid="card-placeholder-gametext" className="block first-letter:uppercase">
          {gametext}
        </span>
      )}
      {attributes.length > 0 && (
        <span data-testid="card-placeholder-attributes" className="block">
          {attributes.join(' · ')}
        </span>
      )}
    </>
  );
}

function CardPlaceholder({
  row,
  alt,
  className,
  style,
  width,
  height,
  large,
}: {
  row: CardImageRow;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  width?: number | string;
  height?: number | string;
  large: boolean;
}) {
  const aspectRatio = typeof width === 'number' && typeof height === 'number' ? `${width} / ${height}` : '120 / 167';
  const stat = statOf(row);
  return (
    <span
      data-testid="card-placeholder"
      role="img"
      aria-label={alt || text(row.originalName) || text(row.name)}
      className={`${className ?? ''} block overflow-hidden bg-neutral-900 text-white text-left`}
      style={{ aspectRatio, ...style, ...(large ? {} : { containerType: 'inline-size' }) }}
    >
      <span className="flex flex-col h-full" style={large ? LARGE_TEXT_STYLE : SMALL_TEXT_STYLE}>
        <span className="block font-bold">
          <CardName
            title={row.originalTitle}
            subtitle={row.originalSubtitle}
            name={text(row.originalName) || text(row.name)}
            unique={row.unique === 'y'}
          />
        </span>
        <span className="block capitalize text-white/80">
          {text(row.type)}
          {stat && <span data-testid="card-placeholder-stat">{` · ${stat}`}</span>}
        </span>
        {large && <PlaceholderDetails row={row} />}
      </span>
    </span>
  );
}

// The text of a small placeholder scales with its width, from the 34 px card of a ship row to a
// card list panel's card: the box is a size container, and its inner span reads `cqw` from it.
const SMALL_TEXT_STYLE: CSSProperties = {
  padding: '8cqw',
  gap: '3cqw',
  fontSize: 'clamp(5px, 11cqw, 13px)',
  lineHeight: 1.15,
  overflowWrap: 'anywhere',
};
const LARGE_TEXT_STYLE: CSSProperties = { padding: '1.25rem', gap: '0.5rem', fontSize: '0.875rem', lineHeight: 1.3 };

export default function CardImage({ src, row, large = false, alt, className, style, width, height, ...img }: CardImageProps) {
  // The `src` that failed, so a new `src` tries its image at once.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const failed = failedSrc !== null && failedSrc === src;

  useEffect(() => {
    if (!failed) return;
    const retry = () => {
      setFailedSrc(null);
      setAttempt((n) => n + 1);
    };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed]);

  if (failed && row) {
    return <CardPlaceholder row={row} alt={alt} className={className} style={style} width={width} height={height} large={large} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the worker serves the card images from the offline deck cache
    <img
      key={attempt}
      {...img}
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={className}
      style={style}
      onError={(event) => {
        if (!row || src === CARD_MISSING_URL || src === CARD_BACK_URL) {
          showCardMissing(event);
          return;
        }
        setFailedSrc(src);
      }}
    />
  );
}
