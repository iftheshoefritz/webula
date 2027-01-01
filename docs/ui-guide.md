# UI guide

Read this file before you add or change UI. Find the job the player does, reuse the component it
names, and keep the behaviour it gives. A plan that needs a new component says why none of these
fits. The detail of each component is in the comment at the top of its file; this guide does not
copy it, and it names no CSS class or size.

Each rule cites the issue where the owner decided it. A pattern that nobody decided is under "Not
decided" at the end: do not copy it as a rule.

Each entry gives one place to see the component. On the practice table, add `&reset=1&menu=0` to
the URL; `docs/browser-checks.md` explains both. `docs/practice-fixtures.md` lists the fixtures.

## The whole app

**Colours.** The whole app shares one theme of colours, buttons and dialogs (#3127). The theme is the
`@theme` block of `src/styles/globals.css` (#3136). A selected item
is green, the theme's `accent` (#3127, #3131). The `danger` red is for an action that overwrites or
discards (#3130). The muted text stays light enough to read (#3133). `src/tests/themeContrast.test.ts` holds
the pairs that must stay readable.

**Sizes and corners.** Text sizes, corners and letter spacing use the standard Tailwind names with
their standard values (#3135). `text-2xs` (11 px), `text-3xs` (10 px) and `text-4xs` (9 px) are ours,
for the small screen. Never give a standard name another value in the theme:
`src/tests/themeStandardNames.test.ts` fails when it does.

**Press a button.** `Button` (`src/components/Button.tsx`): `primary` for the main action, `secondary`
beside it, `danger`, and `icon` for a glyph with an `aria-label`. `size="sm"` makes a small primary,
secondary or danger (#3155); a `className` carries only layout. A look is shared as a component,
not as one more class (#3127). See it on Compare deck of `/decks?fixture=1`.

**Answer a dialog.** `Dialog` (`src/components/Dialog.tsx`): the backdrop, the box, the X at the top
right (`PanelCloseButton`, #1780), a tap on the backdrop and Escape close it, and Escape closes only
the top layer. Only the body scrolls, so the X and the last button stay in view at 667×375. A dialog
over a dialog passes `nested`. See it in Compare deck of `/decks?fixture=1`, or the decklist of the game
menu on `/decks/practice?fixture=piles`.

**Open a small view from a place.** `Popover` (`src/components/Popover.tsx`): the backdrop, the frame,
the title and the X of `Dialog`, at the place the caller gives, such as above the dilemma pile
(#3155). It does not dim, so the cards beside it stay in view; a view the game waits on, such as a
mandatory response, passes `dim`. Use it for a view tied to a spot on the table; use `Dialog` for a
choice that is not. See it on the ability stack of `/decks/practice?fixture=bot-responses`.

**Close a panel.** Every panel has a close button at its top right corner (#1780):
`PanelCloseButton` (`src/components/PanelCloseButton.tsx`). See it on a card list panel of
`/decks/practice?fixture=piles`.

**Pick from a list.** `ChoiceOption` (`src/components/ChoiceOption.tsx`): a `row`, a card `image` or a
`chip`. Selected is green and shows a check mark or a frame as well as the colour; disabled is
faded (#3131). See it in the resolve steps of `/decks/practice?fixture=resolving`.

**Read a prompt.** A prompt gives the minimum text for the choice, not the game text (#2660), and
shows icons, not `[Xxx]` (#2661): `renderWithIcons` of `src/components/IconText.tsx`. See it in
`ResolvePrompt` (`src/app/decks/practice/ResolvePrompt.tsx`) on `/decks/practice?fixture=resolving`.

**No text where the card image explains what to do** (#3258). Show no card name and no game text
that the card image beside it already shows: the card image gets the space, a press and hold
previews it (`useCardHold`, `CardPreview`), and the text stays only as an `aria-label` for a screen
reader. A colour or an icon helps the player instead. Keep a short text only where the image cannot
tell two things apart, such as a number on two abilities of one card. See it in **An ability is
available**, **A response is offered**, the resolving panel's condition line (the status alone, #3261),
and the carousel of Common Purpose (the place alone; the affiliation is in the `aria-label`). A text
with no image of its card beside it, such as a row of a list or a button for a card in the core or
the hand, keeps its name: nothing else says what it is.

## The practice table

`docs/practice-table.md` holds the layout and the scale of the table. Read it before you change
either.

**Look at the table.** `ViewTableButton` (`src/app/decks/practice/ViewTableButton.tsx`), the big
struck-out eye, hides a panel, a carousel or a layout so the player sees the table (#3109). It is
not the open eye that reveals a card. See it on the carousel that `/decks/practice?fixture=resolving` opens, or on any panel of
`/decks/practice?fixture=piles`.

**Resolve a card.** Every card that resolves uses the same resolving panel (#2659): `ResolvingPanel`
(`src/app/decks/practice/ResolvingPanel.tsx`), with its steps, its prompt and its small card. Add a step to it; do not write a panel for one card. See it on `/decks/practice?fixture=resolving`:
its X collapses the step's carousel to the small card, which a tap opens again.

**An ability is available.** It looks different from a selected item (#3115): a still, solid amber
border on the card and a round amber icon button with no word at its corner, `TableCardUseBadge` of
`src/app/decks/practice/TableCardUseContext.tsx` (#3125, #3258). A tap on the icon takes the use; the
card's own tap, hold and drag stay as they are. A card with several uses shows an icon for each,
numbered. A mission's spend of counters (`MissionSpendButton`, #3261) is the same amber icon with the
number of counters it costs. Amber is for an available ability, green for a selection. See it on
`/decks/practice?fixture=turnstart`, and the spend on `/decks/practice?fixture=missions`.

**A card can be played.** A hand card the player can play now shimmers in blue, the `playable` theme
colour (#2998, #3234): a thin ring, a slow glow pulse and a faint light band around the edge, softer on the
closed hand and a still glow under reduced motion. A selection's green ring replaces it. `HandPlayableRing` and `useHandPlayable` of
`src/app/decks/practice/HandPlayableContext.tsx`, from `handPlayableOf` (`handPlayable.ts`). Blue is for
a playable card; it is not the green of a selection or of the landed ring, nor the amber of an ability.
The other cards are not dimmed; a drag of one shows a red no entry sign over the card (`DragNotPlayableSign`,
#3235), and the open hand's card button gives the reason as its `title` and `aria-description`. See it on
`/decks/practice?fixture=piles`.

**A response is offered.** `TriggerOffers` (`src/app/decks/practice/TriggerOffers.tsx`): a small stack
of card images with an amber border, directly above the dilemma pile (#3137). A tap opens a `Popover`
to Use or Skip each offer (#3155): a large card image over Use and Skip, with no name and no trigger
text, since the image carries them (#3258). Every trigger offer shows in it, the start-of-turn ones too, and its
Pass declines every optional one (#3279). A card in sight that is the source of an offer also carries the ability
mark of "An ability is available", except a hand card's response, which already shimmers. Only a mandatory response
opens by itself, and dims the table. See it on `/decks/practice?fixture=bot-responses`.

**The cost of a play.** `ChargeChip` (in `src/app/decks/practice/TurnCounters.tsx`): one line to the
left of the ability stack, with each card and its cost (#3139). A tap opens a `Popover` titled Cost,
with Free, minus and plus (#3155). See it after a play on `/decks/practice?fixture=costs`.
The expected cost before the drop is `DragCostBadge`, on the drag overlay (#1839): it prices the drop with
`dropMovesOf` and `dropCharges`, so it shows the number the chip then shows.

**Act on the cards of a place.** `cardActions()` and `CardActions`
(`src/app/decks/practice/CardActions.tsx`): one list for the grid panel and the carousel (#3132). An
action that cannot act yet shows disabled, not hidden. See it on the away team of `/decks/practice?fixture=piles`.

**Pick cards.** The hand, the carousel and the grid panel select with the same green as
`ChoiceOption` (#3131). A pile opens in `PileCarousel` (`src/app/decks/practice/PileCarousel.tsx`):
a tap on a side card brings it to the middle, a tap on the middle card selects it. See it on the
draw deck of `/decks/practice?fixture=piles`.

**Look at a card.** The tap acts, the hold looks: a press and hold shows `CardPreview`
(`src/app/decks/practice/CardPreview.tsx`) through `useCardHold`
(`src/app/decks/practice/useCardHold.ts`), and the release hides it (#763). A new card on the table
uses the hook, not a tap. See it on the hand of `/decks/practice?fixture=piles`.

**Drag a card.** `usePracticeDrag` (`src/app/decks/practice/usePracticeDrag.ts`) and the drop targets,
such as `PlayTarget` (`src/app/decks/practice/PlayTarget.tsx`). A panel or a carousel hides during
the drag, so every zone stays open to the drop. See it with `scripts/practice_drag.sh` on
`/decks/practice?fixture=piles`.

**Put an overlay above another.** Add a `LAYER_*` constant in its place in `src/lib/layers.ts`, not a
bare z-index in the component (#897). Its header comment holds the order.

**Fit the minimum screen.** Every screen of the table works at 667×375 (`MIN_SCREEN` in
`src/app/decks/practice/tableScale.ts`), with the X and the last button of a dialog in view.
`docs/browser-checks.md` says how to check it.

## Not decided

- **The colour of a warning.** An amber border marks an available ability, and amber marks also the warnings of
  `AttemptPanel`, `CompletionEffectPanel` and `CompletionCoverPanel`. Do not add another amber warning without a decision.
- **Buttons outside `Button`.** Many buttons still write their own utilities or the `btn-*` classes of
  `src/styles/globals.css`.
- **Z-indexes outside the practice table.** The search and the deck builder use bare z-index values.
