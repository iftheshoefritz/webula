// Issue #3097: the carousel, the large preview and the played card of the resolving panel show the
// calculated attributes of a card in play over its printed boxes, as the whole cards of the table do
// (#1676). A card out of play, such as a copy in the draw deck that a download offers, keeps its
// printed values: `attributesOnTableOf` gives an entry only to the cards at a mission. Every card here
// is invented but the models' titles.
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
    useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  };
});

import React from 'react';
import { render, screen, within } from '@testing-library/react';
import PileCarousel from '../../../app/decks/practice/PileCarousel';
import CardPreview from '../../../app/decks/practice/CardPreview';
import { ResolvingMini, ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';
import { DownloadChoiceCarousel } from '../../../app/decks/practice/DownloadChoicePanel';
import { RangeUsedProvider, type RangeUsedInfo } from '../../../app/decks/practice/RangeUsedContext';
import { attributesOnTableOf } from '../../../app/decks/practice/attributesOnTable';
import { STOPPED_IMAGE_CLASSNAME } from '../../../app/decks/practice/TableCard';
import { MISSION_SLOTS, type CardInstance, type MissionSlot } from '../../../app/decks/practice/tableReducer';

let next = 0;
const card = (originalName: string, type: string, extra: Record<string, string> = {}): CardInstance => ({
  id: `card-${++next}`,
  card: { name: originalName.toLowerCase(), originalName, type, imagefile: 'x', ...extra },
  face: 'up',
});
const personnel = (name: string, extra: Record<string, string> = {}) =>
  card(name, 'personnel', { integrity: '5', cunning: '6', strength: '4', affiliation: 'Bajoran', ...extra });
const ship = (name: string, extra: Record<string, string> = {}): CardInstance =>
  card(name, 'ship', { range: '7', weapons: '7', shields: '6', ...extra });
const slotsOf = (slots: Partial<MissionSlot>[]): MissionSlot[] =>
  Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] }));

// jsdom lays nothing out: the views that size the image by CSS measure a box of 120x167.
let widthSpy: jest.SpyInstance;
let heightSpy: jest.SpyInstance;
beforeEach(() => {
  widthSpy = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120);
  heightSpy = jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(167);
});
afterEach(() => {
  widthSpy.mockRestore();
  heightSpy.mockRestore();
});

const withAttributes = (attributes: RangeUsedInfo['attributes'], ui: React.ReactElement) =>
  render(<RangeUsedProvider value={{ attributes }}>{ui}</RangeUsedProvider>);

const carousel = (cards: CardInstance[]) => (
  <PileCarousel pile="crew" cards={cards} selectedIds={[]} onToggleSelect={() => {}} onSelectIds={() => {}} onClose={() => {}} />
);

const carouselCardOf = (name: string) => screen.getAllByTestId('pile-carousel-card').find((el) => within(el).queryByAltText(name))!;

describe('the carousel (#3097)', () => {
  it("shows a card's calculated Cunning with its arrow, and no patch on a card with no entry", () => {
    const tn = personnel('Tn Dissident');
    const plain = personnel('Plain Officer');
    withAttributes({ [tn.id]: { cunning: 7 } }, carousel([tn, plain]));
    const cunning = within(carouselCardOf('Tn Dissident')).getByTestId('whole-card-cunning');
    expect(cunning).toHaveAttribute('aria-label', 'Cunning 7, printed 6');
    expect(within(cunning).getByTestId('whole-card-cunning-modified')).toHaveAttribute('data-direction', 'up');
    expect(within(carouselCardOf('Plain Officer')).queryByTestId('whole-card-cunning')).toBeNull();
  });

  it("shows a ship's calculated Range and Weapons", () => {
    const pasteur = ship('U.S.S. Pasteur Medical Ship');
    withAttributes({ [pasteur.id]: { range: 12, weapons: 5 } }, carousel([pasteur]));
    expect(screen.getByTestId('ship-range-left')).toHaveAttribute('aria-label', 'Range 12, printed 7');
    expect(screen.getByTestId('whole-card-weapons')).toHaveAttribute('aria-label', 'Weapons 5, printed 7');
  });

  it("greys a stopped card's patches with its image", () => {
    const tn = { ...personnel('Tn Dissident'), stopped: true };
    withAttributes({ [tn.id]: { cunning: 7 } }, carousel([tn]));
    const patches = screen.getByTestId('whole-card-cunning').parentElement!;
    for (const name of STOPPED_IMAGE_CLASSNAME.split(' ')) expect(patches).toHaveClass(name);
  });
});

describe('the large preview (#3097)', () => {
  it("shows a card's calculated Cunning, and none with no entry", () => {
    const tn = personnel('Tn Dissident');
    const { unmount } = withAttributes({ [tn.id]: { cunning: 7 } }, <CardPreview instance={tn} />);
    expect(screen.getByTestId('whole-card-cunning')).toHaveAttribute('aria-label', 'Cunning 7, printed 6');
    unmount();
    withAttributes({}, <CardPreview instance={tn} />);
    expect(screen.queryByTestId('whole-card-cunning')).toBeNull();
  });
});

describe('the played card of the resolving panel (#3097)', () => {
  const played = { condition: null, started: false, endable: true, skippable: true, onEnd: () => {} };

  it('shows the calculated attributes on the panel card and on the mini card', () => {
    const tn = personnel('Tn Dissident');
    const { unmount } = withAttributes(
      { [tn.id]: { strength: 2 } },
      <ResolvingPanel instance={tn} hidden={false} escapeActive onViewTable={() => {}} played={played} />,
    );
    expect(within(screen.getByTestId('resolving-card')).getByTestId('whole-card-strength')).toHaveAttribute(
      'aria-label',
      'Strength 2, printed 4',
    );
    unmount();
    withAttributes({ [tn.id]: { strength: 2 } }, <ResolvingMini instance={tn} played onOpen={() => {}} />);
    expect(within(screen.getByTestId('resolving-mini')).getByTestId('whole-card-strength')).toBeInTheDocument();
  });
});

describe("a download's cards (#3097)", () => {
  it('keep their printed values, while the copy at a mission shows its calculated ones', () => {
    // Dark Dissension changes a [TN] personnel at a mission (#1666); a copy in the draw deck is not in play.
    const atMission = personnel('Tn Dissident', { icons: '[TN]' });
    const inDeck = personnel('Tn Dissident', { icons: '[TN]' });
    const table = {
      missions: slotsOf([{ awayTeam: [atMission] }]),
      core: [card('Dark Dissension', 'event')],
      hand: [],
      discard: [],
      brig: [],
      score: 0,
    };
    const attributes = attributesOnTableOf(table, true);
    expect(attributes[atMission.id]).toBeDefined();
    withAttributes(
      attributes,
      <DownloadChoiceCarousel title="Test" cards={[inDeck]} max={1} discount={0} onConfirm={() => {}} onClose={() => {}} />,
    );
    expect(screen.getAllByTestId('pile-carousel-card').length).toBeGreaterThan(0);
    expect(screen.queryByTestId(/^whole-card-/)).toBeNull();
  });
});
