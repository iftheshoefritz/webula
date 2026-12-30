# Browser checks

How to check the practice table, and the rest of the app, in a browser with `agent-browser`. Read it
before any browser check of the practice table, and before any check that needs a drag, touch, a
mouse with modifier keys, hover, a screen size, offline play, or a state that exists only during a
drag or after a drop. AGENTS.md › "Browser checks" holds the start command and the rules every
check follows; the fixtures are in `docs/practice-fixtures.md`.

## The saved game and the fixtures

The practice table saves its game in localStorage, and a fixture keeps its game under
`practiceGame:fixture=<value>`, so a reload shows the game of the last visit. `reset=1` deals the
fixture again, and the new game replaces the save. The game menu splash opens on every load and
covers the table; `menu=0` starts with it closed. The usual check URL is
`/decks/practice?fixture=1&reset=1&menu=0`. `practice_drag.sh` stops with a message when the
splash is open.

The hand of `?fixture=piles` holds the Tricorder (`card-1`), two events (`card-7`, `card-8`), two
interrupts (`card-9`, `card-10`) and two ships (`card-39`, `card-40`). The examples below use them.
`docs/practice-table.md` describes the places of the table; read it before you change one.

## The minimum screen

The smallest screen the practice table supports is an iPhone SE (2nd generation) in landscape,
667×375 CSS px (`MIN_SCREEN` in `tableScale.ts`).

Scale 1 is a 320 px tall table, so at 667×375 the table draws at a scale of about 1.17. A layout
that must fit the minimum screen must fit it at that scale. `agent-browser` opens an 800×600 page.
To check that a layout fits the minimum screen, set the size first:

```bash
npx agent-browser set viewport 667 375
```

Headless Chromium, a desktop and Android give a safe-area inset of 0, so a check there does not test
the inset layout of an iPhone.

## `practice_drag.sh`

To check a drag and drop on the practice table, use the script. It takes a card ID and a target
name, a `data-zone`, or, when no element has that `data-zone`, a `data-testid` (a name, not a CSS
selector), and prints the zone the card is in after the drag. For a card that left the DOM (a
mission pile, a closed hand, a pile's bottom), it prints the badge whose `aria-label` gained a card,
and says so when none or more than one did. Each printed name is a valid target, except two
fallbacks: the counter of the cards on a mission prints the mission's name, and a crew badge with
no `data-zone` ancestor prints the ship's name. If it prints a `card-list-panel-` name, the card did
not move. The script opens a closed hand that holds the card and closes it again; it opens no card
list panel, mission pile or crew. When the card is covered, it names what covers it and how to
clear it. `--touch` drags with a finger.

```bash
bash scripts/practice_drag.sh card-7 core
bash scripts/practice_drag.sh card-8 brig
bash scripts/practice_drag.sh card-39 ship-row-0                 # prints crew-card-39
bash scripts/practice_drag.sh card-1 mission-pile-awayTeam-0     # prints mission-pile-awayTeam-0
bash scripts/practice_drag.sh --touch card-7 core
```

| Target | Takes |
|---|---|
| `hand`, `dilemmaHand` | the card into the hand |
| `core`, `brig` | the card; the script aims at free space, not under the closed hand's fan |
| `on-<id>` | a core or brig card: the zone, or placed on that card after an 800 ms hold |
| `draw-pile-top`, `draw-pile-bottom`, `dilemma-pile-top`, `dilemma-pile-bottom` | the card on that end; the script prints the half |
| `mission-under-<i>` | a dilemma under the mission |
| `mission-on-<i>` | a dilemma placed on the mission; a personnel or equipment to the away team; a ship to the ship row |
| `mission-pile-awayTeam-<i>` | the badge, shown only with an away team; a drop there lands on `mission-on-<i>` |
| `ship-row-<i>` | a ship only; any other card stays where it was |
| `crew-<ship id>` | a personnel or equipment boards; a ship goes to its row; any other card is placed on the ship |
| `dilemmaStack`, `stack-slot-<id>` | the attempt layout's stack, before that card |
| `resolving` | the Play target, which shows only while a resolve-on-play event is dragged from the hand with "Resolve events automatically" on, or an interrupt whose order the orders segment offers |

A card list panel's grid (`card-list-panel-<location>`, for the draw deck `card-list-panel-drawDeck`)
is not a drop target: use its `data-testid` to find or open the panel, not to aim a drag. A drag
out of an open panel lands (of a carousel, its middle card); a drag into one cannot. To put a card into a
crew, drag it out of a mission's card list panel onto `crew-<ship id>`.

Do not build a hand drag by hand. A mouse down on the open hand closes the fan and the table
reflows, so read the target's rect after the drag starts; the cards of the fan overlap, so find a
point where `document.elementFromPoint` returns the card; and a release less than 24 px from the
press point cancels the drag. `collisionDetection.ts` ranks a drop by `pointerWithin` first, so the
pointer must stop inside the target. `npx agent-browser drag '<from>' '<to>'` works only for a card
no other card covers, such as one in a card list panel: on a hand card it reports `Done` and moves
nothing.

`practice_drag.sh` does not hold, so it never places a card on a core or brig card. To check a
placement, time the hold with `cdp_input.sh mouse-path` (or `touch-path`): it presses, makes the
8 px first move, glides to each `<x>,<y>,<hold-ms>` in turn, and releases at the last, in one call.
A sequence of `agent-browser` calls cannot rest for less than about 600 ms each. To see when a card
armed, watch `data-highlight` with a `MutationObserver`: the armed `on-<id>` gets `over`.

```bash
bash scripts/cdp_input.sh mouse-path 391 575 227,592,500 227,547,300 227,592,1000
```

Give `data-zone` only to a real drop target, and `data-card-id` to a draggable card; a zone name is
a value of `Zone` in `tableReducer.ts`. Use `data-testid` for an element a test must find but a
drag must not target. The Jest tests call `onDragEnd` directly, so only the browser checks the
pointer sensor and the drop targets on the real layout.

## Undo

To compare the draw deck before and after an undo, read it from the save; the histories are under
the game's key followed by `:history`:
`JSON.parse(localStorage.getItem('practiceGame:fixture=piles')).table.drawDeck.map(c => c.id)`.

## A mission attempt

On `?fixture=piles`, Moab IV (mission 0) is a planet mission with the away team: tap the lower half
of its card, wait out the 250 ms double-tap window, then tap Attempt and Start. Bilana System
(mission 2) is a space mission with the crewed ship: tap the ship, then Attempt. The attempt is
saved, so start with `reset=1`. The mission row is not mounted in the attempt layout, so the other
missions' drop targets do not exist then: tap the eye button ("View the full table"). At a space
mission, aim a drop at the away team at `mission-on-<i>`.

```bash
# on ?fixture=attempt-choose, after Draw dilemma and a drop or two into the stack
bash scripts/practice_drag.sh card-82 stack-slot-card-77   # prints dilemmaStack
# on ?fixture=attempt, where card-7 is an event in the hand
bash scripts/practice_drag.sh card-7 attempt-placed-on-2
# on ?fixture=piles, in an attempt at Moab IV
bash scripts/practice_drag.sh card-1 attempt-away-team-0   # prints attempt-away-team-0
```

## Desktop mode: a fine pointer

Headless Chromium has no pointer device, so the page draws its touch layout and `(hover: hover)`,
which every Tailwind `hover:` class needs, does not match. A check that names the desktop, a mouse
or hover must open the page with the script, and no other method:

```bash
bash scripts/agent_browser_desktop.sh 'http://localhost:3000/decks/practice?fixture=piles&reset=1&menu=0'
```

Quote the URL. It prints `pointer: fine = true` and `hover: hover = true` and exits 0, or `false`
and exits 1. Do not patch `window.matchMedia` with `--init-script`: CSS still sees no pointer. The
script restarts only your session; it stays in desktop mode until `npx agent-browser close`.

## Touch, modifier keys, and screen size

`scripts/cdp_input.sh` sends raw CDP input to the open page and prints the pointer events the page
saw. A point is `<x> <y>` or a CSS selector.

```bash
bash scripts/cdp_input.sh tap 20 20
bash scripts/cdp_input.sh pan '[data-testid="card-list-panel-awayTeam"]' 0 -200   # prints scrollTop before and after
bash scripts/cdp_input.sh double-tap '[data-card-id="<the mission card id>"]'      # double-click on desktop
bash scripts/cdp_input.sh mouse-drag 408 48 300 150 --mod shift                    # shift, ctrl, meta, alt
bash scripts/cdp_input.sh touch-path 297 190 377,194,150 319,593,400 --first 10,0
```

A pan the browser takes ends in `pointercancel`. Do not use `Input.synthesizeScrollGesture`: it
scrolls nothing headless. A double-tap needs two presses within 250 ms, so use `double-tap`, not
two `tap` runs. `agent-browser keydown Shift` sets no `shiftKey` on later mouse events: use `--mod`.
A selection box must start on empty grid space, not the scrollbar, and with no hover preview open
(open the panel with a DOM `click()`). The first move of `touch-path` and `mouse-path` is mostly
upward, which a scrolling grid takes as a pan: in a panel use `--first` with a sideways move.

For a screen size, `bash scripts/agent_browser_desktop.sh --screen 1920x1080 '<url>'`, then
`cdp_input.sh click '[data-testid="fullscreen-button"]'`; fullscreen needs a trusted click. With no
fine pointer: `npx agent-browser close`, then
`npx agent-browser --args "--screen-info={1920x1080}" open '<url>'`.

## The service worker and offline checks

`yarn dev` builds and registers no service worker. For a check of the worker or offline play, run
`yarn build && NEXT_PUBLIC_AGENT_BROWSER=1 yarn start`, never beside `yarn dev` (both use port
3000). Pages in `SHELL_PATHS` register it. Open the page online first and check
`navigator.serviceWorker.controller`, then:

```bash
bash scripts/cdp_input.sh offline-reload 'http://localhost:3000/decks/practice?fixture=1&menu=0'
```

The network comes back when the command ends; the page stays as it loaded, so read it with
`snapshot` or `eval`. A URL that starts with `chrome-error://` is a page the worker did not serve.
To ask for an update, run
`npx agent-browser eval "navigator.serviceWorker.getRegistration().then(r=>r.update())"`.

## A click that does not click

`npx agent-browser click 'button:has-text("<label>")'` fails silently on this page: it reports
success and the button does not fire. Click by `ref=eN` from a snapshot, or use the DOM and read
the result in the same call:

```bash
npx agent-browser eval "(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()==='Shuffle');b.click();return 'clicked'})()"
```

## To check a state that exists only during a drag

`agent-browser drag` finishes in one call. To read a mid-drag state, such as a drop highlight, hold
the drag open:

```bash
npx agent-browser mouse move <x> <y>      # over the card to drag
npx agent-browser mouse down
npx agent-browser mouse move <x+4> <y-8>  # small move first
npx agent-browser mouse move <tx> <ty>    # then to the target
npx agent-browser eval "..."              # read the DOM here
npx agent-browser mouse up
```

The small first move matters: the `PointerSensor` needs 8 px, so a single large move starts no
drag. Get coordinates with `npx agent-browser get box '[data-zone="..."]'`.

## To check a state that exists only after a drop

The landed cue, a badge's bump and the drag overlay last about 450 ms, shorter than one call.
Record them:

```bash
bash scripts/watch_landed.sh install            # again after every open or reload
bash scripts/practice_drag.sh card-8 core
bash scripts/watch_landed.sh print              # prints the record, then clears it
```

## The clips of the Controls panel

A row of `src/app/decks/practice/controls.ts` that sets `clip` plays a clip from
`public/controls/`. With the dev server running:

```bash
bash scripts/record_controls.sh mission-drop-halves           # both columns of one row
bash scripts/record_controls.sh mission-drop-halves touch     # one column
bash scripts/record_controls.sh --all
```

It needs `ffmpeg`, and warns when a file is over 200 KB. A row's gesture is its entry of `GESTURES`
in `scripts/record_controls.mjs`. No CI job runs it: when you change a gesture a clip shows,
record that row and commit the files in the same PR. `controlClipFiles.test.ts` fails when a file
is missing or over 200 KB.
