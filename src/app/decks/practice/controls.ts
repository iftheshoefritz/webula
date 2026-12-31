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

// The text for touch, and for a mouse with each "Tap" and "tap" read as "Click" and "click".
const tapOrClick = (text: string) => ({ touch: text, mouse: text.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click') });

export const CONTROL_ROWS: ControlRow[] = [
  // Basics
  {
    id: 'opening-hand',
    section: 'Basics',
    action: 'Draw the opening hand',
    ...both('Draw 7, in the left column of a new game, draws 7 cards at no cost.'),
  },
  {
    id: 'draw-card',
    section: 'Basics',
    action: 'Draw a card',
    ...tapOrClick('Tap the draw deck. In the Play segment a draw costs 1 counter.'),
  },
  {
    id: 'open-hand',
    section: 'Basics',
    action: 'Open and close the hand',
    ...tapOrClick('Tap the hand to open it. Tap outside the fan to close it.'),
  },
  {
    id: 'playable-cards',
    section: 'Basics',
    action: 'See what you can play',
    ...both('In the open hand, a blue ring marks each card you can play now. Drag any other card to read why you cannot.'),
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
    id: 'drag-cost',
    section: 'Basics',
    action: 'See the cost of a play',
    ...both(
      'While you drag a card over a place where it would be played, a badge on it shows the cost. ' +
        "It turns amber when the play takes you over the turn's limit.",
    ),
  },
  {
    id: 'no-rules',
    section: 'Basics',
    action: 'The rules',
    ...both(
      'The table leaves most rules to you: a card lands almost anywhere you drop it. ' +
        'Turn on "Check uniqueness and limits" in Settings & help for a warning when a play breaks one of those rules.',
    ),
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
    touch:
      'Double-tap the mission card. Completing scores nothing, so change the score by hand. ' +
      'Some missions then open a panel with their effect.',
    mouse:
      'Double-click the mission card, or Tab to it and press Enter. Completing scores nothing, so change the score by hand. ' +
      'Some missions then open a panel with their effect.',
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
    ...tapOrClick(
      'Tap the away team badge, the slivers above a mission, the event or dilemma badge, the discard pile, a card in the core or the brig, or, during an attempt, the dilemma stack. ' +
        'Crews, away teams and piles open in a carousel.',
    ),
  },
  {
    id: 'carousel',
    section: 'Piles and panels',
    action: 'Look through a carousel',
    ...tapOrClick('Tap a side card or the slider to bring a card to the middle, or drag a side card sideways to scroll.'),
  },
  {
    id: 'drag-out-of-panel',
    section: 'Piles and panels',
    action: 'Move a card out of a panel',
    touch:
      'Drag it onto the table. In a carousel, drag the middle card. ' +
      'In a grid, a first move up or down scrolls, and a first move sideways drags the card.',
    mouse: 'Drag it onto the table. In a carousel, drag the middle card.',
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
  {
    id: 'view-table',
    section: 'Piles and panels',
    action: 'Look at the table behind a panel',
    ...both(
      'The crossed-out eye hides the panel or the carousel. The small card a panel leaves brings it back, ' +
        'and so does the Back to button of a carousel.',
    ),
  },

  // Mission attempt (#1224)
  {
    id: 'start-attempt',
    section: 'Mission attempt',
    action: 'Start an attempt',
    touch:
      'Tap the bottom half of a planet mission to open its away team, or tap a ship at a space mission to open its crew, then tap Attempt. ' +
      'Set the personnel and the number to subtract, read "draw/spend N", and tap Start. ' +
      "Against the bot, Draw and Spend are the bot's numbers.",
    mouse:
      'Click the bottom half of a planet mission to open its away team, or click a ship at a space mission to open its crew, then click Attempt. ' +
      'Set the personnel and the number to subtract, read "draw/spend N", and click Start. ' +
      "Against the bot, Draw and Spend are the bot's numbers.",
  },
  {
    id: 'draw-dilemma',
    section: 'Mission attempt',
    action: 'Draw dilemma',
    ...both(
      'In the dilemma choice, each Draw dilemma draws one dilemma into the dilemma hand and opens it. ' +
        'The count beside it, "Drawn 3 of 9", does not stop you at N: past it, it turns amber. ' +
        'Against the bot, the bot draws and chooses.',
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
    action: 'Stop, Stop all, Select all, Shuffle, Move to…',
    ...tapOrClick(
      'While facing dilemmas, under the attempting personnel: tap cards to select them, then Stop or Unstop. Stop all stops every one, Unstop all unstops every one once all are stopped, and Shuffle shuffles the away team or the crew. ' +
        'Select all selects every card, and Move to… sends the selected cards to another place.',
    ),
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
    action: 'Attempt done',
    ...both(
      'Ends the attempt and puts the dilemmas left in the stack under the mission, face up. ' +
        'Complete the mission first: if it is not complete, the attempt fails and its remaining personnel are stopped.',
    ),
  },

  // More than one card
  {
    id: 'select',
    section: 'More than one card',
    action: 'Select',
    touch: 'Tap the cards in a panel or in the open hand. In a carousel, tap the middle card.',
    mouse:
      'Click the cards in a panel or in the open hand. In a carousel, click the middle card. ' +
      'Or drag a box on the empty space. Shift, Ctrl or Cmd adds to the selection.',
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
      'Select, then Stop. A crew panel or an away team panel also has Stop all, which reads Unstop all once every personnel is stopped. ' +
        'Select all selects every card there, and Select at random adds one personnel that is not stopped.',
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
      'The turn button shows the turn and its segment: Play, Orders, Discard. A press goes to the next segment; at the end of the turn it adds 1 to the turn and unstops every personnel. ' +
        'It waits while a card resolves.',
    ),
  },
  {
    id: 'counters',
    section: 'Buttons',
    action: 'Counters',
    ...tapOrClick(
      'The number under Play, such as 3/7, shows the counters you spent and the limit of the turn. Tap it to see each cost, correct one, or change the limit.',
    ),
  },
  {
    id: 'cost-line',
    section: 'Buttons',
    action: 'The cost of a play',
    ...tapOrClick(
      'After a play, a line above the dilemma pile shows its cost for 5 seconds. Tap it, then Free, minus or plus, to make the play free or to change the cost.',
    ),
  },
  {
    id: 'abilities',
    section: 'Buttons',
    action: 'Use an ability',
    ...tapOrClick(
      'A stack of cards above the dilemma pile holds the abilities you can use now: tap it, then Use or Skip. ' +
        'A small button on a card, such as Order, uses that card.',
    ),
  },
  {
    id: 'play-target',
    section: 'Buttons',
    action: 'Resolve an event',
    ...both(
      'With "Resolve events automatically" on, drag an event that resolves at once up onto the Play target, and follow the panel. ' +
        'An interrupt with an order goes there too, in the Orders segment.',
    ),
  },
  {
    id: 'discard-excess',
    section: 'Buttons',
    action: 'Discard down to 7',
    ...both('In the Discard segment with more than 7 cards in hand, pick the extra cards in the hand, then Discard.'),
  },
  { id: 'score', section: 'Buttons', action: 'Score − / +', ...both('Changes the score by 5.') },
  {
    id: 'shuffle',
    section: 'Buttons',
    action: 'Shuffle',
    ...both('On the draw deck and the dilemma pile, and in the panel or carousel of a pile, a crew or an away team.'),
  },
  {
    id: 'selection-buttons',
    section: 'Buttons',
    action: 'Discard, Flip, Top, Bottom',
    ...both(
      'Act on the selection in a panel or a carousel. In the open hand, → top and → bottom send the selected cards to the draw deck. ' +
        'In the discard pile, Remove from game takes them out of the game.',
    ),
  },
  {
    id: 'fullscreen',
    section: 'Buttons',
    action: 'Fullscreen',
    ...both(
      'The button under the menu button. On an iPhone it shows how to add the table to the home screen instead. ' +
        'After a reload or a sign-in, Back to fullscreen takes you back. ' +
        'On an iPad, a quick swipe down in Safari also leaves fullscreen; the table opened from the home screen does not.',
    ),
  },
  {
    id: 'undo-redo',
    section: 'Buttons',
    action: 'Undo, Redo',
    touch: 'The two arrows under the menu button take back the last action, or do it again.',
    mouse:
      'The two arrows under the menu button take back the last action, or do it again. ' +
      'Also Ctrl+Z or Cmd+Z, and Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y.',
  },
  {
    id: 'game-log',
    section: 'Buttons',
    action: 'Game log',
    ...both('The button under undo and redo. Opens the game log.'),
  },
  {
    id: 'game-menu',
    section: 'Buttons',
    action: 'The game menu',
    ...both(
      'Continue, Decklist, Load deck, Edit current deck, Reset, and Settings & help. ' +
        'The game saves itself and comes back on the next load, and Reset deals a new game.',
    ),
  },
  {
    id: 'settings',
    section: 'Buttons',
    action: 'Settings & help',
    ...both(
      'In the game menu: Controls, Resolve events automatically, Check uniqueness and limits, Choose cards in a carousel, Lean in on a mission, Offline, All settings and About.',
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
