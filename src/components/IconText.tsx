import React from 'react';
import auIcon from '../../public/icons/icon_au.gif';
import cmdIcon from '../../public/icons/icon_command.gif';
import ds9Icon from '../../public/icons/icon_ds9.png';
import earthIcon from '../../public/icons/icon_earth.gif';
import futureIcon from '../../public/icons/icon_future.gif';
import maquisIcon from '../../public/icons/icon_maquis.gif';
import pastIcon from '../../public/icons/icon_past.gif';
import staffIcon from '../../public/icons/icon_staff.gif';
import terokNorIcon from '../../public/icons/icon_teroknor.gif';
import tngIcon from '../../public/icons/icon_tng.png';
import tosIcon from '../../public/icons/icon_tos.png';
import voyagerIcon from '../../public/icons/icon_voyager.png';
import bajoranIcon from '../../public/icons/icon_affiliation_bajoran.gif';
import borgIcon from '../../public/icons/icon_affiliation_borg.gif';
import cardassianIcon from '../../public/icons/icon_affiliation_cardassian.gif';
import dominionIcon from '../../public/icons/icon_affiliation_dominion.gif';
import federationIcon from '../../public/icons/icon_affiliation_federation.gif';
import ferengiIcon from '../../public/icons/icon_ferengi.png';
import klingonIcon from '../../public/icons/icon_affiliation_klingon.gif';
import nonAlignedIcon from '../../public/icons/icon_nonaligned.png';
import romulanIcon from '../../public/icons/icon_affiliation_romulan.gif';
import starfleetIcon from '../../public/icons/icon_affiliation_starfleet.gif';
import vidiianIcon from '../../public/icons/icons_affiliation_vidiian.png';
import dualIcon from '../../public/icons/icon_dual.gif';
import spaceIcon from '../../public/icons/icon_space.gif';
import planetIcon from '../../public/icons/icon_planet.gif';
import headquartersIcon from '../../public/icons/icon_headquarters.gif';
import equipmentIcon from '../../public/icons/icon_equipment.gif';
import eventIcon from '../../public/icons/icon_event.gif';
import interruptIcon from '../../public/icons/icon_interrupt.gif';
import alphaQuadrantIcon from '../../public/icons/icon_quadrant_alpha.gif';
import deltaQuadrantIcon from '../../public/icons/icon_quadrant_delta.gif';
import gammaQuadrantIcon from '../../public/icons/icon_quadrant_gamma.gif';

// Issue #2661: the one map of the `[Xxx]` icon tokens of card text, keyed by the lower-cased code,
// for the search's list view and every practice-table text. The files are imported as modules, so
// they land in `_next/static` and the service worker precaches them for offline play (#1051).
export const INLINE_ICON_MAP: Record<string, string> = {
  // Personnel/card icons
  au: auIcon.src,
  cmd: cmdIcon.src,
  ds9: ds9Icon.src,
  e: earthIcon.src,
  fut: futureIcon.src,
  maq: maquisIcon.src,
  pa: pastIcon.src,
  stf: staffIcon.src,
  tn: terokNorIcon.src,
  tng: tngIcon.src,
  tos: tosIcon.src,
  voy: voyagerIcon.src,
  // Affiliation icons (bracket notation)
  baj: bajoranIcon.src,
  bor: borgIcon.src,
  car: cardassianIcon.src,
  dom: dominionIcon.src,
  fed: federationIcon.src,
  fer: ferengiIcon.src,
  kli: klingonIcon.src,
  klg: klingonIcon.src,
  na: nonAlignedIcon.src,
  non: nonAlignedIcon.src,
  rom: romulanIcon.src,
  sf: starfleetIcon.src,
  sta: starfleetIcon.src,
  vid: vidiianIcon.src,
  // Mission/dilemma type icons
  d: dualIcon.src,
  s: spaceIcon.src,
  p: planetIcon.src,
  h: headquartersIcon.src,
  hq: headquartersIcon.src,
  // Quadrants
  aq: alphaQuadrantIcon.src,
  dq: deltaQuadrantIcon.src,
  gq: gammaQuadrantIcon.src,
  // Card type icons
  equipment: equipmentIcon.src,
  event: eventIcon.src,
  interrupt: interruptIcon.src,
};

// A string's text runs and icon images: each `[Xxx]` token whose code the map knows becomes its
// image, with the code as alt and title, so a screen reader and a failed load still read `Rom`. A
// token with no image stays as its literal text, `[Zzz]`. The models and `gameLogText` keep the
// plain tokens, so a copied log keeps `[Rom]`; only the render turns them into icons.
export function renderWithIcons(text: string, className: string = 'inline h-4 w-4 align-middle'): React.ReactNode {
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
          return <img key={i} src={src} alt={match[1]} title={match[1]} className={className} />;
        }
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    })
    .filter(Boolean);
}

// The icon size of the practice table's `text-3xs` lines: one em, so a line does not grow.
const TABLE_ICON_CLASS = 'inline h-[1em] w-[1em] align-[-0.125em]';

// A practice-table text, such as a prompt, a step's words, an offer's label or a log line, with its
// icon tokens drawn as icons.
export default function IconText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return <>{renderWithIcons(text, TABLE_ICON_CLASS)}</>;
}
