# The practice table

The rules of the practice table (`/decks/practice`) that the code does not show at a glance.
Read this file before you change the layout or the scale of the table, its turn controls, an
attempt, the dilemma bot, or a card-text model. The code and its tests hold the detail: the test
ids, the log text and the card-by-card lists. How to check the table in a browser is in
`docs/browser-checks.md`.

## Layout and scale

Scale 1 is a table 320 px tall, and the card sizes in `MissionRow.tsx` and `TableCard.tsx` are the
sizes at scale 1. At the minimum screen, 667×375, the table draws at a scale of 375/320, about 1.17, and a layout
that must fit the minimum screen must fit it at that scale. The minimum screen was the first-generation iPhone SE,
568×320, before, and some comments and older issues still name it.

The missions and the ships draw at a mission scale of their own, never below the table scale. On a
touch screen they grow until a mission column with two rows of ships fills the height above the
bottom row, as far as the width allows five missions, the four gaps between them, a gutter on the
right and the column of the turn controls on the left. A desktop does the same with the whole
mission card. The mission row holds no dilemma stack: the stack lives only in the attempt layout.

The bottom row (the piles, the core, the brig and the closed hands over it) grows on a large screen
by one bottom-row scale: half the table scale, never below 1, never above 1.75, and never so large
that the mission column stops fitting above it. The size of the screen decides it, not the pointer,
so it is 1 at the minimum screen, on a phone and at 800×600. The sizes of the row are functions of
it in `flatRowWidths.ts`.

Only the practice route sets `viewport-fit=cover`, so on an iPhone the table draws under the home
indicator and the notch. The content column pads by the safe-area inset of each side, the scale
math works on the width less the left and right insets together, and the fixed overlays (the card
list panels, the preview, the flat fan, the menu splash, the modals) take the insets in CSS. The
constant gutters, such as the column of the turn controls, are measured from the content edge.

On a large desktop screen a hover preview opens only when it is 1.25 times the card under the pointer
(`previewSize.ts`), so a hover on the attempted mission shows none.

## The 3D table

The table always draws in 3D (`table3d.ts`). The board of missions and ships and the bottom row
lean away from the player as one plane: both take the same tilt about the same hinge on screen, the
middle of the bottom edge of the bottom row. The hands, the corner buttons and the turn and score
column stay flat in front, because the hands are `position: fixed` and a transformed ancestor would
re-anchor them.

Each tilted element sits inside its part's measured box, never on it, so the measurements of the
layout are those of a flat table and the sizes do not change. dnd-kit measures each droppable's
projected box and the browser hit-tests the tilted cards as drawn, so a drop or a tap lands where
the card shows. The flat attempt layout does not tilt.

### The camera

A camera over the table (#2246) leans in on one mission slot, as a player leans on their elbows over
it (#2243). It is a pan and a dolly, `translate3d(x, y, z)` between the perspective and the tilt, so
it moves the plane in screen space, plus a lower tilt, 10° leaned in against 18° at rest. Both
tilted parts take the same camera, on the `TablePlane` elements inside the measured boxes, so the
layout measures a flat table and the table stays one plane. `solveCamera` in `table3d.ts` puts a
focus point of the plane on a point of the screen at a magnification, in closed form.

The preset of `useLeanCamera.ts` centres the slot horizontally on the screen and fits the slot's
mission, the slot of the dilemma stack (`leanStackSlot`: the next slot, or the one to the left for
the last slot) and, at a space mission, the ship row under it, between the reserved height of the attempt strip and the top of the closed hand. A planet or a
headquarters mission leaves the ship row out, so it leans in further, and fits the card and the away
team pile on it, 1.5 times the card's height (`leanPlanetFitHeight`, #2248). The fitted width is symmetric
about the mission's centre (`leanFitWidth`), so the stack's slot shows on either side. It reads layout sizes only,
never a projected box. The move lasts 1 s, at once under `prefers-reduced-motion`, and dnd-kit
measures the droppables again when it ends. The draw deck, the discard and the dilemma pile may
leave the screen while leaned in.

The setting "Lean in on a mission" (`practice-lean-in`) of the game menu turns the camera on; off,
the table is unchanged. It needs "Choose cards in a carousel" (#2250): with the carousel off the
toggle is disabled and the lean is off, and the stored value comes back with the carousel. With it on, an attempt aims it at the attempted mission (#2247), and View
full table or Attempt done takes it back to rest. With no attempt view, a dev hook aims it too:
outside production, `?lean=<mission index>` with the setting on leans in on that slot.

The draw deck, the dilemma pile and the discard pile draw layers of cards under the top card
(`pileDepth.ts`). A pile stands on the bottom row's baseline and its contents rise by its height,
while its box keeps its place, so the layers change no size, drop half or drag.

## The turn and score column

The turn and score controls sit in the left column, below the menu, fullscreen, undo, redo and game
log buttons, on touch and desktop alike. The bottom row holds no turn or score. The column sizes its
tap rows from the free height, between 32 and 44 px. Where 32 px does not fit, the "Turn" and
"Score" labels go first, and only then does the column go compact.

In fullscreen on iPadOS, WebKit draws its own close X over the top-left corner, and no CSS reaches
it. The corner column moves below it, and the table hides its own fullscreen button there, so the X
is the one way out. On a touch screen the corner buttons take the look of that X (`.btn-system`).
Safari on iPadOS also ends fullscreen on a quick swipe down anywhere on the page, and the page cannot
stop it: WebKit's swipe-down exit reads no scroll position, `overscroll-behavior`, `touch-action` or
`preventDefault()` (#1474, WebKit bugs 206855 and 227387); the home-screen app is the way to play
without the swipe.

## The turn

A turn has segments: play and draw, then orders, then discard when the hand holds more than 7 or an
end-of-turn trigger stands. The next-turn button advances through them. No segment refuses a move:
the table checks nothing that stops a player, it only warns.

The discard segment is the end of the turn (rulebook v4, "3. Discard Excess Cards", p. 13): an "at
the end of this turn" trigger, such as the kill of an attempt ability, is offered there, before the
next turn unstops anything, and its offer stands through the segment's discards until it is taken
or skipped. While it stands, the next-turn button reads "Resolve <card> first" but stays enabled,
and the turn can end with it unused.

The counters, the charges, the pending discounts and the use limits are all derived from the log.
The effects in progress are not: the order, the trigger and the plays of the play and draw segment are fields of the
table, `TableState.effect` (#2220), which the game model sets on the use, the take or the play, advances on each stage
and clears at their ends, so an undo, a redo and a reload bring it back with the
table.
A correction, of a charge or of the counter limit, is a log entry and never a change to the table,
and the log is read through its corrections (the effective log). An undo of any action therefore
gives back what it spent or used.

Where the game is in the rulebook's timing sequences is derived, never stored (#2005): `timingOf`
in `timing.ts` gives the turn, the segment, the step of the last action entry (a `TimingEvent`, one
per kind of game event, `STEP_OF_EVENT`) and the spans that hold, each with its subjects. Every game
event carries its step, and the trigger offers read their rows by it, through the opener of each
row's ability in the card definitions (`triggerRowsAt`): "At the start of each of your turns" rows
open at `turn.start`, "At the end of each of your turns" rows at `turn.end`, the discard segment.

The trigger offers of an event form a response window (#2006, `responseWindow.ts`), in the order
of Glossary › actions › Response actions (p. 15): cost modifiers, then prevents, then the mandatory
responses (no "may"), each copy its own, in any order, and only then the optional ones, with Pass,
which skips them all in one entry. A used prevent ends the other offers of its event. The kind of a
row is its ability's `response` and `mandatory` in the card definitions (`responseOfRow`). The
table still forces nothing: a mandatory offer keeps Skip.

A new game deals no hand: the column shows Draw 7 until the opening hand is drawn. The resolving
zone holds a list of cards, latest last (#2594). The last is the top card: only its effect runs, and
the panel, the small card and the prompt show it. Each card keeps its own play and progress, so a card
beneath the top carries on where it stopped once it is the top again. With more than one card, the
top card shows the zone's count in a count badge, in the panel and on the small card; there is no
fanned stack. A move into the zone waits until it is empty: only a use puts a card on top. An
interrupt played by its use, as an order, a response or an attempt ability, passes through the zone
whatever the "Resolve events automatically" setting (#2595): it is the top while the stages of its order
or trigger run, and goes to the discard pile, or out of the game, after the last stage. Its panel is
the resolving event's (#2659): the stage's step, the condition line, and Resolved → Discard (or →
Remove from game), which ends the order or trigger. An order's Cancel shows before its first step,
while its entry is the last of the log, and takes back the use whole (`cancelOrder`): the cost, the
play and the entry. An order of a card in play shows in the same panel, with Resolved in place of
Done or Skip, since the card stays where it is. An attempt ability's interrupt
has no stages: its change applies when the window of its play closes (#2675, below). While the zone
holds a card, the turn does not advance.

An interrupt has no cost (Types of Cards › Interrupt, p. 5), so no row of the hand on an interrupt
discards or destroys the card itself as a cost (#2520): such a cost would move the card before its use
plays it, and it would give no `played` event. A response at step 2.a, such as Temporal Delineation,
passes through the zone like any other. The one exception is the reveal button of Dessert Disaster
(`replacePick`) and Change of Heart (`selectAgain`): the reducer moves the card to the discard pile
directly, with no pass through the zone and no `played` event. No card hears either play today.

The top card goes through play, window, text, leave (#2596; Glossary › playing a card, steps 4–9,
p. 18). Its play pays its cost and puts it on top. Then the response window of that play opens: the
offers of its `played` event at the entry of its play (`playOffersOf`), prevents first, then the
mandatory ones, then the optional ones with Pass. For an event, that entry is its charged move. For
an interrupt, it is its `orderUsed`, `triggerUsed` or `attemptAbilityUsed` entry, which gives the `played` event. While the
window stands (`playWindowOpen`), the card's text waits: no stage, no Resolved, no Cancel once a
response was taken. A response interrupt played in the window goes on top and runs the same
sequence; the window beneath then carries on where it stopped. When no offer is left, the text
resolves, and an interrupt with no stage leaves (`withResolvingSettled`), in the action of its play
when nothing answers it. A stage of a trigger's interrupt that needs no input runs then, in an entry
of its own. A prevent used on the play (`withPlayPrevented`) ends it: its text never resolves, its
cost stays paid, and it goes to its owner's discard pile.

A play of a card that enters play (a personnel, a ship, an equipment, an event that plays in the
core or on a card) waits for the prevents of its play (#2057; Glossary › playing a card, steps 3–9,
p. 18). Only while a row of the `aboutToPlay` event (step `play.prevent`) answers it: the play is
then pending (`TableState.heldPlay`). Its `move` entry, with `held`, records the play and spends its
charge (step 4), and gives `aboutToPlay` in place of `played`; the card stays in the hand, and the
offers strip names it ("Playing …"). Skip or Pass that leaves no offer lands it (step 7) in an entry
of its own, with each play `paid`, so the charge counts once; the `played` event and any "when you
play" effect start at that entry (steps 8–9). A prevent used on it (`withHeldPlayPrevented`) sends
the card to its owner's discard pile, its cost paid. While an offer stands, the turn waits and a
second play does nothing; any other action lands the play first. A drop of more than one card is
held whole, and a prevent takes out only its card. With no such row, every play lands at once.

Each card of the zone keeps its own effect in progress (#2675). When a response's interrupt goes on
top, the order or trigger in progress that drives the card beneath moves onto that card's record
(`held`, `withEffectHeld`), and comes back when that card is the top again (`withEffectRestored`). So
a trigger's interrupt answered by another trigger's interrupt keeps its own trigger in progress, and
the two resolve from the top down. Over an interrupt that a trigger drives, a row with stages that
plays no interrupt on top is still not offered: `EffectInProgress` holds one trigger.

An attempt ability's interrupt from the hand has a state in progress (#2675). Its use pays the cost,
puts it on top, and logs the play alone (`attemptAbilityUsed` with `awaiting`). Its record's driver,
`attemptAbility`, holds the player's choices: the target, the gains, the requirement's skill, the
replacement, the kept roll, and the printed cost the cost discarded. When the window closes, the
change applies on the table as it is then (`withAttemptAbilityResolved`): the amounts, the personnel
it names and the faced dilemma are read there, and a target that has left the attempting group gets
no change. The change is an `attemptAbilityEffect` entry of its own, so undo takes back the change,
the step that closed the window and the play one at a time. A prevent drops the change, and the cost
stays paid. With no response, the play and the change are one action and one entry, as before. A
non-interrupt attempt ability does not pass through the zone.

The game menu's Settings hold settings of the device: the entries of the group `practice` of
`src/lib/settings.ts`, with their labels and defaults (the carousel is on by default, #2061). The
page `/settings` lists them too (#3188).
The counter of the turn's counters and the charge chip are no setting: they always show (#3095). While a resolving panel is open, the chip's content shows as a row inside the panel (`resolving-charge`) and the floating chip does not show, since it covered the panel's first line (#3106). The row stays while the panel is open; when the panel closes or collapses to its small card, the chip shows for its 5 seconds (#3110). The floating chip sits at the bottom right, above the dilemma pile and to the left of the column of the ability stack, which stays reserved while no ability shows (#3139, `useAnchorAbovePile.ts`). Closed, it is one line, the card and its cost, the warning of a broken play rule in amber, and a mark `⋯` when the charge offers a choice; a tap opens Free, minus, plus and the choices, which stay until a tap outside or Escape closes them. The page stamps "check uniqueness and limits" onto the action that needs it, so the reducer reads no
storage and a change of the setting leaves what was already done as it was. Card text always applies
to attributes: it is no setting (#3096).

Every view of a personnel or a ship in play shows the
calculated attributes over the printed boxes, with an arrow: the table card, the grid panel, the
carousel, the large preview and the played card of the resolving panel (#1676, #3097). A card that is
not in play keeps its printed values in every view, a copy in the deck that a download offers too:
`attributesOnTableOf` gives an entry only to the cards at a mission.

## The card-text models

A model is plain data, keyed by the card's whole title, and a new card is a `defineCard` block and a test
("Adding a card" below says how).
One reader counts the uses of an ability this turn from the effective log (`src/lib/useLimit.ts`),
so the next turn and an undo give a use back. The registries:

- Cost models (`src/lib/costModels/`): what a play costs, what grants counters, and the choices and
  uses a play offers. Each model is the cost ability of its card's definition (`costAction`, `costRule`
  in `src/lib/cards/costAbilities.ts`, #2001), built with the helpers of its family in
  `costModels/titles/`. The registry asks the models by their family (`COST_FAMILIES`), then by the
  `rank` of their ability, then in the order of the definitions (`inCostOrder` in `registry.ts`): the
  readers of the core costs, the uses and the limit show that order. Mission spends are in `missionSpends.ts`.
- Play models (`src/lib/playModels/`): the effect of "When you play this …" on a personnel or ship.
- Resolve models (`src/lib/resolveModels/`): the steps of an event that resolves when played.
- Effect steps (`src/lib/effectSteps.ts`): the steps that play, resolve, order and trigger models
  share. Steps that need no input of their own join the step before them in one stage: one panel,
  one action, one log entry.
- Order models (`src/lib/orderModels/`): the "Order - …" clauses, used in the orders segment. An interrupt's
  order is used by a drag of the interrupt onto the Play target, whatever the "Resolve events automatically" setting, and
  the interrupt has no Order badge (#2659); an interrupt of several orders asks for one in the panel first. A card in
  play keeps its Order badge. The use plays the interrupt to the discard pile, or
  out of the game with the row's `removeFromGame` (#2402): "You may execute only one order at a time. This includes
  playing interrupts" (2. Execute Orders, p. 10). A play requirement is the row's `condition`, shown and not enforced,
  and "only one copy of this interrupt each turn" a `UseLimit` of `allCopies`, counted by title.
- Trigger rows (`src/lib/triggers/`): abilities that answer a game event. The offers are derived
  from the log, never stored.
- Attempt abilities (`src/lib/attemptAbilities/`): "While this personnel is attempting a mission".
- State effects (`src/lib/stateEffects.ts`, #3099): a continuous "While <condition>, <steps>" whose steps move a
  card, Kes Curious Ocampa's place of herself in the discard pile. A row holds its `Condition` and steps that need no
  input. After each action that changes the table, the reducer runs the row of a card the player commands in play
  whose condition holds and either did not hold before the action or the card was not in play before it
  (`withStateEffects`, `game/stateEffects.ts`), in a log entry of its own with its own undo. Undo, redo, a restore
  and a deal never run it, so a card that undo put back stays until the condition stops holding and holds again.
- Modifiers (`src/lib/modifiers/`): changes to attributes, Range, span and skills, the play
  permissions that the rule check warns about, and the `stop` permission of a personnel that cannot
  be stopped while it faces a dilemma, which only the dilemma bot reads (#2167).
- Play places (`src/lib/playPlaces/`): where a personnel, ship or equipment may be played.
- The mission registry (`src/lib/missionModels/`) and the requirement rules
  (`src/lib/requirementRules.ts`): what a mission does, and how cards change requirements. The bot,
  the cost facts and the deck builder read the same requirement rules.

### The card definitions

`src/lib/cards/` describes a card once (#1997, the start of #1996): `defineCard(title, abilities)`,
the default export of the card's own file, `src/lib/cards/<set>/<slug>.ts` (#2265). The folder is the set of
the card's first row in `public/cards_with_processed_columns.txt`, in lower case (`60s/`, `cm/`, `titw/`), and
the slug is `cardSlugOf` (`slug.ts`) of the title: `I.K.S. Qel'Poh` → `i-k-s-qelpoh`. A helper of one card
stays in its file; one that several cards of a set share is in the folder's `shared.ts`. Each folder's
`index.ts` lists its cards, and `DEFINITIONS_BY_SET` lists the folders (a new set adds its folder there);
`index.ts` joins them into `CARD_DEFINITIONS`, which throws on two definitions of one
title. `cardDefinitionFiles.test.ts` guards the layout. `cardDefinitionOf(name)` finds one by whole title, in any case. Each ability has:

- `clause`: the sentence(s) of the game text it models, quoted.
- `is`: `'continuous'` or `'action'`. "Continuous effects are simply in effect and are not
  actions" (Glossary › attempting missions, step 3.i, p. 16). An action has requirements, costs
  and effects, and "The costs for an action are usually listed before the word 'to'" (Glossary ›
  actions, p. 15).
- `opens`: what opens it. "Each keyword is an ability. Other abilities may be denoted by the words
  'when' or 'Order'. They may also create a continuous effect with or without a condition"
  (Glossary › abilities, p. 15). `when` names a `TimingEvent`, a step of a timing sequence; `while`
  a condition, with a `Span` in `during`, and `'played'` for the card's own play; then `order`,
  `turn`, `play` and `always`. "'When' means that the card can only be played in response to the
  indicated trigger. 'While' means that the card can only be played as long as the trigger is
  true" (Play and Draw Cards › Paying Costs, p. 8). "While" is a condition, not a kind: Resistance Rifle has a
  continuous "While in combat, …" and an action "While your Bajoran Resistance personnel present
  is facing a dilemma, you may …" (Types of Cards › Equipment, p. 4).
- `response` (`costModifier`, `prevent` or `other`) and `mandatory`, for a `when` only: "There are
  two special types of response actions, cost modifiers and 'prevent' response actions"
  (Glossary › actions › Response actions, p. 15). And `limit`, a `UseLimit`.
- `model`: the row a registry reads today, tagged by its concern (`ConcernRow`). `defineCard`
  stamps the title on it, and an order or attempt ability its `index` among the card's abilities
  of that concern. An order the table does not model has no `model` (`unmodelledOrder`): it keeps
  its place, so the `index` of each order after it still matches the text (Optimism).

Each registry appends `indexOf(concern)` to its hand-written rows. The index lists them in
definition order (set, then card in the set's index, then ability), and a comment beside each spread
says whether its reader depends on that order. The core costs and the trigger offers do, and the order
of `DEFINITIONS_BY_SET` and of each set's index decides only their ties, so neither registry keeps it, and neither holds a card title (#2097). `TRIGGER_ROWS`
sorts the rows by the step of their event's kind in `TIMING_EVENTS`, then by the stage of the response
window (cost modifier, prevent, mandatory, optional: `RESPONSE_STAGES`), then by the ability's `rank`,
then in definition order (`inChipOrder` in `src/lib/triggers/index.ts`); `triggerRowsOf` keeps a card's
rows in definition order, since a log entry saves a row by its index there. The cost registry sorts its
models the same way, by family and `rank`. A card sets `rank` in its own definition, only where a shown
order needs it: a new card needs one only to go ahead of a card that has one. `abilitiesOpenedBy` lists
the abilities of an opener. The model backlog reads `is`, `opens` and `response` to file a clause
(#2003), and the response window reads `response` and `mandatory` (`responseOfRow`). `cardDefinitions.test.ts` checks them against the clause and the row, and checks with
`expectSameRegistry` (`src/tests/fixtures/registryEquality.ts`) that a moved card's registries hold
the rows they held before.

No module outside the definitions names a card (#2105). `src/tests/noCardLogicOutsideDefinitions.test.ts`
fails on a string literal, outside comments, that equals a card's title or its full name, or on a
`.startsWith(…)` prefix of a title. It skips `src/lib/cards/`, the pile models
(`src/lib/dilemmaBot/pile/titles/`), the tests and the deck data of the fixtures. An interpreter finds a card
by what its row does (Let's Try That Again by its `selectAgain` step), and a list of cards, such as the Chula
pile, lives beside the cards' models. A literal that only happens to equal a title, such as the key name
`'Escape'`, goes on the test's `WORDS`, with its reason; a set, a ship class or a species of
`missionRequirements.ts` passes as it is.

#### The instruction modules

Every kind of instruction (#3167, #3246) has two files: its data half in `src/lib/instructions/` (the types, the
builders, `follows`) and its game half in `src/app/decks/practice/game/instructions/` (the run, the prompt,
`leadsWithoutInput`, its records with their check and their log text, and its random roll), each with an entry in its
folder's registry, `index.ts`. To add a kind, write the two halves, add the instruction's type to `Instruction` in
`src/lib/effectSteps.ts`, and add one entry to each registry: `INSTRUCTION_SPECS`, and `InstructionRecordOf`, `runners`
and `recordSpecs`. A member of `Instruction` with no entry is a type error in either registry. No site switches over
the kinds: `isAutomaticInstruction`, `runStage`, `stageNeedsNoInput`, `stageView`, `recordStepName`,
`effectStageClauses`, `isEffectStepRecord` and `withShuffleOrders` ask the registries. A kind or a record name of a saved
game that the code no longer knows, or a name such as `toString`, fails the own-key guards `isKnownInstruction` and
`isKnownRecordName`, and each site gives it a fixed result: not automatic, waits for input, no prompt, its own name as
the record's, skipped when it leads the stage and refusing the stage after the lead, no clause, the record refused.
`take`'s half owns the record `fromDiscard` whole, its check and every clause, though `place` and `exchange` write it
too. A half names a record that another kind owns through the second type parameter of `InstructionRunner`
(`never` by default), which the registry checks against the record names (`WritesOf`): `exchange` and `place`
name `fromDiscard` there and list it in no `records`. The game half of `exchange` is a folder,
`game/instructions/exchange/`, with its run and its prompt in files of their own; its roll gives Yelgrun Blunt
Negotiator's order of the hand, which ends the stage's rolls. The game half of `place` is a folder too, `game/instructions/place/`: `run.ts` holds
the stage's run and the record's name, and one module for each family of selectors holds its places, its prompts and
its records. The destinations that other modules share, such as a download's and `headquartersDestinationsOf`, are in
`game/placeTo.ts`, which is no kind's half. `recordsSoFar`, the effect's records before the stage,
which `chooseValue` and `searchDilemmaPile` read, is in `game/pending.ts`. The prompt of `takeNamedDilemmas` reads
the titles it offers from `nameableDilemmaTitles` of `PromptContext`, since they come from the page's card data.
What crosses kinds is in the contracts of `game/instructions/stage.ts`:
`StageRun` for `runStage`'s loop, with the game and the subject as the stage started, and `PromptContext` for
`stageView`. The verbs discard, kill and destroy share the move primitive of `game/toDiscardPile.ts`; the move
primitive of remove from the game, `game/removeFromGame.ts`, serves other modules too; stop, unstop, lose and forbid
share the set primitive of `game/stop.ts`; the show helpers that examine, reveal, shuffle and other modules share, such as
`revealedThisWayOf`, stay in `game/examine.ts`. A roll (`withShuffleOrders`, `stageRolls`) reads the stage's instructions
and its subject (`RollStage`), and a roll whose runner says `rollEnds`, a draw of dilemmas', a shuffle of the dilemma
pile's, a search of the dilemma pile's or a take of a named dilemma's, is the stage's order and ends the rolls; a shuffle of the draw deck's goes on. Combat, join and preventEngagement share the
queries of `game/combat.ts`, which the readers outside a stage use too. `changeDraw` and `changeSpend` share the record
`attemptChange` through `game/instructions/attemptChange.ts`, a module of the folder that is not a kind, so the registry
takes its spec once and neither half imports the other. `src/tests/instructionBoundary.test.ts`
keeps each half to its imports.

#### The event modules

An event kind of the trigger rows (`GameEvent`) moves into two files (#3184, #3257), as the instruction kinds did. Its
data half, in `src/lib/triggers/events/`, holds the event's shape, its spec (the step, the subjects, the mission) and
the filters the card definitions pass as `where`. Its game half, in `src/app/decks/practice/game/events/`, holds the
reader that finds the events in one entry of the log (`fromEntry`, and `fromRecord` for an effect record) and, where the
kind has one, the group a trigger's cost reads as present (`costGroup`). `shipMoved` is the first kind moved:
`events/shipMoved.ts` in each folder. The combat family (#3295), the seven kinds of a combat or an engagement, is the
second: `events/combat.ts` in each folder, whose game half holds the window `inCombatEventOf` too. The turn family
(#3303), `turnStarted`, `segmentStarted`, `segmentEnded` and `turnEnding`, is the third: `events/turn.ts` in each
folder, with the filters of the "At the start of …" and "At the end of your turn" rows. The play family (`played`,
`aboutToPlay`) and the draw family (`drew`, `aboutToDrawCard`) (#3296) are the fourth and fifth: `events/play.ts` and
`events/draw.ts` in each folder. One filter of the play half (`playedPersonnel`) reads both play kinds, and the
`played` spec's `perSubject` gives the played card to a row that names its use's subject (`preventableSubjectsOf`).
`withAttemptInProgress`, which stamps the attempt on a `played`, a `stopped` and a `killed`, is in the contract
(`game/events/shared.ts`). The card verbs (#3302), the
fourteen kinds of a verb that moves, shows or changes cards (`exchanged`, `placed`, `discarded`, `downloaded`, …), are
the sixth: `events/cardVerbs.ts` in each folder. A family which gives another family's event, as combat's end gives a
`stopped`, builds it with a builder from the contract (`stoppedByPlayer` in `game/events/shared.ts`) or of that
family's game half (`insteadRemoved`, `dilemmaRemoved` of the card verbs). The readers of `cardVerbs` give the verb
kill's `killed` too, from the records of an effect, since `discardPileEventsOf` gives several kinds and stays whole.
The start of an attempt (`attemptStarted`, `aboutToDrawDilemmas`, `dilemmasDrawn`, `dilemmasChosen`), the completion
of a mission (`missionCompleted`) and the end of an attempt (`checkingRequirements`, `aboutToFail`, `attemptFailed`)
(#3298) are the seventh to the ninth: `events/attemptStart.ts`, `events/missionCompleted.ts` and `events/attemptEnd.ts`
in each folder. Their game halves hold the windows no entry gives (`aboutToDrawEventOf`, `drawnDilemmasEventOf`,
`checkingRequirementsEventOf`, `aboutToFailEventOf`), and the fail's reader gives its `stopped`. The completion's data
half holds its filters and its row builders (`scoreOnCompletion`, `onThisCompleted`), which build with `triggerRow` of
`src/lib/triggers/rows.ts`, a file of types alone that `model.ts` re-exports, since a data half imports no value of
`model.ts`. The completion's module is first in the game registry, because the timing reads the step of an entry's last
event and Ba'ku Planet's kill follows its completion.
The family `personnelRemoved` (#3297), `stopped`, `killed`, `brigged`, `commandLost` and `unstopped`, is the tenth:
`events/personnelRemoved.ts` in each folder, with the filters of the "When your <personnel> is killed" rows. Its game
half holds `stoppedEventsOf`, whole, and the builders of a cost's kill and of a prevent's stop or kill instead.
`partEvents` of the facing of a dilemma calls them, and so do the `orderUsed` and `triggerUsed` of
`unmoved`, before the effect's records, until batch 10 (#3304) deletes `unmoved`.
The overcome of a dilemma (#3301), `dilemmaOvercome`, `aboutToOvercome` and `aboutToReturn`, is the eleventh:
`events/dilemmaOvercome.ts` in each folder. Its game half holds the windows `aboutToOvercomeEventOf` and
`aboutToReturnEventOf`, the cost group of a return, and `underUnfacedOf`, which the facing's game half imports. It
stands after the facing's module in the game registry, so the overcomes of a Resolve follow it and its parts, and the
overcomes of Attempt done come before the fail.
The reveal of a dilemma (`dilemmaRevealed`, `aboutToRevealDilemma`) and the facing of a dilemma (`aboutToFaceDilemma`,
`facingDilemma`, `dilemmaResolved`, and `aboutTo` since #3300) (#3299) are the twelfth and thirteenth: `events/dilemmaRevealed.ts` and
`events/dilemmaFacing.ts` in each folder. The reveal's data half holds the filters of the reveal rows (`namedHere`,
`replacePickRow`, …) and `presentWithSource`, which `titles/aboutTo.ts` re-exports; its game half holds the window
`aboutToRevealEventOf`. The facing's game half holds the windows `facingDilemmaEventOf` and `aboutToFaceEventOf`, and
`resolvedEvents`, `continuedEventsOf` and `partEvents` whole, so a Resolve's parts follow the Resolve. It holds the
window of a dilemma's pending action, `aboutToEventOf`, too, and the cost group of an `aboutTo`; no entry gives one. The
facing's data half holds the `aboutTo` filter `takesAllFacing`. The builder of its prevents, `preventAboutTo`, stays in
`titles/aboutTo.ts` with the "present" helpers: it imports the value `triggerRow` of `model.ts`, which a data half may
not. Both stand right after `unmoved` in the game registry.

There are two registries. The data registry, `src/lib/triggers/events/index.ts`, holds `EVENT_SPECS`, one spec for
every kind, and the type map `EventBodyOf`, a kind → shape map whose union is `GameEventBody` of `model.ts`.
The game registry, `game/events/index.ts`, holds one entry per kind and the
temporary entry `unmoved`; its list of modules holds each module once, apart from the lookup by kind, so a module of
several kinds gives its events once. Every kind has moved (#3300): `unmoved` holds no kind, only the `switch` over the
entries no module owns, which reads their effect records through `recordEvents`, and the two exceptions that batch 10
(#3304) moves before it deletes `unmoved`.

`gameEventsOf` calls `entryEvents`, which loops over the game registry: it calls each entry's `fromEntry` with the
entry, the table and a context, joins the results in the registry's order, then wraps them with
`withAttemptInProgress` and stamps each event's step. The context holds `previous`, the entry before, and
`recordEvents`, every entry's `fromRecord` joined. A module reads the effect records an entry holds through
`recordEvents`, because a game half may not import the registry. `entryEvents` names no kind and no reader.
`triggerCostGroupOf` asks the registry entry of the event's kind for its `costGroup` first.

The registry is built inside a function, never at a module's top level. A game half imports the game (`attempt.ts`
imports `triggers.ts`), which loads `gameEvents.ts` and the registry, so the modules load in a cycle. `unmoved` comes before
every module but the completion's, so every kind not moved yet keeps its place among the others, and a moved kind's
events come after them (the play and the draw before the turn's, as before their move). `personnelRemoved` stands after
`unmoved` and the attempt's start and end: a completion's kills then follow the completion and a reveal's stops the reveal, so the entry's step stays `killed` or `stopped`, and an
effect's stops come before combat's `stopped` in the same effect, as before the move. The order across
kinds does not matter to a save: an offer's address is `{ kind, n }`, the n-th event of its kind among the entry's
events (#3260). A move of a kind to its module keeps the order within that kind, so no address changes. The frozen
`legacyGameEventsOf` of `savedTargetMigration.ts` converts the saves from before #3260, and it never changes. The
timing step of an entry (`stepOfEvents` in `timing.ts`) does not read the place of the turn events either: it is
`turn.end` when the entry gives `turnEnding`, else the step of its last event that is no change of segment and no
`turn.start`, and `turn.start` only when the entry gives nothing else. So the opening hand, whose draw now comes before
its turn events, is still at `cards.drawn`.

To move a kind (or to add one), write its data half and add its shape to `EventBodyOf` and its spec to `EVENT_SPECS`.
Then write its game half and add it to the game registry. A new filter changes the data half and the card definition that uses it. A new fact on the event changes its
shape in the data half and its reader in the game half. `src/tests/eventBoundary.test.ts` keeps each half to its
imports. A data half imports nothing from `src/app` and no value from `model.ts` or `index.ts`. A game half imports
none of `gameEvents.ts`, `triggers.ts`, `timing.ts` and `game/events/index.ts`, not even a type. It imports no game
half of an instruction as a value. What crosses kinds is in the contract, `game/events/shared.ts`: `GameEventModule`,
`EntryEventsContext`, and the helpers that find a card the log names (`locatedCards`, `namedCards`, `onTable`, …).
The same test checks that `gameEvents.ts` holds no `switch` over `entry.kind`.

#### Verbs, not one card's wording

A kind of the shared interpreter is a general game action, not the wording of one card (#2266). The
interpreter has two layers:

- **Primitives**, internal to the interpreter: **move** (which cards, from where, to where, face up or
  down), **set** (a status or a characteristic, for a duration), **show** (examine or reveal, to whom,
  and where the card goes afterwards) and **counter** (points, the draw, the spend). No row names one.
- **Verbs**, the step kinds a row names. Each is a rulebook term (draw, play, download, place, discard,
  kill, stop, exchange, examine, reveal, remove from the game, return), built from primitives, and each
  emits its own game event, so a trigger, a prevent or a ban sees the verb and not the bare move. A kill
  and a discard both end in the discard pile, but "about to be killed" hangs on the verb.

The Glossary draws these lines. Glossary › play and place (p. 18): "When you "place" a card somewhere in
play (or "exchange" or "replace" a card in play with another card), you have not "played" that card."
Glossary › exchange (p. 17): "any effects that were about to happen to the original card are transferred
to the replacement." Glossary › examine (p. 17): "If you are not told where to place the card afterward,
return it to where it came from." Glossary › remove from the game (p. 19): "do not place it in any
discard pile." Glossary › discarding (p. 17): "cards are discarded one at a time so all players can see
what is being discarded."

A card's own wording lives in **selectors** (who chooses, at random or not, the filter, the source, such
as the bot's brig) and in **control flow** (may, "if you do", "if you cannot", choose one, per-X counts),
shared building blocks, not new verbs.

**Costs are steps** (#2296, #2341, `src/lib/costSteps.ts`). An order's, an attempt ability's and a trigger's cost
is a list of cost steps, paid in order before the effect, all or nothing, each on the table the step before it
left. A step is a verb of the same closed list (discard, destroy, stop, kill, remove from the game, reveal,
place, return, and lose points as a `score` below 0) with a selector: the card itself, N cards of the hand that
pass a test, a choice among such options, the top of the draw deck, one of your personnel, a card present, a
card of the discard pile, or a card at random, which the page rolls before the dispatch (`withShuffleOrders`)
and the action carries. The payable check runs on the steps (`costPayable` in `orders.ts`): an ability is
offered only while each step can be paid in full; a trigger's offer checks the counts alone, so its lost points
are paid at a score of 0 as before. The payment (`costStepsPaid`, `game/costs.ts`) is one for all three. The
records keep the shapes they had before the steps, so a save replays the same: an order's `OrderCostRecord`
(one step flat, a list under `parts`) and a trigger's flat `TriggerCostRecord` (`triggerCostRecordOf`, whose
discard of the card itself reads `discarded` or `destroyed` by where it was and its type, #2148, #2195).

`exchange` is the first verb on the move primitive (#2302, `moveCards` of `game/move.ts`): a row names two
places and a filter, and the verb (`game/instructions/exchange/run.ts`) moves both cards and applies the transfer by the
original's place.

`stop` is the first verb on the set primitive (#2315, `setStatus` of `game/stop.ts`), which sets a status
on cards by id through the table's `setStopped`. Glossary › stopped (p. 19). A stop row names a selector
(`CardSelector`), and the verb stops those of its cards still on the table and unstopped. Its event is
one `stopped`, `byDilemma: false`, as a player's stop gives it, and none when it stopped no one. The
selector `coverUsers` (`game/select.ts`) gives the users of a completion's cover as the use recorded them
(`eventUsers`): Hostile Takeover stops them, Risa Shore Leave's score counts their species, and Building
a Bridge's `perUser` draw counts those that pass a test, each a reader of the one selector. The record
keeps the name of the kind it replaced, `stopUsers`, so a saved game reads as before.

`lose` (#2483, `runLose` of `game/instructions/lose.ts`) is the verb lose for a time on a selector, the shape of the
attempt abilities' `lose`: each personnel of its `target` gets a `TimedChange` until its `until`, on the
characteristic `setUntil` primitive. Deal With the Count Man's `useOfAbilitiesAttributesSkills` until the
turn's end, with the selector `namedPersonnel` (the personnel of the title its source named, stopped too),
sets `cannotUse`: `canUseAbilities` drops the card's modifier rows, `attributeOf` reads 0, `timedSkillLossOf`
holds, and `cannotUseOnTable` (`game/select.ts`) takes it out of the orders, the attempt abilities and the
trigger sources. Only the mark: a stopped card's orders and triggers are still offered.

`forbid` (#2685, `runForbid` of `game/instructions/forbid.ts`) is a verb forbidden for a time on a selector: each personnel of
`of` gets a `TimedChange` with `cannotBeStoppedByDilemmas` on `turnTimed`, so the next turn clears it. Leap of
Faith's "he or she cannot be stopped by dilemmas until the end of this turn", with the selector `eventSubject`: the
personnel of the dilemma's random selections (`picks`) its use named (`preventableSubjectsOf`). The dilemma bot reads
it into `PilePersonnel.cannotBeStopped` (`pileTableInputOf`), as it reads Lore The One's own permission, so the
Resolve of the dilemma already revealed and every later dilemma of the turn ignore a stop of him and do not choose
him to be stopped (7. Execute Orders, p. 11); `stoppableFacingDilemma` reads it too. A stop by the failed attempt is
not by a dilemma.

Its requirement form (#2672, `runSubtractRequirement` of `game/instructions/lose.ts`) loses one level of a skill from the attempted mission's
requirements, Outlining the Stakes's "subtract a skill from those requirements": the player picks a skill those
requirements name (`requirementSubtractOptionsOf`), and a `TimedChange` keyed to the mission card, with a `subtract`
`requirement`, lasts to the end of the attempt. `coverChoiceOf` takes one level of it from every branch that names
it, so the cover step and the default cover read what is left. Its offer stands at step 5.b,
`checkingRequirementsEventOf`, while the stack of an attempt in `'face'` is empty.

`place` is the second verb on the move primitive (#2316, `game/instructions/place/`). Glossary › play and place
(p. 18): "When you "place" a card somewhere in play … you have not "played" that card." A place row names
its cards (`PlaceOf`) and a destination (`PlaceTo`): Oo-mox places `thisCard`, the trigger's own card while
it is in the core, `beneathMission` of a card title, the row's; Shran In Archer's Debt places the
`overcomeDilemma`, the dilemma the trigger's event names while it is beneath a mission, on the
`dilemmaPileBottom`, face up. Playing by the Rules (#2491) places the `overcomeDilemma` of its `aboutToReturn`
event, the face-up top card of the stack, `beneathMission` with no title: the player picks a non-headquarters
mission. The destination `onThis` is the trigger's own card in the core (#2317): Rule
of Acquisition #102 and Learning Curve place the `drawDeckTop`, Storage Compartment and Heightened
Perception the `unchosenDilemmas` the player picks. Whether a place needs a pick follows from its selector
(`placeNeedsNoPick`): only the unchosen dilemmas do, and the panel's words come from that selector. With no
card or no destination it has no effect. Its event is `placed`, the cards and their destination, never
`played`. The records keep the names of the kinds they replaced, `beneath`, `overcomeToPile`, `topOnThis`
and `unchosenOnThis`, so a saved game reads as before.

Akritirian Detention Facility's place (#2318) takes `fromSource`, the first cards of a source (`CardSource`),
one for each card of a selector, the users of the cover, and puts them `aboardShipHere`, aboard the ship at
the trigger's mission that a user is aboard, else the first ship there. Its source is `botBrig`, the
player's cards in the bot's brig, longest held first; a game by hand has none. Kira Nerys Impassioned
Major's take into hand reads the same source (`orFrom`), and the panel's "or the opponent's brig" is the
source's words (`cardSourceText`). Its record keeps the name `fromBotBrig`.

A download puts its card at a destination of `PlaceTo` too (#2320, `placeDownloaded`): `drawDeckTop`,
`onThis` (for a download, the trigger's own card wherever it is), `core`, `discardPile`, `presentWithThis`,
`aboardShip` and `aboardThis`. It keeps only the hand and a mission's away team (`thisAwayTeam`) of its own.
`each` sends each picked card to the first route whose card test it passes, so Kreetassa ("Place one in your
core and discard the other") and Arctus Baran Treasure Seeker ("in your core (if it is an event) or present
with this personnel") need no destination of their own. U.S.S. Enterprise Where She Belongs plays its card
`aboardThis` with `play: { discount }`. The `download` records do not change.

`destroy`, `discard` and `kill` are verbs on the move primitive to the discard pile (#2329,
`game/toDiscardPile.ts`). Play and Draw Cards › Important Game Terms (p. 9): "Discard means that the card
comes from a player's hand or deck. Destroy and Kill mean that the card comes from in play." Each names a
selector: Sickbay destroys `thisCard` (`DestroyOf`), Quintessence discards the `drawDeckTop`, as many as
the cost of its download (`DiscardOf`), Ba'ku Planet kills the personnel the player `picked` and Empok
Nor Deadly Salvage one `randomAboutToFace` (`KillOf`): a random pick is a selector, not a step. Their
events are `destroyed`, `discarded` (by count, with its cards for the top of the draw deck, #2958) and `killed`, `byDilemma: false`. The records keep the
shapes of the kinds they replaced, `destroy`, the count `discardedTop` and `killRandom`.

The kills and the status in play (#2347) left their one-card kinds. "Destroy an event." and Azetbur
Visionary Chancellor's three events are `destroy` with the selector `eventsInPlay`, the player's pick
(`destroyNeedsNoPick` is false for it). Ba'ku Planet's picked kill stays in the completion's batch, one
entry with the completion, but its moves are the kill verb's (`killMoves`). `unstop` runs on the set
primitive with `stopped: false` (`runUnstop`) and emits `unstopped`. Geordi La Forge Battleship
Engineer's "place that ship at your mission" is `place` of the cost's ship (`costShip`) to a mission's
`shipRow`, which keeps the ship's used Range, and emits `placed`. The records stay `destroy`, the
completion's `effect.killed`, `unstop` and `place`.

`return` is an effect verb too (#2553, `game/returnToHand.ts`), beside the cost step of the same name. Rule
of Acquisition #76's "Return a Rule to its owner's hand." returns the events in play of the destroy's
selector, `eventsInPlay` with `exactly` one of a test, to the hand, the order's own card among the
candidates; with fewer candidates than the count it takes every one. Its record is `return` and its event
`returned`. Optimism's "Shuffle your dilemma pile." carries the enforced `needsOwnDilemmaPile`, the
counterpart of `needsOpponentDilemmaPile`: it is never offered in a bot game, where the table's pile is the
bot's. Its "Discard a card from hand that has the same title as a unique card you command" is a cost's
`fromHand` with `sameTitleAsCommandedUnique`, which `handPicks` (`orders.ts`) reads for the offer and the
payment alike.

The cards into and out of the hand are verbs too (#2297). A discard of cards of the hand the player picks
is the verb `discard` with the selector `fromHand` (#2353), the same selector a cost's discard reads
(`HandPick` in `costSteps.ts` adds only its panel words). The builder `discardFromHand(…)` builds it, so no
card definition changed. With `test` it takes only the cards that pass it (Six of Ten), and with `may` it
is a stage the player may skip. A discard of no card, where it is the cost of the steps after it, is
refused. The record keeps the shape of the kind it replaced, `discard` with the cards by name, and its
event is `discarded` from the `hand`, naming the cards: Glossary › discarding (p. 17), "cards are discarded
one at a time so all players can see what is being discarded".

`draw` is a verb on the move primitive from the draw deck into the hand (#2355, `game/draw.ts`). Play and
Draw Cards › Drawing Cards (p. 8): "You may pay one counter to draw a card." A card's draw pays none. A draw
row names its count (`DrawCount`): fixed, up to a number the player picks, a personnel's printed cost, after a
pick that passes a test, per mission, or per card of a selector. It draws as many as the deck holds, the top
first. Its event is `drew`, as the manual Draw gives it; no row listens yet. The records keep their shapes,
`draw` with its count and the `drew` of a stage whose draw came after its first step.

The cards into and out of the hand (#2345) left their one-card kinds. "Place three cards from hand on
the bottom of your deck" (Miracle Working, These Are The Voyages, Optimism) is `place` of the cards of
the hand the player picks (`fromHand`, the selector the cost steps' place shares) to the
`drawDeckBottom`, one after another, so the last picked is at the very bottom (#2354). Its panel is the
`bottom` panel of the kind it replaced, its record stays `bottom` with the count alone, and its `placed`
event reads the cards back as the bottom cards of the draw deck. A resolve's later stage, an
`effectStep` entry, gives the events of its record as the other effects do.

The discard pile's cards into the draw deck are `place` too (#2359). Glossary › play and place (p. 18):
"When you "place" a card somewhere in play … you have not "played" that card." Three of Nine Tactician
Drone's "take up to four cards from your discard pile and shuffle them into your deck" places
`pickedFromSource`, 0 to `upTo` cards the player picks of the source `discardPile` (`CardSource`, beside
`botBrig`, never a card removed from the game), into the `drawDeck`, which the row's `shuffle` shuffles;
Duranja's "place it on top of your deck" puts its pick on the `drawDeckTop`, with no shuffle. Both emit
`placed`, with the cards found in the draw deck. The record stays `fromDiscard`, with `to: 'deckTop'` for
the top, so a saved game replays and reads as before.

A take into the hand is its own verb, `take` (#2360, `game/instructions/take.ts`), since the hand is not in play and
a take there is no place. Glossary › discarding (p. 17): "Whenever you take a card from your discard
pile, you must reveal that card to all players", so the cards go to the hand through the show primitive,
shown to all players. Its selector is `TakeOf`: `pickedFromSource`, the cards of a source that pass a
test, 0 to `upTo` and one while one is there (U.S.S. Phoenix's [TNG] card, T'Pol Non-believer's Artifact
or event, Kira Nerys's personnel with the bot's brig as `orFrom`); and `eachFromSource`, every card of
the source that passes it, with no pick (Elder T'Pol's non-Human [SF] personnel of the source
`removedFromGame`). Its destination is `TakeTo`, the `hand`, the `drawDeck`, or the `discardPile` (#2879, Benjamin
Sisko Man of Two Worlds' personnel removed from the game, whose flag the take clears where they lie). A take into the hand emits
`taken`, with the cards found in the hand. The record stays `fromDiscard`, with `to: 'hand'` and the
brig's cards in `fromBotBrig`; Elder T'Pol's record has the shape of Three of Nine's, so it gives `placed`.

A download is the verb `download` (#2357, #2358, `game/download.ts`): the picked cards move from the draw
deck through the move primitive, in pick order, into the hand (the copy of a commanded personnel too), into
the away team of a mission's spend, aboard a ship, or to a place destination (`placeDownloaded`); one onto
the top of the draw deck (`drawDeckTop`) waits in the hand while its stage shuffles, then goes on top. A
download with `play` dispatches the charged move of its play instead, because it is a play (Glossary › play
and place, p. 18), so its entry gives `played` too. The kind and its record keep their shape (`placed`,
`copyOf`, `discarded`), and its event is `downloaded`, with the cards and where they went, read from the
record: Play and Draw Cards › Important Game Terms (p. 9), "you may search your deck for that card and put
that card into play (or, if stated, into your hand). Then shuffle your deck." No row listens yet.

A shuffle is the verb `shuffle` (#2356, `game/instructions/shuffle.ts`): the draw deck, or the dilemma pile with
`pile`, in the order `withShuffleOrders` rolls and the action carries. With `withHand` the hand joins the
draw deck first through the move primitive, and with `may` and `unlessHandHolds` it is a stage the player
may skip, refused while the hand holds a card of that type (Briori Sector). The kind and its records keep
their shape, and its event is `shuffled`, with the pile and whether the hand joined, read from the record:
Setting Up the Game (p. 6), "Shuffle your dilemma pile … Shuffle your deck". No row listens yet.

The dilemma pile's verbs are `removeFromGame` and `removeDamage`, both on the move primitive (#2297,
`game/removeFromGame.ts` and `game/instructions/removeDamage.ts`). Glossary › remove from the game (p. 19): "do not
place it in any discard pile. Instead, separate it from all other cards in the game." The table keeps
such a card in the discard pile, flagged, and the same helper removes a bot dilemma placed on the table.
Its selector is `RemoveOf`: Borg Nanoprobes' `pickedDilemma`, Rayva Bureaucratic Ally's `dilemmaPileTop`,
Joachim Sensible Challenger's `revealedThisWay` and Bajoran Gratitude Festival's `pickedFromSource`. Its event is `removedFromGame`, never `discarded`.
Remove damage is its own verb, not a discard plus a place. Other Important Rules › Damage (p. 14): "When
you remove a damage card, place it in its owner's discard pile. Exception: Any dilemma is returned face
up to the bottom of its owner's dilemma pile." Its event is `damageRemoved`. The records keep their
shapes, `remove`, the `removed` of `revealDilemmas`, and `removeDamage`.

A card whose text needs something no verb does composes it from verbs, a selector and control flow in
its definition, or adds a verb that is a rulebook term other cards' texts also use.

`src/tests/oneCardKinds.test.ts` holds the rule (#2291). It walks the built rows of `CARD_DEFINITIONS`
and of the rules of the table (`RULE_TRIGGER_ROWS`, one user per rule row), not the source text, and
counts the users of each kind, one per card title, in one vocabulary per union: the effect and trigger
steps with the cost steps, the attempt ability steps, the optional fields of `AttemptAbility` and
`TriggerRow`, the trigger event filter fields, and the selectors, sources and destinations of the verbs
(`draw.count`, `download.of`, `download.upTo`, `download.to`, `nameCard.of`, `examine.of`, `examine.take`,
`exchange.place`, `exchange.filter`, `card.selector`, `card.source`, `place.of`, `place.to`, `return.of`,
`take.of`, `take.to`, `destroy.of`, `discard.of`, `kill.of`, `remove.of` and `chooseValue.of`). It reads the
kinds from the types with the TypeScript compiler, so a new member is seen with no edit of the test. A kind
with fewer than two users fails unless its `ALLOWED` entry gives the reason, and an entry whose kind is gone
or now has two users fails too, so the list only shrinks. It does not cover the `Condition`s of
`tableView.ts` (no kind tag), the body of a `where`, or the pile models, whose behaviour is code in `play`.

**The audit of the allow list.** The final audit of #2266 (#2335). The sub-issues #2292 to #2297 decided
every entry of `ALLOWED`, and no entry waits for a later issue. An entry is kept only for a rulebook term
that a second card of the data needs too, so the kind is not one card's wording; it leaves the list when
that card gets a definition. Ten have no second card yet: the dual and the "not faced this turn" filters
of an exchange of dilemmas, the card itself revealed from the hand as a cost, Exceed Engine Output's
pick of "your ship with your Engineer aboard", which the owner chose to model with its entry (#2473),
Rule of Acquisition #141's exchange of itself beneath a mission with a Rule of the core (#2568),
Borum Selfless Hero's exchange of itself in play (#3043), Yelgrun Blunt Negotiator's exchange of the hand with the bottom of
the draw deck (#3055), and
Quantum Incursions' draw of as many cards as the hand set aside (#2569).

`attemptAbilityStep replace` stays its own kind (#2335). Glossary › replace (p. 19): "When one card
replaces another, any effects that were about to happen to the original card are transferred to the
replacement." Replace is a verb of the Glossary beside exchange, and Steeled By Loss replaces a personnel in
play while it faces a dilemma as Borg Queen Guardian of the Hive does. Alternate Identity's order (#2402) replaces
one outside an attempt and places the replaced one in the discard pile, as The Crossing does: the verb exchange with
`originalTo: 'discard'`, which an order's steps can name and an attempt ability's cannot. Since #2400 Ascertain and
Rule of Acquisition #33 use the same verb on the faced dilemma's requirements (`replace.of dilemmaRequirementSkill`), so
the kind has three users and left the list. Since #2665 Discreet Inquiry's "Place the revealed personnel on top of
your deck" is an attempt ability's place of `revealedThisWay`, the cards its cost's reveal picked from the hand, so
that selector has two users and left the list too; an attempt ability's place counts with the effect steps' place.
Since #2671 Indomitable's "You cannot attempt that same mission again this turn" is the verb `forbid` of attempt, on the
event's mission until the end of the turn, so `effectStep forbid` has two users and left the list. Since #2737 The Killers Are
Here's kill of "your [TOS] Assassin aboard your [TOS] ship" is the selector `yourPersonnelAboard`, its ship named by a test,
so that selector has two users and left the list. Since #3042 Ishka Moogie's "exchange it with a card beneath your
{Ferenginar}" exchanges the top of the deck as Seven of Nine Efficient Analyst does, so `exchange.place drawDeckTop` has two
users and left the list. Nog Drill Instructor's cost "Discard an equipment from beneath your {Ferenginar}" (#3042) is a
`discard.of beneathMission` as Opportunity Seized's, so that selector has two users and left the list too.

The kept entries, each with the card that uses it today and the cards of the data whose text needs it too.
A test of `oneCardKinds.test.ts` keeps these rows equal to `ALLOWED`: delete the row with the entry.

| Entry | Its user | A second card |
|---|---|---|
| `exchange.place dilemmaPileTop` | The Trial Never Ended | Antarian Sector Host Trans-stellar Rally |
| `exchange.place drawDeck` | Observation Drone | Quark Cordial Host |
| `exchange.filter sameHeadquarters` | Orb of Prophecy and Change | none in the data yet |
| `exchange.filter dual` | Telle Macet's Aide | none in the data yet |
| `exchange.filter notFacedThisTurn` | Telle Macet's Aide | none in the data yet |
| `exchange.place sourceCard` | Rule of Acquisition #141 | none in the data yet |
| `exchange.place core` | Rule of Acquisition #141 | none in the data yet |
| `exchange.filter keyword` | Rule of Acquisition #141 | none in the data yet |
| `exchange.place thisCard` | Borum Selfless Hero | none in the data yet |
| `exchange.place drawDeckBottom` | Yelgrun Blunt Negotiator | none in the data yet |
| `examine.take differentCoreKeyword` | Sobi Felicium Dealer | Historical Monitor, Tessa Omond Temporal Conspirator |
| `place.to aboardShipHere` | Akritirian Detention Facility | Lambda Oros Runabout Search |
| `draw.count selectedCost` | Shri-tal | Ru'afo Once Called Ro'tin |
| `card.source eventsInPlay` | Lustful Distraction | Firestorm |
| `take.to discardPile` | Benjamin Sisko Man of Two Worlds (#2879) | none in the data yet |
| `card.source beneathMission` | Surprise Audit | Rule of Acquisition #144 |
| `gain.of removedDilemma` | Untapped Influence | Dukat Dominion Puppet |
| `chooseValue.of species` | Juliana Tainer Unknowing Automaton | Disarming Dream |
| `card.source commandedPersonnel` | Symbol of Devotion | none in the data yet |
| `card.source core` | Northwest Passage Resist Extradimensional Invasion (#2856) | Sobi Felicium Dealer |
| `card.source onYourEvents` | Susan Khouri Humane Caregiver (#3053) | Fifth Neonatal Drone, Samantha Wildman First Mother on Voyager |
| `place.of placedShipCrew` | Warp Speed Transfer (#2674) | none in the data yet |
| `place.to onPlacedShip` | Exceed Engine Output | Disable Shields |
| `kill.of captive` | Face Off | Corbin Entek Undercover Operations Supervisor |
| `remove.of beneathMission` | Reyga Young Scientist (#3024) | Farek Distrusting Doctor |
| `remove.of dilemmaPileTop` | Rayva Bureaucratic Ally | War of Attrition, Weyoun Shrewd Strategist |
| `remove.of randomFromSource` | Warrior's Resolve (#2689) | none in the data yet |
| `remove.of eventSubject` | Singular Purpose (#3276) | Earth Stop First Contact, Hate |
| `attemptAbilityStep cannotUseAbilities` | Julian Bashir Displaced Doctor | Isabella, Upstaged, Dereliction of Duty |
| `draw.count perAffiliation` | Common Cause | Common Purpose (#2542 part 2) |
| `draw.count pickedCost` | Worth the Price | Defragmentation Drone, Lon Suder Casual Killer |
| `draw.count recordedCost` | Seven of Nine Part of the Greater Whole (#3052) | N'Vek Soldier of the Underground |
| `draw.count setAsideFromHand` | Quantum Incursions | none in the data yet |
| `place.of onYourEvents` | Doctor Chaotica Ruler of the Cosmos (#2865) | Lonzak Loyal Henchman |
| `place.of shipToShip` | Central Plexus (#3275) | none in the data yet |
| `place.to aboardOtherShip` | Central Plexus (#3275) | none in the data yet |
| `place.of setAside` | Quantum Incursions | Ajur Temporal Thief, Falow Gamemaster |
| `download.of copyOfCommanded` | Second Edition | Mariposa Aid Clone Colony |
| `download.upTo perDiscarded` | Amaros Freedom Fighter (#2877) | Boheeka Clandestine Connection, Hollister (a draw of an equal number) |
| `download.to thisAwayTeam` | Nimbus III | Bellum II Retrieve Materiel |
| `nameCard.of beneathYourMissions` | Two of Two Adaptation Drone (#2920) | none in the data yet |
| `nameCard.of region` | Wixiban Old Friend (#2954) | none in the data yet |
| `effectStep botRedrawDilemmas` | Unexpected Difficulties | Second Breakfast |
| `triggerRowField botPolicy` | Unexpected Difficulties | Second Breakfast |
| `triggerRowField byHand` | Ferocity | Kurn Bajoran Security Officer |
| `triggerRowField prompt` | Six of Ten Invalidation Drone (#3160) | Sonak Recommended Science Officer (a download) |
| `effectStep endAttempt` | Kes Getting Back (#2982) | none in the data yet |
| `card.selector thisAndPresent` | Kes Getting Back (#2982) | none in the data yet |
| `effectStep returnRevealedDilemma` | Self-Replicating Roadblock | Tormented Dreams |
| `chooseValue.of skillItHas` | Security Drills | Leeta Dabo Girl |
| `gain.of attributes` | Driven | none in the data yet: Melora Pazlar Independent Personality copies an attribute (#2985) |
| `gain.from onThisCard` | Vulcan Mindmeld | Renewal Scroll |
| `gain.of skillRequiredByCompletedMission` | Interlink Module | U.S.S. Pasteur Medical Ship |
| `gain.of addAttribute` | Resistance Rifle (#2984) | Korinas Observer from the Obsidian Order |
| `place.of fromDiscardPile` | Renewal Scroll | Curious Companion |
| `place.of randomInvolved` | Archer IV Survey New World | Implant Neural Interface |
| `examine.of thisCard` | U.S.S. Oberth | none in the data yet |
| `return.of eventsInPlay` | Rule of Acquisition #76 (#2553) | Turan'Ekan |
| `return.of randomPresent` | Rachel Garrett Displaced Captain (#2784) | none in the data yet |
| `discard.of drawDeckBottom` | Kira Nerys Rescuer (#2911) | none in the data yet |
| `return.of commandedPersonnel` | Willard Decker Recommended Replacement (#2910) | Rinax Salvage Devastated Colony |
| `card.selector commandedNotOwned` | One With the Borg (#2461) | Borg Queen Perfectionist |
| `card.selector staffedShipsHere` | Sherman's Planet Agricultural Assessment (#2857) | Tash's Station Repair Null Space Catapult |
| `card.selector awayTeamHere` | Genesis Planet Analyze Unstable World (#2857) | Torman V Conduct "Legitimate" Commerce |
| `card.selector wasOnThis` | Medical Teams (#2959) | Good Shepherd |
| `place.of commandedNotOwned` | Biological Distinctiveness (#2448) | Grid 532 Assimilate Species 10026 |
| `effectStep beginSegment` | Quick Trip (#2640) | The Clown: Celebration |
| `effectStep flipPile` | Quick Trip (#2640) | Damar Resourceful Supervisor |

Sector 21396 Commandeer Prototype (#2823) gave `chooseValue.of affiliation` its second user, and took it off this list.
Outlining the Stakes (#2672) gave `effectStep lose` its second user, and took it off the list.
Genesis Planet (#2857) gave `place.of selected` its second user, and took it off this list.
Sybok Fanatical Missionary (#2961) gave `remove.of eventDilemma` its second user, and took it off the list.
Leap of Faith (#2685) gave `card.selector eventSubject` its second user, the selector of its `forbid`, and took it
off the list.
Flaw in the Plan (#2696) gave `kill.of picked` its second user, and Holding Cell `card.selector namedPersonnel`; both
left the list.

The interrupts of #2361 gave three kept entries their second user and took them off the list (#2402): Old Feelings
uses `effectStep chooseOne` and `remove.of pickedDilemma` (with `inCore`), and Alternate Identity
`exchange.filter affiliation`.
Disruptive Presence (#2531) gave `discard.of randomFromHand` its second user, an effect step's "discard a random
card from hand" beside Escape's cost, and took it off the list.
Fajo's Menagerie (#2403) gave `draw.count perUser` its second user, with the card selector `commanded`, the cards
the player commands, which Grav-Plating Trap's cost destroys one of; Lustful Distraction gave `place.to drawDeck`
its second user.
The Die Is Cast (#2504) gave an option of `discard.of fromHandChoice` the flag `drawDeckTop`: "the top two cards
of your deck (or an event from hand)", the top of the draw deck with no pick, all or nothing; no new kind. A
`per: 'dilemma'` limit on an `aboutTo` row counts by the dilemma of the pending action.
Medical Teams (#2505) gave `triggerRowField instead` the value `placeOnThis`, its first user: "you may place him or
her on this event instead", the prevented personnel placed on the row's own card, out of play, through the move
primitive, as Escape's `stop` sets the stop. Its second clause, "When this event is destroyed, you may place each
personnel here at your headquarters mission.", listens to the `destroyed` event of a card's effect (#2959), whose record
names the cards that were placed on the event; a drag of the event to the discard pile gives no event.

The kinds the sub-issues recomposed, by issue (and pull request), and what they became:

| Issue | Recomposed | Into |
|---|---|---|
| #2302 (#2305) | `effectStep exchangeTop`, `effectStep exchangeFacedDilemma`, `effectStep exchangeOvercomeDilemma` | the verb `exchange` on the move primitive, with its places and filters |
| #2307 (#2310) | `effectStep examineStack`, `effectStep examineUnchosen`, `effectStep revealHand`, `attemptAbilityStep examineTopDilemma` | the verbs examine and reveal on the show primitive, with the selector `examine.of` |
| #2308 (#2311) | `effectStep revealRemoveDilemmas`, `effectStep reveal` | Joachim on the verbs reveal, remove from the game and shuffle; `reveal` has a second user |
| #2309 (#2313) | `examine.test costAtLeast` | the shared card test |
| #2315 (#2323) | `effectStep stopUsers` | the verb `stop` with the selector `coverUsers` |
| #2321 (#2322) | `nameCard.of any`, `nameCard.of personnel`, `nameCard.of dilemmaOrEvent` | the one selector `cardTitle` |
| #2319 (#2324) | `draw.count ifPickedIcon` | `draw.count ifPicked` with the shared card test, off the list since Noble Intentions became its second user (#2512) |
| #2316 (#2325) | `effectStep beneathMission`, `effectStep overcomeDilemmaToPile` | the verb `place`, with its selectors and destinations |
| #2318 (#2326) | `effectStep fromBotBrig` | `place` from the source `botBrig` |
| #2320 (#2328) | `download.to aboardShip`, `download.to coreAndDiscard`, `download.to coreOrPresent`, `download.to discard`, `download.to drawDeckTop`, `download.to onThis`, `download.to playAboardThis` | the destinations of `place` (`PlaceTo`), and the routes of `each` |
| #2329 (#2337) | `effectStep destroyThis`, `effectStep discardTop`, `effectStep kill`, `effectStep killRandom` | the verbs destroy, discard and kill, with their selectors |
| #2330 (#2339) | `effectStep chooseSkill`, `effectStep chooseAffiliation` | the shared "choose a value", `chooseValue.of` |
| #2331 (#2342) | `attemptAbilityStep gainSkill` | the verb gain, kept above |
| #2333 (#2343) | `effectStep drawToSpend` | `changeDraw` and `changeSpend`, one stage |
| #2340 (#2344) | `orderCost destroyThis`, `orderCost discardFromHandChoice`, `orderCost discardTop`, `orderCost placeFromDiscardOnThis`, `orderCost placeFromHandOnBottom`, `orderCost placeFromHandOnThis`, `orderCost placePresentOnBottom`, `orderCost stopThis`, `effectStep destroy`, `effectStep discard`, `effectStep stop`, `destroy.of thisCard`, `discard.of drawDeckTop`, `place.of thisCard` | the cost steps of #2296: the orders' and attempt abilities' costs on the verbs, which gave these verbs and selectors a second user |
| #2341 (#2352) | `triggerUseCost discardRandomFromHand`, `triggerUseCost placeFromHandOnThis`, `triggerUseCost randomInvolvedToDeckBottom`, `triggerUseCost revealSelf`, `triggerUseCost stopPersonnelAboard`, `card.selector thisCard`, `discard.of fromHandChoice` | the trigger costs on the cost steps, with the selectors kept above |
| #2359 (#2371) | `place.to drawDeckTop` | a second user, Duranja |
| #2397 | `kill.of randomAboutToFace`, `triggerRowField instead`, `triggerRowField preventsOne` | second users: Bridge Officer's Test's cost kills one facing the dilemma at random, and its prevent overcomes the dilemma (`instead: 'overcome'`); Relentless prevents the stop of one Honor Klingon |

The modifier rows (attributes, Range, span, skills, keywords, icons, Regions and permissions) are all in the definitions
(#2000), and `MODIFIER_ROWS` is `indexOf('modifier')`. A modifier ability is one call of
`modifier(clause, opens, rowAt(source, target, changes))` of `cards/modifierAbilities.ts`, and a play
requirement "To play this event, you must command three [Bor] personnel." is
`mustCommand('event', 3, '[Bor]')`. The shared changes (`attributes`, `shipAttributes`, `when`,
`others`, …) are in `src/lib/modifiers/builders.ts`, a leaf: a card file never imports the registry.
A "While …" whose condition the row's change reads opens `{ while: 'inChange' }` (`WHILE`), and a
span change "When … is about to move …" opens `{ when: 'ship.aboutToMove' }`. `spanOf` reads it from the two
missions of the move, the ship, a personnel aboard it, any mission card of the player's slots and the core (#2154),
and its `MoveContext` holds the table view, so a row can ask whether a mission is complete or which ships stand at
the destination. The shared tests of a move (`movesBetween`, `otherEnd`, `shipsAt`, `inRegion`, `subtractWhen`)
are in `builders.ts`.

A "When … moves" response opens `{ when: 'ship.moved' }` and waits for the `shipMoved` event (#2153), which a
ship's move gives after the ship is at its destination: "This order allows you to move your ship from one
mission to another." (Rulebook v4, 2. Execute Orders › Order – Move a Ship, p. 10). The table has no Move
button, so the log tells the order from a fix: a move from one mission's ship row to another mission's, with
its Range recorded, in the orders segment, is the order. The same drag in play and draw or in discard is a fix
and gives no event, nor does a crew move or an away-team move. The filters "moves to / from this mission", "a
non-headquarters mission", "a different quadrant" and "if it is (in)complete" are in the data half of the
event, `src/lib/triggers/events/shipMoved.ts` (see "The event modules").

The trigger rows and the attempt abilities are all in the definitions too (#1999): `TRIGGER_ROWS` and
`ATTEMPT_ABILITIES` are their indexes. `triggered(opens, triggerRow(…))` and `usedInAttempt(row)` of
`cards/actionAbilities.ts` wrap one row; the files of `src/lib/triggers/titles/` hold the helpers of a
family (`killedAtEndOfTurn`), and a moved event kind's data half its filters (`playedPersonnel`) and its row builders (`scoreOnCompletion`). An attempt ability opens
`{ while: 'selfAttempting' }` or `{ while: 'personnelFacing' }`, and the delayed kill it sets up is a
trigger row beside it in the card's definition. An interrupt played from the hand while a personnel faces a dilemma (#2398) is an attempt ability of `source: 'hand'`:
its use plays the card to the discard pile ("which you destroy (place in your discard pile) after you play it", Types of
Cards › Interrupt, p. 5), and `who` tests the personnel it may go to ("your [Kli] personnel"). Since #2517 the
offers of an interrupt of the hand (its order, its trigger rows and its attempt abilities of `source: 'hand'`) read
`asIfInHandOf` of `playFrom.ts`: the hand, then each interrupt placed on a core card whose `playFrom` permission row is
open (Watch Dog, while a personnel faces a dilemma), or whose own `placedOnCore` row is open (#2518, Lustful
Distraction on a Watch Dog while the hand is empty). Its use plays it from on that card, and the log names the card. The
hand stays the hand: a cost or a count "from hand" never sees those cards. Its "When … is facing a
dilemma" opens `{ when: 'dilemma.action' }`, an optional response offered at the moments of the facing a "While" row
uses. The verb gain takes a `GainOf`: a value of "choose a value", or `copy`, the skills, attributes or keywords of a
personnel that a `GainSource` selects (`discardPile`, `present`, `commanded`, or `costCard`, the card the cost took), all
of them or one the player picks (`gainOptionsOf`). A gain lasts `until` the end of the dilemma, the attempt or the turn
(the table's `turnTimed`), and a `condition` skips it ("if you do not command a completed mission").
Since #2399 a `GainOf` may also be a `GainValue`: `everySkillItHas` ("one level of every skill he or she already has", no
pick), `attributes` (a change of numbers as a value of a pick) and `oneOf` ("choose one" of several values, Driven); a
`skill` with `noneFacingHas` leaves out the skills of the facing personnel (Natural Instincts), and with `notTargetHas`
those the target has (Aamin Marritza, #3016). A `modify` lasts its own `until`, and its `by` may be a `ModifyCount`: the
different affiliations present (Common Enemy) or an attribute of the ship the group is aboard (Relative Dimensions). The verb `lose` sets a `TimedChange` with `losesSkills`: the target has
no skill while it lasts (Stricken Dumb). A cost's `fromHand` with `notSpeciesOfTarget` picks only a card that shares no
species with the use's target (Infinite Combinations).
Since #2400 the verb replace also takes a skill of the faced dilemma's requirements (`ReplaceRequirementStep`, Ascertain,
Rule of Acquisition #33): the player picks a skill its bold runs name (`requirementSkillOptionsOf`), and the use sets a
`TimedChange` on the dilemma with `requirement`, until its end. The bot's play of that dilemma reads it
(`PileAttempt.faceRequirementChanges`) in each check of branches (`has`, `hasAmong`), and in each bold "who has" filter
of one personnel (`whoHas`, `PlayState.meetsAlone`, #2413). A model that reads a replaced skill one personnel at a time
before such a check gets no Resolve (`REQUIREMENTS_UNREAD`), and the player resolves it by hand: only the models listed
by the sweep test of `faceRequirementChanges.test.ts` (`UNREAD`) still do.
A "choose one" between two verbs is two rows of the same clause (Rule of Acquisition #33): the use of one plays the card.
Since #2788 the ability may come from a card that is not the one that gains. A `self` row's change may go to a
`chosenPersonnel`, one offer per unstopped personnel of the group that passes `who`, the card itself among them (D'Vela's
"a personnel present", Naomi Wildman Obliging Assistant, Deanna Troi Par'Mach'kai). A `group` row's card is the attempting
ship ("a personnel aboard this ship", Columbia The Second Warp Five Ship) or an equipment of the away team or the crew
(Vulcan Tricorder's "your [SF] Leadership personnel present"), and its change goes to a chosen personnel of the group.
"Present" is Other Important Rules › Present, p. 13. The offer of a cost of a card `present` (Hugh Rogue Borg's "destroy
your equipment present") reads the attempting group, as its payment does.
A "prevent" response passes `'prevent'` to `triggered`;
`preventAboutTo` (`src/lib/triggers/titles/aboutTo.ts`, #2082) builds an "about to be stopped or killed by a
dilemma" prevent with a use cost that discards from hand (`fromHand`) whose `test` filters the hand, and `preventsOne` makes it
prevent the action for the one personnel the use names (`useTrigger`'s `subject`), not the whole action.
A `returnRevealedDilemma` step (#2114) returns the revealed dilemma of a bot attempt to the bottom of the dilemma
pile with no effect: its row is no offer chip (`onRevealedCard`), and the bot's Resolve reads it
(`revealedDilemmaReturnOf` in `triggers.ts`) and the bot's search its names (`returnedNamesAt`).
`namedHere` (`events/dilemmaRevealed.ts`) is its condition, "the named dilemma is revealed here": the source, placed on the
attempted mission's card, named the dilemma's card title. A play's `nameCard` step of the `cardTitle` kind, of dilemmas and events,
sets that name when the card is played on a mission card, and the card's badge in the panel renames it.
Shran In Archer's Debt's place (#2166, #2316) reads the dilemma that the row's `stopped`, `killed` or
`brigged` event names (a bot Resolve's entry records it): the verb place takes it from beneath a mission to the
bottom of the table's dilemma pile, face up. A dilemma no longer beneath a mission is not overcome, so the place
then has no effect. The offer waits while the dilemma still has actions left.

The "when you play" rows, the events' resolve rows and the orders are all in the definitions too (#1998):
`PLAY_MODELS`, `RESOLVE_MODELS` and `ORDER_MODELS` are their indexes. `whenPlayed(clause, row)`,
`resolvedAs(clause, steps, options)` and `ordered(row)` of `cards/effectAbilities.ts` wrap one row; the builders of a
templated play row (`playDownload`, `discardACard`, `scoreFive`) and its shared conditions are in
`src/lib/playModels/rows.ts`, a leaf. The steps whose cards are in the hand arc resolve in the thin prompt bar of
`ResolvePrompt.tsx` instead of the resolving panel, for every event, "when you play" effect and trigger, with no
opt-in (#3160): the bottom, a discard from hand, a discard to draw, and the hand side of an exchange, whose "Next"
hands the pick to the table side. A row's `prompt: 'inPlace'` (`resolvedAs`'s third argument, #2112; a field of a
"when you play" row or a trigger row too, #2463) adds the effect's draws to the prompt, and the download and the
exchange's table side to the carousel below; with no `prompt` those keep the panel. A fixed draw
is a bar with only a confirm; a card of the hand the step does not offer is dimmed and takes no tap. An event's
prompt has Cancel where its panel has it (not on the bottom step); a played card's or a trigger's has Skip on a
"may" stage and no Cancel. A hand-arc step with nothing to pick that the panel explains (a discard to draw with an
empty hand, an exchange with no side, a download with no personnel available) keeps the panel. An order keeps the
panel. With "Choose
cards in a carousel" on, the free draw's choice of personnel is made in the choice mode of `PileCarousel` instead
(#2380): its top bar holds the task, the count, "Draw N" and Cancel, the label under the middle card its place and
cost, and Close or Escape collapse it to the small card with the pick kept. The download (Second Edition) and the
exchange's table side after "Next" choose in that carousel too (#2464), with no panel: a personnel with no copy, or one
that does not match The Crossing's hand pick, is dimmed and takes no tap, and the small card reopens the carousel with
both picks kept. With the setting off, the download and the exchange's table side keep the panel, the exchange with its
hand pick fixed. The bottom step keeps the prompt bar and the hand arc. `presentationOf` decides between the three.

The backlog tests print what has no model yet, by the number of shipped decks that play it:

```bash
COST_BACKLOG=1 yarn test costModelBacklog     # cost changes and counter grants
PLAY_BACKLOG=1 yarn test playModelBacklog     # "when you play" effects
PLACE_BACKLOG=1 yarn test playPlaceBacklog    # "you may play" places
MODEL_BACKLOG=1 yarn test modelBacklog        # every clause, by concern; =<path>.md writes a file
CARD_DRAFTS=<path>.md yarn test modelBacklog  # a defineCard block for each unmodelled clause a template reads
```

The model backlog (`src/lib/modelCoverage.ts`) counts a clause as modelled when an ability of its
card's definition quotes it (#2003), so a card with two trigger clauses and one modelled reports one of
two. A clause that opens with a trigger, an order or "When you play" counts when an ability quotes its
first sentence; any other needs each of its sentences quoted. It files the clauses that start with
"When", "Whenever", "While" or "At the start/end" by the tags of the definitions: a modelled one by its
ability's `is` and `opens`, any other by the pattern of `triggerTagsOf`. These are `response` (with its
`prevent` and `costModifier` counts), `whileAction` and `whileContinuous` (each by its span), and
`turnAction`. A pattern can misfile a clause, so read the card before you model it. A dilemma is the pile
bot's registry's, and a "you may play" that the play-place parser reads needs no row.

A dilemma that stays on a mission and acts later says so in its own model (`titles/`), through the
`placed` hooks of `DilemmaModel`, keyed by a step of `TimingEvent` (#2102): Chula: The Game stops
personnel at `dilemma.aboutToFace`, Pattern Loss raises a check at `dilemma.revealed`, and Tragic Turn
kills or stops one more at `dilemma.overcome` (#2169). The engine (`play.ts`) calls the hooks of every
dilemma on the attempted mission and names no title. So does
`noChoice`, the reason a title gets no Resolve.

A draft never goes into a definition by itself: check it against the card, and paste its block into
the card's file with a test.

### Adding a card

1. Find its set folder: the set of the card's first row in `public/cards_with_processed_columns.txt`,
   in lower case, in `src/lib/cards/` (a new set adds a folder with an `index.ts` and appends it to
   `DEFINITIONS_BY_SET`). If the card has a definition, add to it. Otherwise create
   `<set>/<slug>.ts`, named by `cardSlugOf` of the title, with `export default defineCard(...)`, and
   append it to the set's `index.ts`.
2. Write its `defineCard` with the existing helpers (`costAction`, `costRule`, `whenPlayed`,
   `resolvedAs`, `ordered`, `triggered`, `usedInAttempt`, `modifier`, `missionAbility` and the
   builders of each family), one ability per clause, each quoting its clause and tagged with `is`,
   `opens` and, for a `when`, `response`, as "The card definitions" above describes. `CARD_DRAFTS`
   writes a first block for the templated clauses.
3. Add a test of what the table does with the card.
4. If a clause needs something no step does, compose it from the verbs, a selector and control flow in
   the card's definition, as "Verbs, not one card's wording" above says. Add a verb (an effect step, a
   cost, a modifier change, a trigger event) only for a rulebook term other cards' texts also use, once,
   in its concern, and say so in the PR. `oneCardKinds.test.ts` fails on a kind one card uses.

## The places of the table

**The hand.** The closed hand is a small face-up fan at the bottom edge of the screen, drawn over
the bottom row in its own layer and taking no width in it (`CardHand.tsx`, `closedFanSpan`). Its
cards carry no `data-card-id` and do not drag; a hold previews one. A tap opens the hand as an arc
along the bottom edge (`handArc.ts`), between the draw deck and the dilemma pile, flatter and lower
in touch mode and kept clear of the iOS edge gesture. A card of the arc drags from it, and a press
becomes a drag only after 20 px, so a drifting thumb still gets the hold preview. At most one hand
is open as the arc. The dilemma hand shows only in the attempt layout in the dilemma choice.

**The piles.** The draw deck and the dilemma pile each carry Shuffle, Download and an eye. The eye
opens the reveal panel, empty at first: each "Reveal top" or "Reveal bottom" shows one more card of
that end without moving it, one end at a time, and a reorder there changes the pile. The search of the draw deck, the dilemma pile and the discard pile
always opens `PileCarousel` (`pileCarouselLayout.ts`), which replaced their grid panel (#2061): one card large in the middle, which
alone drags out, a tap on a side card brings it to the middle, and a tap on the middle card selects
it. A sideways drag that starts on a side card scrolls, a card per half a middle-card width, and
flings on by its speed at the release (#2367). The pile's actions act on the selection in pile order. Under the cards is a thin slider alone,
with a mark for each selected card: no arrows, end labels or position text (#2245). With the setting
"Choose cards in a carousel" on, the default, a crew and an away team open in the carousel too (#2249), with Shuffle, Attempt, Stop, Stop all, Select all, Select at random, Discard and,
for the away team, Flip, but no Download. Select at random (#3118) adds one unstopped personnel to the selection at each tap, for a
dilemma's random selection by hand; a stopped card is greyed there, as on the table.
The carousel's choice mode (`choice`, #2380) serves a resolution's choice of cards not in the hand: the top bar
holds the task, the count of the picks, the caller's Confirm and an optional Cancel; a line under the middle card
shows the caller's label of it; an unavailable card is greyed and cannot be picked; a single pick is replaced by
the next, a larger count toggles; and the middle card does not drag. An optional choice (#2365), whose `min` is 0
because the card definition's step says "may" or "up to", shows "Choose none" in Confirm's place while no card is
picked; it confirms no pick, and the log says that no card was chosen.
The personnel on the table choose in it too (#2381, `PersonnelChoiceCarousel`), each labelled with its place and
the step's note: the resolving panel's `draw` with no fixed count (Miracle Working, "cost N"), `download` (Second
Edition, "copy in deck", unavailable with no copy) and the table side of `exchange` (Vidiian Organ Bank "to the
hand", The Crossing "to the discard pile", unavailable when it does not match the hand pick). The carousel opens
over the panel with the step (the exchange's once its hand pick, made first in the panel, is in); its Confirm calls
the step's own callback and its Cancel is the panel's; Close and Escape go back to the panel, which shows the pick,
opens the carousel again, and keeps Resolved → Discard. A download with no copy opens no carousel. Common Purpose's
choice (#1712) opens in it in place of its panel, with any number of picks (its `min` is 0, so "Choose none"
shows while none is picked), its summary in the top bar, and Close and Escape cancelling, as the panel's Cancel
does. With the setting off the panels stay as they were.
With the setting on, the resolving panel's steps that pick cards of a pile or examined cards (#2382:
`fromDiscard`, `downloadCards`, `searchDilemmaPile` and the take of `examineTake`, `picksPileInCarousel`) open in
that mode over the panel; Confirm calls the step's own callback. A second part comes after
Confirm: the ship of a `downloadCards` with more than one ship and the bottom order of `examineTake` in the panel,
the deck's cards of Observation Drone's exchange in a second carousel. Close and Escape go back to the panel with
the picks kept, and a button opens it again. K'mtar's download choice (`DownloadChoiceCarousel`)
uses the mode too, and its Close cancels, as the panel's does. A step with nothing to pick keeps the panel.
The steps that pick cards in play (#2383: `destroyEvent`, `removeDilemma`, `removeDamage`) open the same way,
each card labelled with its place (`inPlayPlaceOf`: "in your core", or the mission card or ship it is on).

**The mission card.** Its art has two drop halves, under (top, over the slivers of the dilemmas
under it) and on (bottom). They differ only for a dilemma: under the mission or placed on its card.
A ship goes to the ship row, a personnel or an equipment to the away team, any other card onto the
mission card. A tap on the top half opens the dilemmas under it, on the bottom half the away team;
a double-tap within 250 ms toggles completion, so a single tap acts only after that window. A
completed mission turns 90° in its slot and nothing else moves. The cards placed on the mission
count in an events badge and a dilemmas badge, or on the card itself where it is drawn whole, and
the last 3 of each show in a strip along its edge. The missions whose completion acts on the
player's cards (`completionEffects.ts`) open a panel with the effect, its candidates, Confirm and
Skip; the completion and its effect are one action and one undo.

Every completion records its cover (#2262): the personnel who used skills to meet the requirements and the skills each
provided, and the met branch of an "or" requirement (`usedSkills` and `branch` of the `missionCompleted` entry and
event). The attribute requirement adds no user ("You meet an attribute requirement by totaling all your personnel
remaining in the attempt", Checking Mission Requirements, p. 12). The record takes the default cover, `defaultCoverOf`
in `attempt.ts`: the greedy cover of `coverOf` (`src/lib/dilemmaBot/cover.ts`), the one the bot's
`PlayState.skillUsers` takes, over the skills the bot reads, gains included. A trigger row with `cover` on its event
reads it (`'user'`: the source used a skill; `'any'`: the steps read the users), and `completionReadsCover` says
whether such a row is on the table. An entry from before records no users, and those rows do not fire for it.

When such a row is on the table, completing the mission opens the cover step first (#2269, `CompletionCoverPanel`,
`asksForCover` in `completionCover.ts`): the personnel involved with the default cover picked, each one's skills of
the requirement, and each branch's skills met or unmet. Confirm is enabled only when the picked personnel meet every
skill of one branch and each of them provides one of its skills (`checkCover`, pure). Cancel leaves the mission not
complete. With a completion effect too, the effect's panel follows, and its Confirm or Skip dispatches the one batch
whose `setMissionCompleted` carries the cover. The completion and its cover are one undo; each response taken after it
is its own. When the personnel involved cannot meet the skills at all, or the bot cannot read the requirement, the
step does not open and the default cover is recorded, since the player marks a completion by hand.

A row on a mission card or a mission reads only the completion of its own mission. A dilemma on the mission whose
pile model sets `oneSkillEach` (#2263, Urgency) limits each personnel to one skill: the default cover and `checkCover`
then match one skill level to each personnel (`coverOf` with `oneSkillEach`), and the completion asks with no row that
reads the cover. Hostile Takeover's row on `missionCompleted`, from the mission card, stops each user (the verb `stop`
with the selector `coverUsers`).

A row that tests who the users are reads them in its `where` with `coverUsersOf` or `coverUserPasses`
(`triggers/events/missionCompleted.ts`, #2283): each user's view card and the ship it is aboard. A step that counts them reads
the users the use recorded (`eventUsers`, the selector `coverUsers`): a draw `perUser` that passes a test (Building a Bridge), and the place `fromSource`,
one personnel from the bot's brig aboard the ship here for each user (Akritirian Detention Facility, bot game only).

**The ship.** A ship's art is its one drop target: a personnel or an equipment boards the crew, a
ship goes to its ship row, and any other card is placed on it and counted. A tap opens the crew
panel, where the cards on the ship show below it and drag off it. With the carousel on, the tap
opens the crew in the carousel, which leaves out the ship and the cards on it. The bare ship row takes only a
ship.

**The Play target.** With "Resolve events automatically" on, a drag from the hand of one event that
resolves when played (`resolvesOnPlay`) shows a Play target over the table above the bottom row
(`PlayTarget.tsx`, `playTargetRules.ts`), outside an attempt and while nothing resolves. A drop
there is a charged play into the resolving zone; below the line every target takes the card as
before, uncharged.

## Undo

Every action is one log entry and one undo. The page chooses the result of every shuffle and every
random pick before the dispatch and the action carries it, so the reducer calls no random function
and an undo or a redo keeps the same result. Redo puts back the table the action left and never
runs the action again. Any new action after an undo empties the redo history. The saved game holds
the log, and the histories are saved under a key of their own.

Escape closes the top layer of the table and only that one. A new layer that closes on Escape joins
the same stack with `useEscapeLayer` rather than a `keydown` listener of its own.

## A mission attempt

An attempt has a phase. In the dilemma choice, `'choose'`, the stack is face up and the player
draws into the dilemma hand; the dilemma hand shows only there. In facing, `'face'`, the stack is
face down and the player reveals its cards. A move to facing turns the stack face down and sends the
dilemma hand to the bottom of the dilemma pile, face up; a move back turns the stack face up and
moves no card. Each is one log entry. A bot game opens straight in facing.

The move to facing is step 2.d of the attempt, and a bot's Start does 2.d inside its entry. Each
gives the 2.e event, `dilemmasChosen` on `attempt.chosenDilemmas`, after the unchosen dilemmas are on
the bottom of the pile (#2176). The entry records their instance ids, `unchosen`, so the event finds
them by id after a response moves one; a bot's entry still names none of them. A move back gives no
event, and a second move to facing gives a new one.

Two generic steps act on that event's unchosen dilemmas (#2177), the `unchosenDilemmas` selector of the
verb examine (#2307): the ones still on the dilemma pile. The verb place (#2317) puts the ones the player
picks on the trigger's card in the core, "instead of beneath your dilemma pile" (Storage Compartment,
Heightened Perception). An `examine` of that selector shows them and moves none (Cold Calculations, in a
bot game); its record, `examineUnchosen`, counts them, so the save and the log name none.

Three spans of `spansOf` (`timing.ts`) hold during an attempt: `attemptingMission` for the whole
attempt, `facingDilemma` while a dilemma is faced (`facedDilemmaOf`), and `checkingRequirements`
once the stack of an attempt in facing is empty. An attempt ability is offered while the span its
definition opens `during` holds (`spanOfAttemptAbility`).

An attempt ability's `examine` of the top of the dilemma stack (#2194, #2307, Julian Bashir Displaced
Doctor: the selector `dilemmaStack` with `top`) is offered only at step 3.b of a bot attempt (`aboutToRevealEventOf`), while the top card of the stack is face down. Its use
moves nothing: its `attemptAbilityUsed` entry records the card's id with `examinedTop`, never its name,
and the page shows the card to the player in a panel until Done. Its ban is a step of its own the row
composes after the examine (#2312), `cannotUseAbilities` of scope `examinedAboutToBeRevealed`:
`aboutToRevealTriggersOf` then offers no 3.b row of a card the player owns for that dilemma id; the next
dilemma has its offers again. Its `presentWith` counts the others of the group that pass a card test
(`DownloadTest`, by printed card).

Every attempt keeps its own draw and spend, set at the start, from the popup's numbers, the bot's,
or a mission that changes them. A mission's change is its `changeDraw` and `changeSpend` effect steps
(#2099), and a trigger row can change the numbers with the same steps while the attempt runs, never below
0. The personnel row reads the live away team or crew, while the numbers of the attempt stay frozen
otherwise.

Step 2.a, "about to draw dilemmas" (#2151), stands from the start until the first dilemma is drawn:
`aboutToDrawEventOf` derives it from the table (an attempt in the choice with nothing drawn), and its
offers (`aboutToDrawTriggersOf`) stand at the entry that began the attempt, once no 1.b offer of that entry
is left. A 2.a response's `changeDraw` and `changeSpend` change the numbers the draw then uses. In a bot
game the Start splits only when the start alone would leave a 2.a offer (`botStartSplits`): the page
dispatches `startAttempt` with `botSplit` (an `attemptStarted` entry with `bot`), and once no 1.b or 2.a
offer stands (`botDrawWaiting`) the bot draws `attempt.draw`, searches with `attempt.spend`, and one
`botDrawDilemmas` action logs `botDrew`. An undo back into the window waits for the strip's Bot draws.
While only optional 1.b or 2.a offers stand, the strip's Bot draws goes on, and its draw declines them
(#3138, `declinedStepState`); a mandatory one holds it, and the button names it.
With no 2.a offer, the Start is one `botAttempt`, as before.

The 2.a cards (#2152) are Damar Useful Adjutant (the attempting side, solo or bot: the draw only, as his text
reads), and, from the drawer's side and so only in a solo game (`event.bot !== true`), Surprise Snag, I Don't
Like to Lose, Temporal Delineation and Not Easily Avoided. Their shapes: a `shuffle` with `pile: 'dilemmaPile'`,
which a use runs at once in the order the `useTrigger` action carries; the builder `drawToSpend`, an `upTo` `changeDraw` (k
off the draw, capped at the draw) and a `perDrawLost` `changeSpend` (the same k onto the spend, #2333); `searchDilemmaPile` (one dilemma on top of the shuffled rest); a "may" `changeSpend`
with `ifCommands`; and the use costs, a discard of the card itself then of the top of the deck, and a discard with options. The Manheim
Effect is not modelled: it takes a dilemma from an opponent's completed mission, which neither the bot nor a solo game
has. Argratha Rehabilitate Convict (#2907) changes the bot's own draw, not a response: a `drawDilemmas` mission row,
which `useBotAttemptStart` reads (`dilemmasChosenFromPileBy`). When the player began the attempt with fewer than six
personnel, the bot searches its whole pile for as many dilemmas as it would draw (`TableSearchRequest.choose`): no
stack is longer, and the beam grows with the best `CHOOSE_TITLES` titles of one dilemma, so the search stays near the
time of a draw. The rest of the pile is shuffled face down, and the log says "chose … from its dilemma pile with
Argratha". `?fixture=bot-damar` deals the bot table with Damar at the end of the crew at Bilana
System, for a bot attempt with a 2.a offer.

Attempt done on a mission that is not completed fails the attempt (#2195, 5.c). The player completes
the mission first with the existing control; otherwise the page asks "Fail the attempt? Remaining
personnel are stopped." while the fail would stop someone (`attemptDoneFailsWithStop`). The fail keeps
all that `endAttempt` does, takes `involved` before the stop, and stops those personnel, in one
`attemptEnded` entry with `failed`. An attempt with no one left fails too and stops no one. Its events
are `attemptFailed` (`attempt.failed`, the slot and the involved personnel, the subjects of a `self`
row), then a `stopped` not by a dilemma. A completed mission gives no `attemptFailed`.

The fail and its stop are pending first when a "When … about to fail" row answers them (#2196). Attempt
done then only marks the attempt failing (`Attempt.failing`, an `attemptFailing` entry), and the
`aboutToFail` event (`attempt.aboutToFail`, derived by `aboutToFailEventOf`) offers its rows at that
entry, prevents first. Attempt done does nothing while one stands, and applies the fail once none
does. With no row to answer, the fail applies at the first press. A prevent of the stop puts its
personnel on `failing.notStopped`: the fail still involves them and does not stop them. Five of Twelve
is such a prevent. Archer IV's row places one random involved personnel on the bottom of the draw deck,
by the cost step `place` of `randomInvolved`, whose roll the action keeps.

The attempt layout replaces the mission row: the attempted mission drawn whole, the ships and the
attempting personnel, then the dilemma stack. The mission grows only while the personnel area keeps
three cards at the crew panel's width. Which view shows, the attempt layout or the full table, is
page state, keyed on the attempt's mission and ship, and not saved; the attempt itself is saved.

With the setting "Lean in on a mission" on, the attempt happens on the leaned table instead (#2247):
the table stays mounted and the camera leans in on the attempted mission. Every other mission column
lies behind a veil of the felt's colour at 85%, which takes the pointer, and its droppables take no
drop (`data-lean-veiled`, `collisionDetection.ts`). The dilemma stack, the same element as the flat
layout's, lies centred on the stack's slot, as tall as the mission card (`leanedStackSizes`). The
attempt strip (`AttemptStrip`) shows flat over the top, out of flow, and the turn and score column
hides, while the row keeps its left padding. The attempted mission's strips move out, each overlapping
the card by 10% of its width (`placedOnStripLayout`). The flat layout's row of the attempting
personnel, its parking and the full-table hold do not apply.

At an away team attempt (#2248) the away team lies face down on the mission card, the flat choice's
pile (`AttemptPersonnelPile`) with its count: as tall as the card as drawn, its top half way down the
card and its left edge over the quadrant icon, so the title, the art and the point box show
(`leanedAwayTeamPileLayout`). It lies above the strips and the span. The away team badge hides, and
the event and dilemma counts move to a badge strip below the pile, on a desktop too. A tap on the
pile opens the away team (`onOpenPile`, the carousel with that setting on), and a hold or a hover
previews the mission. The mission's `mission-on-<i>` half reaches over the whole pile and the badge
strip, so a drop on the pile joins the away team; the ship row lies below it. The eye button
shows the badge again.

The leaned attempt has no personnel row, so a dilemma's choice (#2250) is made in the carousel. While
the faced dilemma's Resolve waits for the player's choice, a tap on its preview opens the personnel
the dilemma allows (`BotResolve.candidates`: the kept roll, or those that meet its requirement),
titled with the preview and with no action. A tap on the middle card selects it, and a close keeps
the selection, so the preview then reads what Resolve does and Resolve is live. An open trims the
selection to the eligible personnel.

## Combat

A card's text begins combat with the step `beginCombat` of `src/lib/instructions/combat.ts` (#2649, Other
Important Rules › Combat, pp. 13–14); the game halves `game/instructions/combat.ts`, `join.ts` and
`preventEngagement.ts` run it, and `game/combat.ts` holds the queries they share. The table does the player's half, by
hand (#2648), in stages, each with its own log entry and undo:

1. The begin. The player picks an away team or a ship's crew that meets the text, at a mission that is
   no headquarters mission. The opponent's personnel are not on the table, so going on confirms them.
   All unstopped personnel of the group are involved, fixed by instance id.
2. The result. The player's total is the Strength of the involved personnel, with every change in
   effect. The opponent's total comes in only through the action's `opponentTotal`: the player types it
   today, and a modelled opponent (#2242) can supply it later. A higher total wins; a tie has no winner.
3. The steps of "If you win, …", on a win only. A part with nothing on the table to act on, such as
   Brutal Struggle's "randomly kill an opponent's personnel involved" (#2676), is the step's
   `ifWinByHand`: on a win the result's log entry and the panel of the end tell the player to do it by
   hand.
4. The end. Every involved personnel is stopped, on a win, a loss and a tie.

The span `inCombat` holds from the begin until the end. The begin, the result and the end are game
events.

An engagement between ships (#2650, Other Important Rules › Engagements, p. 14) runs on the same step
and stages, with `engagement` set (`beginEngagement`):

1. The begin offers the player's staffed ships (`isStaffed`, Execute Orders, p. 10) at a mission that is
   no headquarters mission, where the ship or its unstopped personnel aboard meet the text. The record
   lists the involved ships in `ships`, so a join (#2726) can add one, and the personnel aboard.
   A change for the engagement only, BaH!'s "That ship is Weapons +1", goes on `turnTimed` at the begin
   and comes off at the end.
2. The total is the Weapons of the involved ships; the opponent's is their Shields, through the same
   `opponentTotal`.
3. The end stops every involved ship and every personnel aboard them.

The span is `inEngagement`, and the events are `engagementBegan`, `engagementResult` and
`engagementEnded`, at the steps `engagement.begins`, `engagement.result` and `engagement.ends`: a
combat gives none of them, and an engagement no combat event.

The result's record names the involved cards (#2651), so `combatResult` and `engagementResult` list the
personnel (and the ships) even in a stage's entry of its own. "When you win combat …" rows listen to
them: Call to Arms (a core row, at both results), The Warrior's Anthem (an interrupt of the hand,
at `combat.result`) and Ja'chuq (an interrupt of the hand, at both results, #2734: the top of the
dilemma pile face up beneath a mission the player picks, then the interrupt is removed from the
game). Their offers stand once the order's effect is done, after the end: the entry of
the order offers the events of its `orderEffect` stages (`pendingTriggersOf`).

## The dilemma bot

In a bot game the bot chooses the stack at the start, and labels and resolves the revealed top card
from the live table and the saved reveal snapshot of that card. Every random selection of a dilemma
rolls at the reveal, and the snapshot keeps it, so a reload or a preview never rolls again. One
Resolve is one action, one log entry and one undo, and it moves the dilemma where it goes.

Underneath, a dilemma's Resolve is an ordered list of its actions (#2059, `PileAction` in
`src/lib/dilemmaBot/pile/resolve.ts`): selects, checks, stops, kills, brigs, places, a return, and
the overcome beneath the mission, last of its own. Its modifiers are continuous effects, not actions (3.i).

The overcome is a step (Glossary › attempting missions, 4.a, p. 16; #2087, #2169). `faceRest` calls the
`dilemma.overcome` hook of each placed dilemma once a faced dilemma goes beneath the mission, with the
personnel that dilemma's own play killed and stopped, and once for each dilemma overcome unfaced, over the
cost or with no one left (p. 12), with none. A dilemma that returns, goes elsewhere, is placed on the
mission or ends the stack is not overcome. The hook's records carry `afterOvercome`: they are actions of
the faced dilemma's list after its overcome, and its random select of the first dilemma takes the kept
roll. So with Tragic Turn on the mission the preview reads "Kills 1; overcome; kills 1". The
reveal snapshot keeps the progress, the actions applied so far (`RevealSnapshot.applied`), and the
dilemma is resolved only after its last action. A re-play from a progress keeps the applied actions,
their checks too, and reads the table now only for the actions after them. A press applies the list
from the progress to the first moment, the point after one action and before the next, where a
"While … facing a dilemma" offer exists, or to the end with none (#2070, `botResolveSplitOf`). A
"While attempting a mission" offer never stops a press. A personnel in the attempt row shows that offer as
a "Use" badge on its card, and every other source, and the leaned attempt, as a button of the dilemma
stack (#3117, `splitFacingAbilities`). At a stop, and once a progress exists, the
preview reads "Next: " and what the press applies, "Next: overcome; it goes under Bilana System".
Let's Try That Again and Dessert Disaster are offered only before the first action.

A dilemma resolved in several dispatches keeps one `dilemmaResolved` entry and one undo (#2069). The
first dispatch writes the entry with its `progress`; each later one amends it while it is the last
entry, and the one that applies the last action drops `progress` and adds where the dilemma went. A
"While …" ability used between the actions nests in that entry (`attemptAbilityUsesOf` lists the
uses for the limits and the delayed kill). When another entry comes between, such as a move by hand,
the next action or use writes one `dilemmaContinued` entry addressed to the dilemma's entry, which
later parts amend, so its undo takes back only those parts. An entry in progress gives no
`dilemmaResolved` event, and a continuation gives none either.

A "When … facing a dilemma" response is offered at the moments too (#2075). An entry in progress
gives a `facingDilemma` event first, at step `'dilemma.action'`, while the table still faces its
dilemma. That event opens the trigger rows of `'dilemma.action'`, and
the offers go through the response window, at one address for the whole dilemma. A press also stops
at a moment where such an offer would stand (`facingDilemmaTriggersOf`). The rule limits each of
these rows to one use per dilemma, whatever its text says: "Response actions triggered "when"
personnel are "facing a dilemma" can only be used once per dilemma" (Glossary › actions, p. 15). The
trigger layer adds `UseLimit { per: 'dilemma' }` to each row, and a `triggerUsed` entry records the
faced dilemma's `dilemmaId`, which the limit counts by. The next dilemma starts again at 0. A "While"
action keeps only its own text's limit. With no such row on the table, a press and its log are as
before.

Step 3.g, "When . . . about to face . . . dilemma", is its own moment of a bot attempt (#2185): "f.
Check dilemma for duplication, type, and cost. If it fails any of these, it is overcome. Otherwise,
the dilemma's cost is deducted from the total allowed. g. "When . . . about to face . . . dilemma"
triggers process." (Glossary › attempting missions, p. 16). The `aboutToFaceDilemma` event
(`aboutToFaceEventOf`) is derived, never stored: it holds while the face-up top card has its reveal
snapshot and no action of its Resolve has applied, and the cost check did not overcome it. It carries
the unstopped attempting personnel and `faced`, the dilemma's place among those the attempt faced (a
dilemma prevented, returned or overcome at its reveal does not count). Its offers
(`aboutToFaceTriggersOf`) stand at the flip that revealed the dilemma, after that flip's 3.d offers,
once per dilemma. A press of Resolve declines the optional ones (#3138), and a mandatory one holds it
(`stepHeldBy`), with "Resolve <card> first" beside the preview. A 3.g use that stops or kills
personnel takes the snapshot's group again, and the page rolls the kept roll again over the group
left (`withFaceRolls`), so the label, the row marks and the Resolve read the table after 3.g.

The `dilemma.aboutToFace` hooks of the bot's placed dilemmas (Chula: The Game) act at the same
moment. The page rolls their stops before the flip (`faceHooksOf`), the reducer applies them before it
takes the snapshot, the flip's log entry names them ("Turned Chula: Echoes face up; Chula: The Game
stopped Data"), and the label and the Resolve play with `hooksDone`, so the hooks do not act twice.
The bot's search still plays the hooks in `playPileStack`, but it does not foresee the player's 3.g
rows. The cost check runs on the table only for the bot, so a game by hand has no 3.g.

The pending action of a dilemma is the next action of its list after the progress (#2076,
`pendingDilemmaActionOf`), derived and never stored. It gives an `aboutTo` event at step
`'dilemma.action'` (`aboutToEventOf`), a kind of its own, so no `stopped` or `killed` subscriber
hears an action that has not happened. Its rows are the "When … is about to be …" ones, and their
offers (`aboutToTriggersOf`) stand at the dilemma's entry in progress, or at the flip that revealed
it before its first action, with the action's index (`TriggerTarget.action`). They go through the
response window, so a prevent comes first: "In the case of dilemmas, "prevent" response actions can
be taken before or after any action of the dilemma" (Glossary › actions › Response actions, p. 15).
A press also stops before an answered action, and the preview then names it, "Next: stops Data";
when the answered action is the first of the press, a press applies it and so declines the response.
Using a prevent pays its cost, which nothing refunds, and records the action in
`RevealSnapshot.preventedActions`. The re-play leaves its personnel untouched
(`PlayContext.prevented`): the verb records the action with no personnel, so the list keeps its
place, and returns false, the effect not performed completely. The rest of the dilemma goes on.
After a used prevent the action opens no other response. Between actions the use nests in the
dilemma's entry, as a "While" use does; before the first action it keeps its own entry.

The pending overcome stops a press too (#2170, part C of #2087). "4. Overcoming Dilemmas a. After all
dilemma actions are processed, if the Active Player has not been instructed to place it somewhere, it is
overcome." (Glossary › attempting missions, p. 16). The "When … about to be overcome" rows wait for an
`aboutToOvercome` event at their own step, `'dilemma.aboutToOvercome'`, just before `'dilemma.overcome'`,
so no "when overcome" row hears an overcome that has not happened (`aboutToOvercomeEventOf`). In a bot
game it holds while the next action of the Resolve is its `overcome` (`pendingOvercomeIndexOf`); an
overcome over the spend, with the rest of the stack, gives none. Its offers (`aboutToOvercomeTriggersOf`)
stand at the address of the "about to" offers, with the overcome's index, and the press stops before
the overcome while one stands: "Next: overcome; it goes under Bilana System". Pressing declines it. In a
solo game the player moves dilemmas by hand, so the offer stands on the face-up dilemma the attempt
faces, at the flip that revealed it, until the player moves it.

The Trial Never Ended's use is a replacement, not a prevent: its `exchange` step (#2302) puts the
faced dilemma on top of the dilemma pile, face down, and the top card of the pile beneath the attempted
mission, where it is overcome (`how: 'exchanged'`, from the use's `triggerUsed` entry). The faced dilemma
gives no `dilemmaOvercome`, and the new one gets no offer of its own. In a bot game the table's dilemma
pile is the bot's, and the use resolves the reveal snapshot, so the faced dilemma's Resolve ends there,
with the actions after its overcome (Tragic Turn's) not played. With an empty pile the step has no effect.
`?fixture=attempt-trial` deals the solo attempt with the card in the core.

Two more "about to" steps answer a move of cards outside an attempt (#2439). The counter draw, "You may pay
one counter to draw a card." (Play and Draw Cards, p. 8), is held while a `'cards.aboutToDraw'` row
listens (Cardassian Protectorate in the core): the counter is spent in a `draw` entry with `held`, no card
moves (`TableState.heldDraw`), and the entry gives `aboutToDrawCard` in place of `drew`, so its offers
stand at that entry. A use replaces the draw and clears the hold; a Skip that leaves no offer completes
the draw at no second charge, in an entry of its own. While an offer stands a draw does nothing; once
none does, a tap of the draw deck completes a held draw. A free draw is never held. The take of the
verb take from the discard pile into the hand reads the prevents of `'cards.aboutToTake'`
(`aboutToTakePreventsOf`, Emanations) before it moves its picks, as the take runs inside an effect,
where no offer stands: a prevented card goes to the bottom of the draw deck, unrevealed, and the
record's `prevented` names it and the card that prevented it, read back as `placed`. Such a prevent
has no Skip. `?fixture=replacements` deals the piles table with both events in the core.

A dilemma that has the player choose, as Command Decisions does, has a pending action only once the
choice is on the table (#2077). When an "about to" response would answer the action the selection
feeds, the press records the selection on the snapshot (`RevealSnapshot.chosen`), applies no action,
and its preview reads "Next: chooses Data"; the log reads "Resolved Command Decisions: chose Data".
The Resolve then plays with that choice in place of the selection.

A prevent sends a choose-or-else dilemma to its "if you cannot" branch (`chooseOrElse`): "if the
first effect is not performed completely, you must perform the second. … If you choose Relam to be
stopped by Command Decisions, then use his text to prevent that, you have not completely performed
the first effect, and must then randomly select a personnel to be killed" ("2. Execute Orders" ›
"Facing Dilemmas", p. 12). The reveal never rolled the branch's random select, so the page rolls it
before it dispatches the prevent (`withShuffleOrders`, `branchPicksOf`). The `useTrigger` action
carries the kept roll with the new picks after it, and the prevent writes them to the snapshot's
`picks`, so the preview, the press and a reload select the same personnel, and an undo of the
prevent restores the old picks. The bot's side never prevents: "Only an action by the player facing
the dilemma will trigger this text" (p. 12).

When a dilemma has the player choose personnel, the player's selection in the attempting row is the
choice, and the bot's own pick never shows. A dilemma that changes how the personnel are read for
the rest of the attempt keeps the change on the attempt, and each reveal snapshot keeps the changes
as they stood when its card turned face up, so a later card reads them and the card that set them
does not count them twice.

A player starts a bot game in Load deck's step 2: Play against the bot lists the bot's piles
(`bot-pile-<id>`), Chula first, then each beginner and visible Championship deck whose dilemmas the
registry covers (`botPileChoices` in `src/lib/dilemmaBot/botPiles.ts`). A chosen deck's dilemmas, less
the ignored titles, become the bot's pile, and `TableState.botPile` keeps its id, its name and the
affiliations of its personnel, which reach the attempt. A bot game with no `botPile` plays the Chula
pile. A `botDeck` trigger row (its definition in `src/lib/cards/en.ts`) is a card of the bot's deck that the
bot uses and the player is never offered: Unexpected Difficulties lets the bot, at Start,
with 4 or more drawn and a search answer of `'cannot-fail'` (the row's `botPolicy`), put the drawn
dilemmas on the bottom of its pile and draw as many again (`botRedraws` in `useBotAttemptStart.ts`).
Its row's `limit` is `ONCE_PER_GAME`, a `per: 'game'` use limit (#2113): the count runs over the whole
effective log, with no turn filter, so an undo of the attempt gives the use back. The `botAttempt`
entry records the use as its `trigger`, the row's title and its index among the card's `botDeck`
rows (`AbilityKey` `botDeck`); an entry from before #2113 with `redrew` counts as one use of the row
on `dilemmasDrawn`. The page reads the usable row from the log (`botRedrawUseOf` in `game/pending.ts`),
and `gameReducer` refuses a second redraw. A save's `botUsedUnexpectedDifficulties` and its boolean
pile flag from before #1906 are migrations on load.
