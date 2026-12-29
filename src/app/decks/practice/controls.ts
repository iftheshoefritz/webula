// Every action of the practice table, for touch and for a mouse (#1088). The Controls panel of
// the game menu shows these rows, and the clip recorder of #1089 reads them too, so the `id` of a
// row is stable: the clip files take their names from it.
//
// When the gesture is the same for touch and for a mouse, `touch` and `mouse` hold the same
// string, and the panel shows it once. The words follow `docs/ubiquitous-language.md`.

export const CONTROL_SECTIONS = [
  'Basics',
  'Missions and ships',
  'Piles and panels',
  'Mission attempt',
  'More than one card',
  'Buttons',
] as const;

export type ControlSection = (typeof CONTROL_SECTIONS)[number];

export type ControlRow = {
  id: string;
  section: ControlSection;
  action: string;
  touch: string;
  mouse: string;
  // Which clips exist for the row (#1089); `clipFiles` gives their paths.
  clip?: { touch?: boolean; mouse?: boolean };
};

// The same text for touch and for a mouse.
const both = (text: string) => ({ touch: text, mouse: text });

export const CONTROL_ROWS: ControlRow[] = [
  // Basics
  {
    id: 'draw-card',
    section: 'Basics',
    action: 'Draw a card',
    ...both('Tap the draw deck.'),
  },
  {
    id: 'open-hand',
    section: 'Basics',
    action: 'Open and close the hand',
    ...both('Tap the hand to open it. Tap outside the fan to close it.'),
  },
  {
    id: 'card-preview',
    section: 'Basics',
    action: 'See a card large',
    touch: 'Press and hold the card.',
    mouse: 'Hover over the card.',
  },
  {
    id: 'move-card',
    section: 'Basics',
    action: 'Move a card',
    ...both('Drag it to where it goes. A release near the point where the drag started cancels the drag.'),
    clip: { touch: true, mouse: true },
  },
  {
    id: 'no-rules',
    section: 'Basics',
    action: 'The rules',
    ...both('The table does not enforce the rules: a card lands almost anywhere you drop it.'),
  },

  // Missions and ships
  {
    id: 'mission-drop-halves',
    section: 'Missions and ships',
    action: 'Drop on a mission',
    ...both(
      'The top half puts a dilemma under the mission. The bottom half places it on the mission card. ' +
        'A personnel or an equipment joins the away team, and a ship goes to the ship row.',
    ),
    clip: { touch: true, mouse: true },
  },
  {
    id: 'ship-drop',
    section: 'Missions and ships',
    action: 'Drop on a ship',
    ...both('A personnel or an equipment boards the crew, and any other card is placed on the ship.'),
  },
  {
    id: 'open-crew',
    section: 'Missions and ships',
    action: 'Open the crew',
    touch: 'Tap the ship.',
    mouse: 'Click the ship.',
  },
  {
    id: 'complete-mission',
    section: 'Missions and ships',
    action: 'Complete a mission',
    touch: 'Double-tap the mission card. Completing scores nothing, so change the score by hand.',
    mouse: 'Double-click the mission card, or Tab to it and press Enter. Completing scores nothing, so change the score by hand.',
    clip: { touch: true, mouse: true },
  },
  {
    id: 'flip-mission',
    section: 'Missions and ships',
    action: 'Flip a double-sided mission',
    ...both('The Flip button on the mission. This is not the Flip of a selection, which turns cards face down.'),
  },

  // Piles and panels
  {
    id: 'open-panel',
    section: 'Piles and panels',
    action: 'Open a panel',
    touch:
      'Tap the away team badge, the slivers above a mission, the event or dilemma badge, a card in the core or the brig, or, during an attempt, the dilemma stack.',
    mouse:
      'Click the away team badge, the slivers above a mission, the event or dilemma badge, a card in the core or the brig, or, during an attempt, the dilemma stack.',
  },
  {
    id: 'drag-out-of-panel',
    section: 'Piles and panels',
    action: 'Move a card out of a panel',
    touch: 'Drag it onto the table. A first move up or down scrolls the panel, and a first move sideways drags the card.',
    mouse: 'Drag it onto the table.',
    clip: { touch: true },
  },
  {
    id: 'download',
    section: 'Piles and panels',
    action: 'Download',
    ...both(
      "The Download button of the draw deck or the dilemma pile, select cards, then Download. They go into the hand, and the pile shuffles. The dilemma pile's Download works only in the dilemma choice of an attempt.",
    ),
  },
  {
    id: 'reveal-pile',
    section: 'Piles and panels',
    action: 'Look at the top or bottom of a pile',
    ...both('The eye button, then Reveal top or Reveal bottom. Nothing moves.'),
  },

  // Mission attempt (#1224)
  {
    id: 'start-attempt',
    section: 'Mission attempt',
    action: 'Start an attempt',
    touch:
      'Tap the bottom half of a planet mission to open its away team, or tap a ship at a space mission to open its crew, then tap Attempt. ' +
      'Set the personnel and the number to subtract, read "draw/spend N", and tap Start.',
    mouse:
      'Click the bottom half of a planet mission to open its away team, or click a ship at a space mission to open its crew, then click Attempt. ' +
      'Set the personnel and the number to subtract, read "draw/spend N", and click Start.',
  },
  {
    id: 'draw-dilemma',
    section: 'Mission attempt',
    action: 'Draw dilemma',
    ...both(
      'In the dilemma choice, each Draw dilemma draws one dilemma into the dilemma hand and opens it. ' +
        'The count beside it, "Drawn 3 of 9", does not stop you at N: past it, it turns amber.',
    ),
  },
  {
    id: 'dilemma-into-stack',
    section: 'Mission attempt',
    action: 'Choose a dilemma',
    ...both(
      'In the dilemma choice, drag a dilemma from the dilemma hand onto the face-up dilemma stack. ' +
        'It goes in before the card you drop it on, or last on the right end, and a marker shows where.',
    ),
  },
  {
    id: 'order-dilemma-stack',
    section: 'Mission attempt',
    action: 'Order the dilemma stack',
    ...both(
      'Only in the dilemma choice: drag a dilemma along the stack, or open the stack and drag it there. ' +
        'The card on the left, "First", is revealed first.',
    ),
  },
  {
    id: 'face-dilemmas',
    section: 'Mission attempt',
    action: 'Face dilemmas, Back to choosing',
    ...both(
      'Face dilemmas turns the dilemma stack face down and puts the dilemma hand at the bottom of the dilemma pile. ' +
        'Back to choosing turns the stack face up again.',
    ),
  },
  {
    id: 'reveal-top-dilemma',
    section: 'Mission attempt',
    action: 'Reveal top dilemma',
    ...both('While facing dilemmas, the button on the dilemma stack turns its top card over.'),
  },
  {
    id: 'attempt-personnel-buttons',
    section: 'Mission attempt',
    action: 'Stop, Stop all, Unstop all, Shuffle',
    touch:
      'While facing dilemmas, under the attempting personnel: tap cards to select them, then Stop or Unstop. Stop all stops every one, Unstop all unstops every one once all are stopped, and Shuffle shuffles the away team or the crew.',
    mouse:
      'While facing dilemmas, under the attempting personnel: click cards to select them, then Stop or Unstop. Stop all stops every one, Unstop all unstops every one once all are stopped, and Shuffle shuffles the away team or the crew.',
  },
  {
    id: 'attempt-full-table',
    section: 'Mission attempt',
    action: 'The eye button, Back to attempt',
    ...both(
      'The eye button at the right of the attempt strip shows the whole table, and the attempt goes on. The full table shows no dilemma stack: ' +
        'Back to attempt, on the attempted mission, returns to the attempt.',
    ),
  },
  {
    id: 'attempt-done',
    section: 'Mission attempt',
    action: 'Done',
    ...both('Moves every dilemma still in the dilemma stack under the mission, face up, and ends the attempt.'),
  },

  // More than one card
  {
    id: 'select',
    section: 'More than one card',
    action: 'Select',
    touch: 'Tap the cards in a panel or in the open hand.',
    mouse: 'Click the cards in a panel or in the open hand, or drag a box on the empty space. Shift, Ctrl or Cmd adds to the selection.',
    clip: { mouse: true },
  },
  {
    id: 'move-selection',
    section: 'More than one card',
    action: 'Move a selection',
    ...both('Drag any selected card.'),
  },
  {
    id: 'stop-personnel',
    section: 'More than one card',
    action: 'Stop personnel',
    ...both(
      'Select, then Stop. A crew panel or an away team panel also has Stop all, which reads Unstop all once every personnel is stopped.',
    ),
  },
  {
    id: 'place-on-card',
    section: 'More than one card',
    action: 'Place a card on a card in the core or the brig',
    ...both('Drag it over the card and hold until the ring shows, then release.'),
    clip: { touch: true, mouse: true },
  },

  // Buttons
  {
    id: 'next-turn',
    section: 'Buttons',
    action: 'Next turn',
    ...both(
      'The turn button shows the turn and its segment: Play, Orders, Discard. A press goes to the next segment; at the end of the turn it adds 1 to the turn and unstops every personnel.',
    ),
  },
  { id: 'score', section: 'Buttons', action: 'Score − / +', ...both('Changes the score by hand.') },
  {
    id: 'shuffle',
    section: 'Buttons',
    action: 'Shuffle',
    ...both('On the draw deck, the dilemma pile, and in a panel.'),
  },
  {
    id: 'selection-buttons',
    section: 'Buttons',
    action: 'Discard, Flip, Top, Bottom',
    ...both('Act on the selection in a panel or the open hand.'),
  },
  {
    id: 'fullscreen',
    section: 'Buttons',
    action: 'Fullscreen',
    ...both('The button under the menu button. It is missing where the browser cannot go fullscreen, such as on iPhone Safari.'),
  },
  {
    id: 'game-log',
    section: 'Buttons',
    action: 'Game log',
    ...both('The button under the undo button. Opens the game log.'),
  },
  {
    id: 'game-menu',
    section: 'Buttons',
    action: 'The game menu',
    ...both(
      'Continue, Decklist, Load deck, Offline, Controls and Reset. ' +
        'The game saves itself and comes back on the next load, and Reset deals a new game.',
    ),
  },
];

// The rows of each section, in the order of `CONTROL_SECTIONS`.
export function controlsBySection(rows: ControlRow[] = CONTROL_ROWS): { section: ControlSection; rows: ControlRow[] }[] {
  return CONTROL_SECTIONS.map((section) => ({ section, rows: rows.filter((row) => row.section === section) }));
}

export type ControlColumn = 'touch' | 'mouse';

// The folder of the clips under `public/` (#1089). The service worker does not precache it
// (`next.config.mjs`), so the offline install stays small.
export const CONTROL_CLIPS_PATH = '/controls/';

export type ClipFiles = { webm: string; mp4: string; poster: string };

// The files of a row's clip for one column, or null when the row has no clip for it (#1090). The
// panel plays them, and the recorder of #1091 and its file test use the same paths.
export function clipFiles(row: ControlRow, column: ControlColumn): ClipFiles | null {
  if (!row.clip?.[column]) return null;
  const base = `${CONTROL_CLIPS_PATH}${row.id}-${column}`;
  return { webm: `${base}.webm`, mp4: `${base}.mp4`, poster: `${base}.webp` };
}
