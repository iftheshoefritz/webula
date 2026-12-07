# Ubiquitous language

This file maps the words of the *Star Trek* CCG Second Edition Rulebook (version 4,
April 2015, <https://www.trekcc.org/op/rulebook.pdf>) to the identifiers in this
codebase.

The rulebook's text is in [`docs/rulebook/`](rulebook/README.md) (#1939), one file
per section, and the Glossary with one heading per entry. Read the rule there, not
from memory, and when a model or a question depends on a rule, cite its section and
page with a quote, for example: Rulebook v4, "2. Execute Orders" › "Facing
Dilemmas", p. 11 ([07-execute-orders.md](rulebook/07-execute-orders.md)).

Use it for two reasons:

1. To name a new thing with the word the rulebook already uses.
2. To find where the code uses a different word, and why.

Rules for this codebase:

- Use one word for one meaning. The tables below give the word.
- When a game term has a code name, use the code name in code and the game term
  in prose, in a comment, and in a UI label.
- When you add a game concept the code does not model yet, add a row here.

## 1. Card types

The rulebook lists seven card types. The data file `public/cards_with_processed_columns.txt`
holds them in the `Type` column. `useDataFetching` lowercases every value, so all
comparisons in the code are lowercase.

| Rulebook term | Code | Where |
|---|---|---|
| personnel | `'personnel'` | `card.type` |
| ship | `'ship'` | `card.type` |
| equipment | `'equipment'` | `card.type` |
| event | `'event'` | `card.type` |
| interrupt | `'interrupt'` | `card.type` |
| mission | `'mission'` | `card.type`, `cardPileFor` |
| dilemma | `'dilemma'` | `card.type` |

## 2. Card fields

| Rulebook term | Code | Note |
|---|---|---|
| card title | — | See "card title and subtitle" below. |
| subtitle | — | See "card title and subtitle" below. |
| cost | `cost` | A numeric field. A card with no printed cost counts as cost zero. |
| affiliation | `affiliation` | The rulebook shows an affiliation by an icon. The data holds the word. |
| species | `species` | The rulebook shows a species by the word, never by an icon. |
| skills | `skills` | One string of skill names. |
| keywords | `keywords` | `useDataFetching` changes `U.S.S.` to `uss` and `I.K.S.` to `iks`. |
| game text | `gametext` | Search abbreviation `t:`. |
| attributes (personnel) | `integrity`, `cunning`, `strength` | Numeric fields. |
| attributes (ship) | `range`, `weapons`, `shields` | Numeric fields. |
| staffing requirements | `staff` | Command and staff icons. |
| other icons | `icons` | Era icons and series icons. |
| class (ship) | `class` | `SHIP_CLASSES` in `src/lib/missionRequirements.ts`. |
| mission type | `missiontype` | `'h'` headquarters, `'p'` planet, `'s'` space. |
| dilemma type | `dilemmatype` | dual, planet, or space. |
| dilemma requirement | `requirements` (the column `Requirements`); `dilemmaRequirementsOf` in `src/lib/dilemmaRequirements.ts` (#1978) | Glossary › dilemmas, p. 17: "A dilemma's requirements are any skills, attributes, or characteristics that appear in boldface in its game text." `gametext` has no bold, so `data/dilemma_requirements.tsv` holds each dilemma's bold runs and `copy_card_data.sh` carries them into the card data, joined by ` \| ` (`src/lib/dilemmaRequirementsRule.js`). A dilemma with no row reads as one with no runs, and `textRequiresSkill` then reads its whole text. |
| quadrant | `quadrant` | Alpha, Beta, Delta, Gamma, Mirror. |
| span | `span` | The move cost of a mission. |
| span total | `moveSpanTotal` in `src/app/decks/practice/shipRange.ts` | The range a move between two missions uses (#1635): the two printed spans, plus 2 between two quadrants (`QUADRANT_SPAN`) unless a card waives it, less 2 when the two missions share a "Region: X" keyword (`REGION_SPAN`, `shareRegion`, #1941; Rulebook v4, "Order – Move a Ship", p. 10), never below 0. `TableState.rangeUsed` adds it up per ship. |
| Range on the table | `shipRangeOnTable` in `shipRange.ts` | A ship's printed Range plus what the card text in play gives it (#1635), read at each move. The log's "left" and the ship's "used/Range" pill read it. |
| range and span models | the modifier rows of the card definitions (`src/lib/cards/`, #2000) whose quantity is `range`, `span` or `quadrantWaiver`; `RANGE_SPAN_REGISTRY` in `src/app/decks/practice/rangeModels.ts`, their titles | One or more rows per card whose text changes a ship's Range or a span total, by the title less its version suffix (`cardTitleOf`, `src/lib/cardTitle.ts`). The hooks of `RangeSpanModel` were replaced by rows in #1887; `RANGE_SPAN_REGISTRY` is a read-only index of their titles. |
| static modifier (not a rulebook term) | `ModifierRow` in `src/lib/modifiers/model.ts`, `MODIFIER_ROWS` in `src/lib/modifiers/index.ts` (#1887) | One card text that changes a quantity while its card is in play, as plain data: `title`, `source` (the place the card must stand), `target` (relative to the source), `changes` (each quantity with its change), an optional `condition` of the table view (`Condition`), and `scope`. Rows live in the `defineCard` block of their card, in `src/lib/cards/` (#2000), built with `src/lib/modifiers/builders.ts`. One evaluator per quantity reads them: `attributeOf` and `rangeOf` sum the changes and floor the total at 0, `spanOf` applies the waiver, the reductions, the floor and the set values in that order. `eachTitleOnce` counts a title once for a target: the cost rows of a mission and of a personnel set it (#1888). The cost rows (#1888) live on their cost model, `CostModel.rows` (`withRows` and the builders `own`, `ownWhen`, `inCore`, `atMission`, `byPersonnel`, `onLimit` and `nextPlay` of `src/lib/costModels/rows.ts`), gathered in registry order as `COST_ROWS`, and carry the `label` their suggestions show; their condition is read over `costFactsSource`. One evaluator reads them: `rowCost` for a cost, `rowLimit` for the counters. |
| trigger ("When …", "Whenever …"; an interrupt's response) | `TriggerRow` in `src/lib/triggers/model.ts`, `TRIGGER_ROWS` in `src/lib/triggers/index.ts`, its rows in the card definitions (`src/lib/cards/`, #1999); `GameEvent`, `gameEventsOf` in `gameEvents.ts`; `pendingTriggersOf` in `triggers.ts` (#1903) | A card text that waits for a game event, as plain data: `title`, `text`, `event` (a `GameEvent` kind and a filter), `source` (the place the card must be: `core`, `missionCard`, `mission`, `table`, `hand`, `self`, `botDeck`), `condition`, `may`, `useCost`, a use `limit` (`UseLimit`, #1834) and effect steps. An offer is derived from the last action entry of the log and never stored, addressed by `TriggerTarget`. The table never forces one. Only a dilemma Resolve's `kill` is a kill. |
| a ship moves ("When your ship moves to …"; Order – Move a Ship, p. 10) | the `GameEvent` `shipMoved` at the step `ship.moved`, `shipMovedEvents` in `gameEvents.ts`; the filters of `src/lib/triggers/titles/move.ts` (#2153) | A ship's move between two missions by the order, after it is at its destination: the ship, and each end's slot, quadrant and whether it is a headquarters. A ship row move outside the orders segment is a fix of the table and gives none. |
| response window; pass ("The opportunity to take response actions ends when all players pass consecutively") | `responseWindowOf` and `ResponseStage` in `src/app/decks/practice/responseWindow.ts`, `responseOfRow` in `src/lib/triggers/index.ts`, `triggerWindowOf` in `triggers.ts`, the action `passTriggers` and the entry `triggersPassed` (#2006) | Glossary › actions › Response actions, p. 15: the offers of an event, by stage, cost modifiers, prevents, mandatory, then optional with Pass. A used prevent ends the other offers of its event. |
| ability used during an attempt ("While this personnel is attempting a mission, you may …"); "until the end of this mission attempt"; "at the end of this turn" | `AttemptAbility` in `src/lib/attemptAbilities/index.ts`, its rows in the card definitions (#1999), `attemptAbilitiesOf` in `attemptAbilities.ts`; `TimedChange` (`Attempt.timed`); the delayed trigger row beside the ability in its card's definition (`killedAtEndOfTurn` of `src/lib/triggers/titles/delayed.ts`, `afterAbility`) (#1835) | An ability the attempt strip offers while its card is an unstopped personnel of the attempting group. Its change of numbers lasts until the attempt ends (`Attempt.timed`), or, in the facing-dilemma window, until its dilemma is no longer faced; its "killed at the end of this turn" is a delayed trigger, offered when the next turn starts, set up by the use's `attemptAbilityUsed` entry. |
| about to draw dilemmas ("When … about to draw dilemmas") | the step `attempt.aboutToDrawDilemmas` (`TIMING_EVENTS`), the event `aboutToDrawDilemmas`, `aboutToDrawEventOf` in `gameEvents.ts`, `aboutToDrawTriggersOf` in `triggers.ts` (#2151) | Glossary › attempting missions, p. 16, step 2.a: "When . . . about to draw dilemmas" triggers process, before the opponent draws (2.b) "equal to the number announced (plus or minus any modifiers, minimum 0)". It stands while the attempt is in the choice with nothing drawn; a bot draw waits for it (`botDrawDilemmas`). |
| facing a dilemma ("While your personnel is facing a dilemma, you may …"); "until the end of that dilemma" | `window: 'facingDilemma'` and `source: 'core'` on `AttemptAbility`; `facedDilemmaOf` and `pruneDilemmaTimed` in `tableReducer.ts`; `TimedChange.untilDilemma` (#1956) | Glossary › "attempting missions", p. 17, step 3h: "(When/While) . . . (face/facing) . . . dilemma" triggers "may be used at any time until the end of step 4.a"; Glossary › "dilemmas", p. 17: a dilemma placed elsewhere "is no longer being faced". The faced dilemma is the face-up top card of the stack in `'face'`, in a bot game until its reveal is resolved. A change keyed to it ends when it leaves that place, and does not come back if the card returns. |
| source place of a modifier (not a rulebook term) | `SourcePlace` | Where the row's card stands: `self` (the card is its own target: a personnel in an away team or a crew, a ship on a ship row, or for its Range a ship anywhere), `group`, `aboard`, `placedOnShip`, `shipRow`, `missionCard` (placed on a mission card), `mission`, `core`, `commanded` (an unstopped personnel in an away team or a crew), `moveMission`, `moveShip` and `attempt` (no card: an earlier dilemma of the attempt, #1889, which no evaluator reads). A span row (#2154) stands at `moveMission`, `moveShip`, `aboard` (an unstopped personnel aboard the moving ship), `mission` (the mission card of one of the player's slots) or `core`, with the target `move`; its `MoveContext` holds the `TableView` from before the move. At every card place of the range, attribute and skill evaluators (`self`, `group`, `aboard`, `shipRow`, `commanded`) a stopped personnel or ship has no row (#1942, Glossary › "stopped", p. 20); an equipment never stops, so its rows always apply. For a cost row (#1888) `played` (the card being played, for its own cost), `core` (its title in the core), `mission` (the mission card of one of the player's slots, asked with its slot) and `unstopped` (an unstopped personnel of an away team or a crew, never the brig). The target of each is a `TargetRelation`: `self`, `group`, `crew`, `itsShip`, `shipsOnRows`, `any`, `move`, `play` (the played card), `turnLimit` (the counters of the turn), `attempting` (every attempting personnel, #1889) or `card` (the one card of `targetId`, #1889). `rowsByTitle` refuses a row whose pair no evaluator of its quantity reads, a discount of the next play out of its scope, and a cost row of a mission or a personnel that does not count each title once. |
| quantity of a modifier (not a rulebook term) | `Quantity` | `integrity`, `cunning`, `strength` (a personnel's attributes), `range`, `weapons`, `shields` (a ship's attributes), `span` (the span total of a move) and `quadrantWaiver` (the 2 a move adds between two quadrants), `cost` (the cost of a play: "is cost −1", #1888) and `counterLimit` (the counters the player may spend this turn: "spend an additional counter", a grant, or "cannot spend more than seven counters", a cap, #1888). |
| "To play this …, you must …", "cannot attempt", "may (and must) play to", "cannot spend counters" (a permission, not a rulebook term) | `PermissionQuantity`, `Permission` in `src/lib/modifiers/model.ts` (#1915) | A modifier row whose change is `allow` or `forbid` an action, with a `condition`: `play` (the played card's own requirement, source `played`, target `play`), `playPlace` (where the played card may go, `played` to `play`), `attempt` (a ship's crew, `shipRow` to `crew`, or every attempt, `core` to `attempting`) and `spendToDraw` (a core card, `core` to `turnLimit`). A forbid row means the action breaks the rule unless the condition holds. A permission has no number and is in no amount's sum. `rowsByTitle` refuses one at a place no check reads, and one that neither allows nor forbids. The rows (#1916, `titles/permissions.ts`): a `play` forbid row for each "To play this …, you must command …" (one helper, `mustCommandPersonnel`, over a count and the icons, "[Pa][Kli]" an icon and an affiliation; Delta Flyer Rebuilt's four space missions; a negated condition, `commandsNone`, with words of its own; `commandsCardTitled` for {To Rule in Hell}; a Thief), and Rule of Acquisition #6's `spendToDraw`. `forbiddenBy` lists the rows a card breaks. The rows of #1917: Anij, Artim and Sojef's `playPlace` forbid row, whose `playTo` names the mission it may (and must) play to; Delta Flyer Innovative Vessel's `attempt` row of `shipRow` to `crew`; and They're Still Coming Through!'s of `core` to `attempting`, with `minAttempting` 6. A row's `words` give the warning when no condition does. |
| play requirement warning, spend-to-draw warning, play place warning, attempt warning (not rulebook terms) | `RuleWarning` of `rule: 'playRequirement'`, `'spendToDraw'`, `'playPlace'` and `'attempt'` in `playRules.ts` (#1916, #1917; `attemptWarningsOf` in `attemptRules.ts`) | The warning of a play whose card's `play` row fails on the table before the move, and of a charged draw from the draw deck while a core card forbids a spend of counters to draw (`drawWarningsOf`): its title and the words of the failed condition, "Particle 010: you must command three [Bor] personnel". A play place warning is a play that lands at another slot than its `playTo` mission; an attempt warning an attempt a row forbids, stamped on `startAttempt` and `botAttempt`. Shown only with "Check uniqueness and limits" on. |
| ongoing group, primitive (not rulebook terms) | `OngoingGroup`, `ongoingGroupOf`, `ONGOING_PRIMITIVES` in `src/lib/modelCoverage.ts` (#1915) | The group of a sentence of an `ongoing` clause of the model backlog, and what would model it: a play requirement, a play place, an attempt restriction or a counter spend (a permission; Code of the Ushaan's cap is a counter-limit cap), a reminder (nothing), an attribute change (an attribute row), and what the table lacks: a gain, an opponent, command, stop immunity, an engagement, a play cost, a fragment (the clause before) or unclassified. |
| while (a card is in play) | `Scope` `'whileInPlay'` | The scope of every static modifier: the row applies while its card stands in its source place. The rulebook's "while" also opens a condition ("While you command a Maneuver event"), which is the row's `condition` or its change. `'nextPlay'` (#1888) is the scope of "the next … you play this turn": a discount the card's own play leaves, its label, its counters and the test of the play it discounts, which `pendingDiscountsOf` reads from the log. `'thisAttempt'` (#1889) is the scope of an attempt, in the row below. |
| until the end of the attempt, for the rest of the attempt | `Scope` `'thisAttempt'`, `attemptRowsOf` and `attemptModifiersOf` in `src/lib/modifiers/attempt.ts` (#1889) | The scope of the bot's attempt modifiers as rows: the bonus (`attrBonus`) of `PileModifiers` is one row of the source `attempt` and the target `attempting`, every attempting personnel, and each loss (`attrLoss`) one row of the target `card`, its `targetId`, each changing Integrity, Cunning and Strength. The rows carry one fixed title, `ATTEMPT_ROW_TITLE`, since `PileModifiers` keeps no dilemma. The save keeps `PileModifiers`; the rows are converted for the text (`modifierParts`), never stored, never in `MODIFIER_ROWS`, and never evaluated by `attributeOf`: the bot's play applies them. |
| is attributes +1 | `each(PERSONNEL_QUANTITIES, 1)` (`attributes` in `titles/attributes.ts`), or for a ship `range`, `weapons` and `shields` (`shipAttributes` in `titles/ships.ts`) | "Attributes" names every attribute of the card: a personnel's Integrity, Cunning and Strength, a ship's Range, Weapons and Shields. One sentence is one row with one shared change under each quantity. |
| is Range +2 | the `range` change of a row | A change of the `range` quantity, read by `rangeOf`. |
| Weapons +1 for each … (limit +3) | a change that counts and caps, `Math.min(3, …)` | The count is read from the table view at each read, so the value follows the table. |
| do not add 2 to the span total | the `quadrantWaiver` change of a row | Read only for a move between two missions of different quadrants, from either mission (`moveMission`), the ship (`moveShip`) or the core. |
| the Range required becomes | the `span` change `{ set }` of a row | Shadows of the Night: applied last, after the reductions (`{ reduce }`) and the floor at 0. |
| points | `points` | The score of a mission. |
| unique | `unique` | `'y'` or `'n'`. The rulebook marks a unique card with a dot before the title. |
| in play | `inPlay` of `src/lib/tableView.ts` (#1877), and `inPlayCards` in `src/app/decks/practice/playRules.ts`, its instances | The player's cards the rules count as in play (#1821): the away teams, the ship rows, the crews, the core, and the cards placed on a mission card, a ship or a core card. A card placed on a core card from the hand, a pile, the brig, the stack, the resolving zone or under a mission is not in play (`CardInstance.notInPlay`, #1943): rulebook "In Play/Not In Play", p. 8, "Cards placed directly from one of these locations on an event, dilemma or in a brig are not in play unless specifically specified"; one from an away team, a crew, a ship row or the core stays in play and commanded (Glossary, "play and place", p. 18). Not the hand, the draw deck, the discard pile, the dilemma pile, hand and stack, the cards under a mission, the resolving zone, nor the brig: the brig holds the opponent's personnel, and the table does not model whose card is whose, a known gap. |
| persona | `titleKey` in `playRules.ts`: the card data's `title`, the `Title` column from `data/card_titles.tsv` (#1971) | The cards of one card title are one card for uniqueness and the limits (#1821, #1944), whatever their subtitles: rulebook "Uniqueness", p. 13, "Two cards represent the same thing if they have the same card title, even if their subtitles are different." "Data" and "Data *VP" conflict, and so do "Julian Bashir Medical Staffer" and "Julian Bashir Rebel Captain". The rule crosses card types: Keevan the equipment and the Keevan personnel conflict. A row without `title`, of a game saved before #1971, falls back to `cardTitleOf` of `cardDisplayName`. |
| limit one per mission, limit one per ship | `limitsOnePerMission`, `limitsOnePerShip`, `ruleWarningsOf` in `playRules.ts` | A card whose text says "(limit one per mission)" or "(limit one per ship)" (#1821): a second card of its title on the same mission card or ship breaks it. The table warns (`RuleWarning`, `RecordMove.warnings`) and never refuses the move. |
| name a card | `CardInstance.named`, `setNamed`, the `nameCard` step, `RecordMove.named` | The title a card on the table named (#1789, #2024): a `nameCard` step of its play or its order sets it, and the play's effect record keeps it, so one undo takes back the play and the name. Self-Replicating Roadblock names a dilemma or an event (`NameCardOf` `dilemmaOrEvent`) when it is played on a mission card. A rename from the card's badge is a `cardNamed` entry; `RecordMove.named` is read only from a save from before #2114. A move of the card clears the name. |
| playtest set (not a rulebook term) | `set` of a playtest row, `PlaytestSetInfo`, `playtestSetKey` | A group of playtest cards in testing, named by the `Set` column of its upload, such as a set and its version letter (#1644). Its key, and the `set` of its rows, is the name lowercased. Only a playtester sees one. A playtest card of any set has a `CollectorsInfo` that starts with `PT-` (`isPlaytestCard`). |

A numeric field is a field that a search filters by a number or a range of numbers,
such as `cost:2` or `range:3-5`. `numericColumns` and `numericAbbreviations` in
`src/lib/constants.ts` list them. The code calls this class "numeric" and never
"range", because `range` is one of its fields: the ship attribute, the move distance of
a ship (#855). The `ranges:` option passed to `search-query-parser` keeps its name,
because that key belongs to the library.

### Card title and subtitle

The rulebook keeps these apart. Rule "naming cards": you name a card by its title
only, and two cards with the same title are the same card, even when the subtitles
differ.

The LackeyCCG export does not keep them apart. The `Name` column holds the title and the
subtitle as one string, for example `Seven of Nine Part of the Greater Whole`. The
code carries this string in two fields:

- `name` — the lowercase form, used for a search.
- `originalName` — the form with the original letter case, used for a display and
  for the LackeyCCG export format.

To show a card's name, call `cardDisplayName` in `src/lib/cardCount.ts`. It returns
`originalName` with any version suffix removed, or `name` when a row has no
`originalName`.

The card data's `Title` and `Subtitle` columns hold them apart (#1971), and the code
carries them in four fields:

- `title`, `subtitle` — the lowercase forms, for a match or a search.
- `originalTitle`, `originalSubtitle` — the printed case, beside `originalName`.

`data/card_titles.tsv` is the one source of the split: one row per card, keyed by
`CollectorsInfo` and `Name` as the card data writes them, with its `Title` and
`Subtitle`. Joined by one space they give back `Name` less its version suffix. A
mission's title is its location and its subtitle the activity or goal, so two
missions can be the same location (`Olmerak System`, `Captive Pursuit`). A dilemma,
an event, an interrupt and an equipment have no subtitle, and some personnel and ships
have none either. A title that starts with another is a different card: `Odo` and
`Odo Founder`. The rows are hand-checked: to fix a split, edit its row.

`scripts/split_columns.js` joins the file into the card data and adds a row by rule
for a card the file lacks (`cardTitleByRule` in `src/lib/cardTitleRule.js`): a
personnel, a ship or a mission takes the longest known title that its name starts
with, ending at a space or at the name's end, and the rest of the name less its
version suffix as the subtitle; every other card, and one that matches no title, its
name less its version suffix and no subtitle. A playtest card is split by the same
rule. The Hall of Fame column matches `public/hof_retired.txt` by these columns: a
line "Title, Subtitle" names one card, a line with no comma every card of that title.

### Version

A suffix at the end of a name, such as `*VP`, `*A`, a bare `*`, `(R2)` or `(Promo)`,
marks a reprint with other art. The suffixes are those of `VERSION_SUFFIX` in
`src/lib/cardTitleRule.js`, and they may stack (`**VP`, `*(Promo)`). These are not
rulebook terms. `stripVersionSuffix` in `src/lib/cardCount.ts` removes them all, through
`nameLessVersion`. A **version** is one of the printed rows of a name that differ only by it.
A Lackey import of a version the data lacks loads another version of the same name, the
one with no suffix first (#1994).

`getCardCounts` reports two numbers, and the search label reads them as
"N titles, M cards" (#1976):

- **title** — one game identity: distinct `title`, with the versions and the
  subtitles collapsed. Building a Deck, p. 13: "You may use no more than three copies
  of each card title (ignoring subtitles)." Two personas of one title, and two
  missions at one location, are one title. A row without `title` counts by its name
  less the suffix.
- **card** — one printed row of the data file.

The search fields `title:` (`ti:`) and `subtitle:` (`sub:`) match the two fields;
`name:` (`n:`) and a free-text search match the whole name.

A card identity in a deck is the `CollectorsInfo` value, not the name.

## 3. Deck structure

The rulebook and the deck builder disagree about the word "deck".

- The rulebook: a **deck** is the draw deck of at least 35 cards. The five
  **missions** and the **dilemma pile** of at least 20 dilemmas are separate.
- The code: the `DeckList` type in `src/types/index.ts` is the whole saved object. It
  holds the missions, the dilemmas and the draw cards together. The name is not
  `Deck`, so the word "deck" keeps its rulebook meaning (#836).

`cardPileFor` in `src/app/decks/deckBuilderUtils.ts` splits a `DeckList` into three
piles, named by `DeckPile`:

| `DeckPile` | Holds | Rulebook term |
|---|---|---|
| `'mission'` | mission cards | the five missions |
| `'dilemmaPile'` | dilemma cards | the dilemma pile |
| `'drawDeck'` | every other type | the deck |

`extractDrawDeck` returns the draw deck of a `DeckList`, one entry per copy, and
`extractMissions` and `extractDilemmas` return the other two piles (#863).

The values match the practice table zones `'dilemmaPile'` and `'drawDeck'` (#837).
A deck saved before #837 holds `pile: 'dilemma'` and `pile: 'draw'` on its rows.
`withCurrentPiles` computes each pile again from the card type when the deck loads, so
the old values are never read.

The deck builder UI shows the three tabs as "Missions", "Dilemmas" and "Draw".

A **Championship deck** is a deck that a player played at a trekcc.org championship event,
such as the 2026 World Championship. It is not a rulebook term. The code calls the concept
`ChampionshipDeck` (`src/lib/championshipDecks.ts`), the files live in the top-level
`championship-decks/` folder, served by `/api/championship-decks` (#1327), and the deck picker
lists them in a read-only folder, "Championship decks". A user without early access sees only
the decks with `authorizedUse`. The id of such a deck is `championship:<file name>`. A deck report
saved before #1326 holds the old prefix, `tournament:`, and both prefixes resolve to the
same file. The `tournamentId` field of `index.json` keeps trekcc.org's word: it is trekcc's
ID of the event.

A **Beginner Deck** is one of the starter decks of trekcc.org by Lucas Thompson. It is not a
rulebook term. The code calls the concept `BeginnerDeck` (`src/lib/beginnerDecks.ts`), the
files live in `public/beginner-decks/`, and the deck picker lists them flat in a read-only
folder, "Beginner decks" (#1323). The id of such a deck is `beginner:<file name>`. The
Championship decks and the Beginner Decks together are the **public decks**
(`src/lib/publicDecks.ts`).

Deck building limits from the rulebook, for a check you may add later: five
missions, at least two of them not headquarters; at least 20 dilemmas; at least
35 deck cards; at most three copies of one card title.

## 4. The practice table

`/decks/practice` is a play area for one player. `Zone` in
`src/app/decks/practice/tableReducer.ts` names its flat zones.

| Rulebook term | `Zone` | Note |
|---|---|---|
| deck (the draw deck) | `'drawDeck'` | The label on the table is "Draw deck". |
| hand | `'hand'` | The closed (or collapsed) hand is a small face-up fan on top of the bottom row, and the open hand is the arc (`CardHand`, `handArc.ts`, #1489). A new game deals no hand (#1115): before the first turn the turn controls show "Draw 7" (#1736, `drawOpeningHand`, `TableState.openingHand`), one free draw of up to 7 cards logged as one entry, and the player may draw by hand instead, at the usual charge. The rulebook's opening hand of seven is offered, not enforced; its hand limit of seven is the discard segment (#1605). See [section 7](#7-names-kept-and-why). |
| discard pile | `'discard'` | |
| core | `'core'` | The rulebook puts events here. The zone takes any card type. |
| an event played and resolving (the rulebook has no zone for it) | `TableState.resolving`, the zone `'resolving'`, `resolvesOnPlay` in `src/lib/playCost.ts`, the log text "Resolved <card>, and it went to the discard pile" (#1727) | The rulebook plays an event, its text resolves, and an event with no "Plays in …" or "Plays on …" clause ends "Destroy this event", so it goes to the discard pile. The table holds that one event between the play and the discard pile: one card or `null`, never a list. A `move` into it is refused while it holds a card, and `advanceSegment` and `nextTurn` wait until it is empty. `resolvesOnPlay` names the events that resolve at once: an event with no such clause; never an interrupt. Not the bot's dilemma Resolve (`resolveDilemma`), a different thing. |
| brig | `'brig'` | The rulebook holds captives here. The highlight accepts personnel. It is the player's own brig. |
| the opponent's brig (the bot's brig) | `'botBrig'` | Where a dilemma of the bot places the player's personnel as captives (#1580). A hidden zone: nothing on the table draws it, it has no `data-zone` and is no drop target. A `move` into it clears `stopped`, and the log names it "the bot's brig". The save, undo and redo cover it, and a new game leaves it empty. |
| resolve a dilemma (the bot's revealed dilemma) | `Attempt.revealSnapshot`, `RevealSnapshot`, the `resolveDilemma` action, `ResolveOp`, the log kind `dilemmaResolved` (#1587) | In a bot game's `'face'`, the `flip` that adds a stack card to `botRevealed` records the attempting personnel, with their stopped flags, as the reveal snapshot. `resolveDilemma` applies the dilemma's effects to the cards still in the attempting row, in order (`stop`, `kill`, `remove`, `brig`, `holdInCore`, `returnToHand`), once per revealed card, and marks the snapshot `resolved`. The log reads "Resolved <dilemma>: killed X, stopped Y", or "no effect". On the page (#1589), `botResolveOf` gives the preview, `dilemma-resolve-preview`, and the **Resolve** button, `dilemma-resolve`, whose press rolls the random picks and dispatches the `resolveDilemma`. Where the player chooses personnel (#1593), the row selection is the choice (`PlayContext.chooses`, `PileResolveInput.selected`): the personnel already handled by hand count first, and until the choice is made the Resolve is `pending`, its preview the task ("Choose 1 personnel to be stopped") and its button disabled. The model's own pick is never shown. A dilemma that changes how the personnel are read for the rest of the attempt (abilities off, blocked skills, first skill off, attribute changes, Overwhelmed, changed requirements) leaves `Attempt.modifiers` (#1597, `PileModifiers`, `PlayModifiers` by personnel index in the play): `resolveDilemma` carries the whole modifiers after the dilemma, each reveal snapshot keeps the attempt's modifiers as the card turned face up, and the label and the Resolve of a later card start their play from them (`PileAttempt.modifiers`). The bonus and the losses convert to `thisAttempt` rows (#1889, `attemptRowsOf`), which the text reads. The preview and the log name what a Resolve adds, "first skill off for the rest of the attempt" (#1598, `modifiersClause`), and the attempt strip shows the active ones, `attempt-modifiers` (`modifiersText`). The Resolve then moves the dilemma where it goes (#1599): its destination, `PileDestination` (`'under'` or a `DilemmaPlacement`: `core`, `placedOn`, `pileBottom`, `pileTop`), and the `move` of the action. A fetch puts a card on top of the stack (`fetchedId`, #1600), an `endStack` returns the rest of the stack to the pile (`restToPile`), and with no one left the strip points to Done (`attempt-done-prompt`). |
| dilemma pile | `'dilemmaPile'` | A dilemma not chosen for a stack goes to the bottom face up. A `drawCard` that reaches a face-up dilemma on top first shuffles the whole pile face down, as the rulebook says (`drawReshuffles`, #1283), and the draw's log entry names the shuffle. A face-up card lower in the pile does not trigger it. |
| dilemma stack | `'dilemmaStack'` | The stack for one mission attempt. Index 0 is revealed first. During the dilemma choice its ends read "First" and "Last" (`DILEMMA_STACK_CHOICE_END_LABELS`, #1204, #1266), and a drop on the face-up row puts a dilemma between two cards. A dilemma lands in it face up during the dilemma choice (`Attempt.phase === 'choose'`), and face down at every other time (`ZONE_FACE.dilemmaStack`, #1189). It exists only during an attempt, in the attempt layout (#1170): the mission row and the full table during an attempt show no stack, and a restored save with stack cards and no attempt sends them to the bottom of the dilemma pile, face down. |
| — | `'dilemmaHand'` | No rulebook term. A face-up working area for dilemmas. See [section 7](#7-names-kept-and-why). |

**Word "pile":** only one thing is a pile now. In `deckBuilderUtils.ts`, a "pile" is one
of the three deck-building categories (`DeckPile`), and the dilemma pile, the discard pile
and a mission's under-the-mission pile are piles of cards on the table. The `Zone` of the
draw deck is `'drawDeck'`, so no zone is named `'pile'` (#838), and the popup that lists
the cards of one place is the `CardListPanel`, not a "pile panel" (#856).

**The popup that lists cards:** `CardListPanel` shows the cards of one place, and
`PanelLocation` names that place. `PanelLocation` joins the `*Location` family above,
because its values are the kinds of place a card can sit in: a mission pile, the core, the
brig, a crew, a ship row, a flat zone, or the cards placed on a card. Its drop target id is
`card-list-panel-<location>`. The word is not "zone", because "zone" already names three
types with three meanings — `Zone`, `ZoneKind` and this one — and the `data-zone` attribute
and `scripts/practice_drag.sh` depend on it. The word "panel" is right, because
`DecklistPanel` uses it the same way and the two modals say Modal.

**Word "stack":** in this codebase, "stack" means the dilemma stack only. A hand
is "open" or "closed", never "stacked".

### Places that are not flat zones

| Rulebook term | Code | Note |
|---|---|---|
| the five missions in a row | `MissionSlot`, `MISSION_SLOTS = 5` | The row always has five slots, even for a deck with fewer missions. See [section 7](#7-names-kept-and-why). |
| a ship in line with a mission | `ShipRowLocation`, `zone: 'shipRow'` | Addressed by mission index. See [section 7](#7-names-kept-and-why). |
| aboard a ship | `CrewLocation`, `zone: 'crew'`, `CardInstance.crew` | Addressed by the ship's own id, so a ship move keeps its crew. |
| away team (personnel at a planet mission) | `MissionPileLocation`, pile `'awayTeam'`, `MissionSlot.awayTeam` | The pair of `crew`, the personnel aboard a ship. The drop target is the mission's bottom half, `mission-on-<index>`; `mission-pile-awayTeam-<index>` is the `data-testid` of the away team badge, which is not a drop target (#924) and shows only while the away team holds a card (#1565). The label is "Away team". **The code uses the one name at every mission type**, so it reads wrong at a headquarters mission and at a space mission, where the rulebook has no away team. The owner accepts this: the pile is the same place at every mission, and one name is clearer than three. |
| overcome dilemmas beneath the mission | `MissionPileLocation`, pile `'underMission'` | The UI label is "Under the mission". On the table, a drop on the top half of the mission card, `mission-under-<index>` (#871, #917), puts a dilemma here. During a dilemma drag the half reads "Under", and "Overcome" in the facing phase of the attempt layout (#1424). |
| play and place (a card placed on another card) | `PlacedOnLocation`, `CardInstance.placedOn`, `findPlacedOnTarget`, `placedOnTargets`, `targetId` | The code held the noun "host" for the card underneath. "Host" is not a rulebook word, so #840 removed it: every comment and label says "the card it is placed on", and no new noun took its place. The stack is one level deep. On the table, a drop on the bottom half of the mission card, `mission-on-<index>` (#871, #917), places a dilemma on the mission. During a dilemma drag the half reads "On", and "Place on" in the facing phase of the attempt layout (#1424). The badge strip of a mission splits its placed cards by type (#1081): the dilemmas count in a badge with the dual icon, and every other card in a badge with the event icon. Their panels are the `PanelLocation`s `'onDilemmas'` and `'onEvents'`, a filter of `placedOn` by `card.type` and not a zone of their own; a core or brig card keeps one panel, `'on'`. The mission card also shows the last 3 cards of each group as small art crops in a strip on its edge (#1099): the events on the left, the dilemmas on the right; the strips are not drop targets, a tap opens the group's panel, and they turn with a completed mission. |
| completed mission | `MissionSlot.completed`, action `setMissionCompleted`, a double-tap on the mission card and the focus button `mission-toggle-<i>` of `MissionRow` (#991, #1059) | A double-tap (two taps within `DOUBLE_TAP_MS`, 250 ms) toggles it. A completed mission shows its card darker and turned 90° clockwise inside its slot (#1060), and its card's label ends in ", completed". The focus button, visually hidden until it has keyboard focus, reads "Mark <name> complete" or "Mark <name> not complete". Completing a mission scores nothing automatically: the player changes the score by hand. |
| mission attempt | `TableState.attempt` (`Attempt`), actions `startAttempt` and `endAttempt`, `canAttempt` and `attemptDefaults` in `attempt.ts` (#1163) | One attempt at a time. It starts from the Attempt button of the away team panel at a planet mission or of the crew panel of a ship at a space mission, and holds the slot index, the attempting ship (`shipId`, space only) and the two numbers the player confirmed. The table enforces no rules after the start: the numbers stay frozen. The save carries it. Attempt done (`endAttempt`) moves every dilemma still in the dilemma stack under the attempted mission, face up, in stack order, and then ends the attempt, in one log entry (#1170). The attempt also holds its phase (`phase`) and the count of dilemmas drawn in the choice phase (`drawn`, #1189); a save from before #1189 restores in `'face'` with `drawn` 0. |
| draw and spend modifiers ("plus or minus any modifiers, minimum 0") | the effect steps `changeDraw` and `changeSpend` in `src/lib/effectSteps.ts`; `Attempt.draw`, `Attempt.spend` (#2099) | Glossary › attempting missions, 2.b, p. 16. A signed change of the dilemma draw or spend of the attempt in progress, never below 0. A mission's `onAttemptStart` ability lists them in its steps; a trigger row runs them like any automatic step. |
| the dilemma choice, and facing dilemmas | `Attempt.phase`, `'choose'` and `'face'` (`AttemptPhase`); actions `setAttemptPhase` and `drawCard` with `counted` (#1189) | The two phases of an attempt. A new attempt starts in `'choose'`. The choice-phase draw (`drawCard` from the dilemma pile to the dilemma hand with `counted: true`) adds 1 to `drawn` and never stops at N. Choose → face turns the stack face down and sends the dilemma hand to the bottom of the dilemma pile, face up, in hand order; face → choose turns the stack face up and moves no card. Each change of phase is one log entry. |
| the attempt layout, and the full table during an attempt | `AttemptLayout` (`AttemptLayout.tsx`), `computeAttemptLayout` (`tableScale.ts`), page state `fullTableFor` in `PracticeTable.tsx` (#1164) | The two views of an attempt in progress. The attempt layout shows the attempted mission, its ships and away team, and the dilemma stack in place of the mission row; View full table shows the mission row, with no dilemma stack (#1170), and Back to attempt returns. The view is page state, not part of the save: a restored game opens in the attempt layout. |
| the personnel in the attempt, the dilemmas under the mission, and the number of dilemmas the opponent draws and spends | `Attempt.personnel`, `Attempt.subtract`, `drawSpend` (`drawSpend.ts`) | The popup's defaults are the unstopped personnel of the panel (no equipment) and `underMission.length`. The UI calls the result "draw/spend N", N = personnel − subtract, floored at 0. |

### Card state

| Rulebook term | Code |
|---|---|
| draw (the top card of the deck into the hand) | action `drawCard`, from `'drawDeck'` to `'hand'`; the same action moves the top dilemma from `'dilemmaPile'` to `'dilemmaHand'` |
| stopped / unstopped | `CardInstance.stopped`, action `setStopped` |
| cannot be stopped ("While this personnel is facing a dilemma, he cannot be stopped.") | `cannotBeStoppedFacingDilemma` (`cards/modifierAbilities.ts`), the `stop` permission, `cannotBeStoppedOf` (`dilemmaBot/gains.ts`), `PilePersonnel.cannotBeStopped`, `PlayState.stoppable`, `PlayEffect.cannotBeStopped`, `PileAction.cannotBeStopped` (#2167) | In a bot game only. A dilemma's stop of the personnel is ignored and recorded apart from a prevent ("Lore The One cannot be stopped"); no choice of a personnel to be stopped offers him, so an "If you cannot" branch runs. A kill, a brig and the stop of a failed attempt still apply. |
| Recall | `recallOf`, `hasRecall`, `recallRefused` (`playCost.ts`), `CostModel.recall`, `resolvingRecalled` (#1764) | "Recall: N." in `Keywords`, or granted by a card's text. A play from the discard pile into the resolving zone at cost + N; the event then ends removed from the game. |
| removed from the game | `CardInstance.removedFromGame`, action `setRemovedFromGame`, the Remove from game button of the discard pile panel (#1564) | The practice table marks a card only while it is in the discard pile: the card stays there and counts in the pile, shows the stopped look and a "Removed from game" label, and a move out of the discard pile clears the mark. The next turn leaves it alone. |
| face up / face down | `Face`, `ZONE_FACE`, action `flip` |
| flip a double-sided mission over ("flip this mission", "flip it over") | `CardInstance.flipped`, action `flipMission`, card field `backimagefile` (the second name of `ImageFile`), the Flip button of `MissionRow` (#765). **This is not `face`/`flip`.** `face: 'down'` shows `cardback.jpg` for every card, and `flip` never applies to a mission card. A flipped mission shows its back face image, and a move clears `flipped`. |
| shuffle | action `shuffle`, `shuffleArray` |
| download (take a chosen card from the deck) | the "Download" button of a `CardListPanel`, callback `onDownload`, handler `downloadSelection` in `page.tsx`: one `move` per selected card from `'drawDeck'` to `'hand'`, or from `'dilemmaPile'` to `'dilemmaHand'` (`DOWNLOAD_HAND`), then `shuffle` of that pile (#827). `DownloadPileButton` opens the panel. The rulebook's download puts the card into play; this action puts it into the hand, and the player plays it from there, at the cost of any play. |
| reveal (look at the top or bottom cards of your own pile) | the reveal panel, `PanelLocation` `'drawDeckReveal'` or `'dilemmaPileReveal'`, state `openReveal` in `page.tsx` (#1070). The eye button of `PileControls` opens it empty, and "Reveal top" or "Reveal bottom" (`onReveal`, #1078) adds the card nearest that end of the pile not yet shown. The panel shows one end at a time (`openReveal.end`), so a tap for the other end first clears it. Nothing moves. A reorder in the panel is the `reorder` action on the pile, and Top / Bottom (`onSendToDeck`) are `move` with a `position`. In the rulebook, to reveal a card is to show it to your opponent; here the player looks at the cards alone, and closing the panel forgets them. |
| turn | `TableState.turn`, action `nextTurn`, which unstops every personnel |
| the segments of a turn: Play and Draw Cards, Execute Orders, Discard Excess Cards | `TableState.segment` (`TurnSegment`): `'playAndDraw'`, `'orders'`, `'discard'`; action `advanceSegment`, `nextSegmentOf` (#1605) | The next-turn button advances: play and draw → orders → the next turn, or → discard first when the hand holds more than 7 (`HAND_LIMIT`). An attempt started in play and draw moves the turn to orders. A segment never refuses a move. The column shows "Play", "Orders" or "Discard" (`data-testid="turn-segment"`). "Segment" is the turn; "phase" is the attempt (`Attempt.phase`), and the two never share a word. |
| score | `TableState.score`, action `adjustScore`, clamped to `SCORE_MIN`..`SCORE_MAX` |

### The game model, the record and the game log

The rulebook has no log. The practice table keeps three layers (#2214):

- **The game model**, `src/app/decks/practice/game/`: `GameState`, `GameAction` and `gameReducer`,
  and the rules the reducer applies, each a module beside it (`gameReducer.ts` lists them).
- **The record of the game**, `game/record/`: the structured entries of the actions that changed
  the game, the code that makes them, and every fact the rules read from them (charges, counters,
  limits, discounts, plays, uses). The model and the rules read the game's history only here. The
  saved game holds the entries (#1400), and a deal or a reset empties them.
- **The game log**, `gameLogText.ts` and `GameLogPanel.tsx` (#1065): the text of the record, opened
  by the "Game log" item of the game menu. It only reports: the model, the record, the rules and
  `src/lib/` never import it (`gameLayers.test.ts`).

| Idea | Code | Note |
|---|---|---|
| game state, game model | `GameState`, `GameAction` in `game/state.ts`; `gameReducer` in `game/gameReducer.ts` | The page's reducer: `tableReducer`, one entry of the record for each player action, and undo and redo. It handles the actions that read the record or run an effect itself. |
| record of the game | `GameState.log` (`RecordEntry[]`), `game/record/` | The entries of the actions that changed the game. A fact read from the entries alone is the same after an undo, a redo and a reload. |
| effective record | `effectiveRecord` in `game/record/facts.ts` | The entries with the charge corrections and the cancelled plays applied. Every counted fact reads it. |
| game log | `gameLogText`, `logEntryText`, `logByTurn` in `gameLogText.ts`; `GameLogPanel.tsx` | The text of the record, grouped by turn and by segment. |
| log entry | `RecordEntry` in `game/record/entries.ts`, `recordEntryFor` in `game/record/entryFor.ts` | One entry per player action. An action that changes nothing makes none. |
| one player action of several table actions | `GameAction` `batch` | A group drag, and a selection's Discard, Flip, Download or Top / Bottom. |
| an unseen card | `RecordCard` `null`, text "a card" | A draw, and a drag that showed the card back (#814). |
| a place in the text | `RecordPlace`, `placeText` in `gameLogText.ts` | The text names the zones as above. It names a ship row by its mission alone, "<mission>" (#1633), so a ship that moves between missions reads "from Excavation to Moab IV". It says "the crew of <ship>", "the away team at <mission>", "the pile under <mission>", "the cards on <card>", and "the dilemma hand". A slot with no mission card is "Mission <n>". |
| the log as text, grouped by turn | `gameLogText`, `logByTurn` in `gameLogText.ts` | A "Turn N" line per `TableState.turn`, then under it the rulebook name of each segment (`TURN_SEGMENT_HEADINGS`, `RecordEntry.segment`, #1605) before its entries. The entry of `nextTurn` heads the new turn. An entry from before #1605 reads as play and draw. |
| counter | `SegmentCounters`, `segmentCounters`, `segmentCountersText` in `gameLogText.ts` (#1606) | The rulebook gives a player 7 counters to spend in the play and draw segment. The table keeps no counter: the log shows, under each turn's play and draw heading, the counters that segment's entries charged, "7 counters: 6 on cards, 1 on draws", derived from the entries alone, so an undo takes an entry's cost off. No total shows for a segment that charged nothing. A total over 7 shows as it is; nothing is refused. |
| cost (the printed cost of a card, in counters) | `printedCost`, `Charge` in `src/lib/playCost.ts`; `RecordMove.costs`, the `draw` entry's `cost`, the `cost` of the `move` and `drawCard` actions | The `Cost` column of the card data, an empty one 0. The page adds it to the action before the dispatch (`withShuffleOrders`), and the reducer ignores it. The text reads "(cost 3)", a cost of 0 too (an interrupt). The table reads the game text only of the titles the cost registry models (#1654); a download makes no play free, and every other discount and extra counters charge the plain rule. |
| play (a card, from the hand, for its cost) | `moveCharge` in `src/lib/playCost.ts`, the text "Played <card> at <mission> (cost 3)" | In the play and draw segment only, a move of a card that is not a dilemma from the hand to a ship row, a crew, an away team, the core, on another card or the resolving zone. A move from the hand to the resolving zone (`'resolving'`, #1727) is a play too, and its text reads "Played <card> (cost 1)". A move from anywhere else, to the brig or the discard, and every move in orders or discard is no play. The code's "place" (`placedOn`, the `on` target) means a card put on another card, and not the rulebook's "place", the free alternative to "play": a card put on another card from the hand is a play at its cost. |
| draw (a card, for 1 counter) | `drawCharge` in `src/lib/playCost.ts`, the text "Drew a card from the draw deck into the hand (cost 1)" | In the play and draw segment only, a tap on the draw deck that draws a card into the hand. The dilemma pile's draw and a pile's Download cost nothing. |
| cost model, the cost registry | `CostModel`, `COST_REGISTRY`, `costModelOf` in `src/lib/costModels/registry.ts` (#1654); each model the cost ability of its card definition in `src/lib/cards/` (`costAction`, `costRule`, #2001), built with the helpers of `src/lib/costModels/titles/*.ts` | What the table reads of a card's text that changes what its play costs. One model per title (`cardTitleOf`, so "*VP" and "(IDR)" share one), and the registry throws on a title with two models. Each names its `family`: `'ownCost'` for a card that changes its own cost, `'limit'` for a card that adds to the turn's limit (#1655). A model's `label` is the name its suggestions show when it is not the title, "Tricia Jenkins". A model reads `CostFacts`, a plain description the page builds from the table (`costFactsOf`): the personnel the player commands, the core and the hand. It moves no card and refuses nothing. Its static cost changes are cost rows (#1888, `CostModel.rows`): the registry is the index of the titles, each entry with its declared `family` and `label`, and it generates the hooks `playCost`, `costOfPlay`, `missionCostOfPlay`, `personnelCostOfPlay`, `limitGrant`, `limitCap` and `pendingDiscount` of a title from its rows; the readers ask the rows (`modelCostAt`, `rowLimit`). What is no static change stays on the residual model: the choices, `usesForPlay`, a reveal, a discard, `recall`, `discardPlayCost`, `firstTurnGrant` and `turnChoices`. |
| suggestion, its source | `PlayCost`, `CostSource`, `CostChoice` in `src/lib/costModels/model.ts`; `RecordMove.sources`, `RecordCharge.source`; `data-testid="charge-source"` and `"charge-choice"` | The cost the table charges a play, with what gave it: the model's title and a short reason, "you command a Borg". A "may" is a choice beside the printed cost, "Discard a card: −2", that the player takes with `correctCharge` and its `source`. The log text reads "(cost 3, Borg Nanoprobes: you command a Borg)". A play with no model has no source, as an entry from before #1654. |
| grant to the limit, a choice of the limit | `LimitGrant`, a `counterLimit` row (`onLimit`, #1888) and the `CostModel.limitGrant` the registry generates from it, `limitGrantsOf` in `src/lib/costModels/`; `tableLimitGrants`, `TurnCounters.grants` and the `counterLimit` entry in `game/record/entries.ts`, the `source` and `target` of `adjustCounterLimit` in `game/state.ts`; `data-testid="turn-counters-limit-parts"` (#1655) | The counters a card adds to what the player may spend this turn. A grant holds while the table holds its condition, read from the table as it stands: Surprise Party, +1 while it is in the core, so the limit follows it out. `turnCounterLimit` is 7, the grants, and the player's changes. A choice of the limit is a "may" of a play, Tricia Jenkins's "Raise the limit: +5", that the player takes with `adjustCounterLimit` and its `source`, so the entry reads "Set this turn's counters to 12 (Tricia Jenkins)". The counter names the grants, "Counters 0 of 8 (Surprise Party +1)", and the list the parts, "7 + 1 Surprise Party". |
| pending discount, Dismiss | `PendingDiscount`, a `nextPlay` row (`nextPlay`, #1888) and the `CostModel.pendingDiscount` the registry generates from it, `pendingDiscountOf` in `src/lib/costModels/`; `pendingDiscountsOf` and the `discountDismissed` entry in `game/record/entries.ts`, `CostSource.discount`, the `dismissDiscount` action in `game/state.ts`; `data-testid="pending-discount"` and `"pending-discount-dismiss"` (#1656) | A discount a card's play leaves for a later play of the same turn: Sarish Rez, the next [Fed][DS9] personnel costs 2 less, never below 0. It is derived from the log: each play of a card whose model makes one, less the play whose charge used it (its source names the play that made it, "Sarish Rez: −2 on the next [Fed][DS9] personnel") and less a Dismiss. A used discount stays used when the player corrects that play. The turn ends it. The list of the turn's counters shows it, "Sarish Rez: next [Fed][DS9] personnel −2", with Dismiss, one log entry that one undo takes back. A card's own model comes before it. |
| undo | `GameAction` `undo`, `GameState.undo`, `data-testid="undo-button"` | The back button under the fullscreen button, and Ctrl/Cmd+Z with a fine pointer (#1194). It takes back the player action of the last entry and drops the entry, with no entry of its own. `GameState.undo` keeps the table from before each entry, so it also holds the order a shuffle replaced; the text never shows it. The undo history is not saved. |
| redo | `GameAction` `redo`, `GameState.redo` (`RedoStep`), `data-testid="redo-button"` | The forward button beside the undo button on the full touch table, and under it on a desktop and in the attempt layout; Ctrl/Cmd+Shift+Z and Ctrl+Y with a fine pointer (#1403). It does again the last action that undo took back: `GameState.redo` keeps each undone entry with the table its action left, so a redone shuffle keeps its order and the action never runs again. Any new table change empties it, and so do a deal, a reset and a restore. Not saved. |
| the table, as a card's text reads it ("you command", "at this mission", "your missions") | `TableView` in `src/lib/tableView.ts`, built by `tableViewOf` in `src/app/decks/practice/tableView.ts` (#1875) | Not a rulebook term. One plain description of the player's table, from which `costFactsOf` projects `CostFacts` (#1876): every mission slot (`ViewMission`, the fields of `CostMission`, its requirements after `requirementTextsOf`, so Crescent Nebula counts, the cards under it and placed on it, its away team and its ships with their crews), the core with the cards placed on each card, the hand, the discard pile (with `removedFromGame`), the draw deck, the dilemma pile (and whether it is the bot's), the brig, the events the player commands, the score, the turn, the segment, `rangeUsed` and `botPile`. Every entry keeps its instance id, its `cardTitleOf` title and its row. The plays and the pending discounts of the turn come from the log, so the caller passes them. It inherits the brig's ownership gap ("in play"). `CostFacts` is a projection of it (#1876); `PileTableInput` and `BotTableFacts` become projections of it. The range, span and attribute models read it in place of `RangeTable` and `AttributeTable` (#1878), through `TableRead` (`tableReadOf` in `src/app/decks/practice/tableView.ts`): the view, built once by `tableViewOfInput` from the part of the table the readers are given, and the `CardInstance` of each entry by id. |
| the cards you command: personnel, ships, events, missions | the selectors `personnel`, `ships`, `events`, `missions`, `select` and `count` of `tableView.ts` (`PersonnelQuery`, `ShipQuery`, `EventQuery`, `MissionQuery`, `Selection`) | Not a rulebook term. `personnel` reads every away team and crew, by slot, with `affiliation`, `species`, `skill` (`SKILL_INDEX`), `keyword`, `icon`, `at` (a slot) and `aboard` (a ship id), whole lowercased words as `commanded.ts` matches them. `unstopped` is required, never a default. `events` is the set of `commandedEventsOf`: the core's, and those placed on the mission cards and the ships, never one placed on a core card. `missions` leaves out an empty slot unless `includeEmpty`, and takes `title` (the whole `cardTitleOf` title, "Nimbus III Staff Backwater Embassy") and `titled` (a version in any case: the title, or the title then its subtitle, "Bajor", "Unicomplex"), #1877. No selector reads the brig; `inPlay` gives the cards in play, never the brig. |
| a personnel who has a trait: a skill, an affiliation, a species, a keyword, an icon | `traitTest`, `TraitQuery`, `TraitAccess` in `tableView.ts`; `personnelIs`, `hasAny`, `affiliationIs`, `speciesIs`, `keywordIs`, `iconIs` in `src/lib/dilemmaBot/pile/families.ts` (#1868) | Not a rulebook term. The one trait predicate: `traitTest` compiles a query once (its words lowercased, its skills resolved to `SKILL_INDEX`, an unknown one throws, its icon normalised) into a plain function that allocates nothing per call, read through the `TraitAccess` of its reader. The table view's selectors read the printed traits of the card; the dilemma tests (`PLAY_TRAITS`) read `s.group[k]`, its skills live through `PlayState.skill`, so the blocked skills, the partner-settled profiles and `skillRead` apply, and its keywords and icons from `traits`, which a personnel with none lacks. `anySkill` is "any one of these skills", as `hasAny`. Attributes and cost (`attrAbove`, `attrBelow`, `costAtMost`) stay with the dilemma tests. |
| a table source: the table as a selector or a condition reads it | `TableSource`, `TableReader`, `sourceOf`, `viewSource` in `tableView.ts`; `costFactsSource` in `src/lib/costModels/factsSource.ts` (#1876) | Not a rulebook term. Every selector and condition reads a `TableReader`: a `TableView`, or a `TableSource` that gives the raw lists (`personnelOf`, `shipsOf`, `eventsOf`, `missionsOf`, `coreOf`, `playsOf`). `costFactsSource` is the source of a cost model's `CostFacts`, so a model calls the shared conditions with its signature unchanged and a test's hand-built facts work too: the unstopped personnel with no slot read `CostFacts.commanded`, every other personnel query `missions[].personnel`; it knows no crew, so `aboard` finds no one, and a slot with no name is empty. `minusWhen(condition, off)` turns a held condition into the printed cost less `off`, with the condition's words. |
| copies in the core | `core` (`CoreQuery`, `SourceCoreCard`) in `tableView.ts` (#1876) | Not a rulebook term. The cards of the core of a title, in core order, each with its id, type, keywords, printed cost and `placed`, the number of cards placed on it: the copies of Disadvantage Into Advantage and Spiteful Strategy, the cards on Energize, the uses of Delivery Boy and The New Resistance. |
| the first … each turn | `firstThisTurn`, `playsThisTurn` in `tableView.ts` (#1876) | No card played earlier this turn passes the test, whatever it cost (`CostFacts.plays`, `TableView.plays`). Its words are "first <what> this turn": "first Android this turn". |
| command (the two meanings the code keeps) | `PersonnelQuery.unstopped` | The rulebook's "you command" is the cards you own in play. The code counts personnel two ways, and a later issue settles on one. Unstopped personnel only: the cost and play models (`CostFacts.commanded`, #1751), `unstopped: true`; the cost registry reads it so through `costFactsSource` (#1876), and so do the conditions of the play models, shared conditions of `tableView.ts` (#1877), and only the abilities of Gaila and Par Lenor, which test that the card is on the table, count a stopped one. Stopped personnel included: the conditions of the range and attribute rows that count personnel (`commandedPersonnel` in `src/app/decks/practice/tableView.ts`, #1878), though a stopped personnel is never a row's source (#1942), `PileTableInput.commanded` and `BotTableFacts.commanded`, `unstopped: false`. Neither counts the brig. |
| a condition of a card text: "if you command …", "for each … you command", "events you command" | `Condition`, `commands`, `commandsEach`, `commandsEvents` in `tableView.ts` | Not a rulebook term. A condition is `holds(view, at?)` and `text(view, at?)`, and `text` in its options replaces the default words. `commands` prints as `ifCommand`: "you command a Borg", or with a minimum above 1 the count, "you command 3 [Fed] personnel". `commandsEach` prints as `forEach`: "you command 6 Borg (limit 5)". `commandsEvents` prints as `forEachEvent` and Gowron: "you command 1 Assault event", "you command 3 events". |
| a mission requiring a skill, "each of your non-headquarters missions requires" | `missionRequires`, `requiresSkill` in `tableView.ts` | The skill names a word of the requirement text, either side of an "or". With `each`, every non-headquarters mission names it, an empty slot is no mission, and with no such mission it holds: "each of your non-headquarters missions requires Intelligence", as `playConditionOf` prints it. |
| the cards you command with a keyword, of any type | `keywordCards`, `distinctTitleCount`, `commandsKeywordCard` in `tableView.ts` (#1878) | Not a rulebook term. The core and the cards placed on each mission card and each ship, whose `keywords` hold the word whole, of a type when given; never a card placed on a core card, nor the brig. `distinctTitleCount` counts two copies of one title once (Jasad's Capture and Punishment cards); `commandsKeywordCard` holds for one or more (I.K.S. Chontay's Maneuver event, Morgan Bateson's Temporal event). |
| completed missions, a completed mission requiring a skill | `completedMissions`, `completedMissionRequiring` in `tableView.ts` | `completedMissionRequiring` prints as the cost models: "you completed Tarod IX (requires Diplomacy)". `completedMissions` counts between a `min` and a `max`; no reader prints it yet, and its default words, "you completed 2 missions", are new. |
| at this mission, aboard this ship | `atThisMission`, `aboardThisShip`, `ConditionAt` in `tableView.ts` | The personnel of a query at the played card's slot, or in the crew of its ship, the card itself left out (`ConditionAt.id`), as `otherSpeciesHere`. "a Gul or Legate at this mission", "2 Remans at this mission", "your non-Cardassian is at this mission". |

### Abilities

The terms of a card's game text, as the card definitions of `src/lib/cards/model.ts` tag them
(#1997, see `docs/practice-table.md` › "The card definitions"):

| Rulebook term | Code | Where |
|---|---|---|
| ability | `Ability`, `CardDefinition.abilities` | `src/lib/cards/model.ts`, one per modelled clause |
| continuous effect | `is: 'continuous'` | "simply in effect and … not actions" (Glossary › attempting missions, 3.i, p. 16) |
| action | `is: 'action'` | requirements, costs ("listed before the word 'to'") and effects (Glossary › actions, p. 15) |
| response action, its two special types cost modifier and "prevent" | `opens: { when }`, `response: 'costModifier' \| 'prevent' \| 'other'`, `mandatory` | Glossary › actions › Response actions, p. 15 |
| activated ability, a "While … you may" action | `is: 'action'` with `opens: { while, during }` | Glossary › attributes, ship, p. 16; today's `AttemptAbility` rows |
| timing sequence, a step of it | `TimingEvent` (`'play.costRelated'`, `'dilemma.revealed'`), `Span` (`'facingDilemma'`); `GameEvent.step`, `STEP_OF_EVENT`; `timingOf`, `spansOf` and `SpanHold` in `src/app/decks/practice/timing.ts` (#2005) | Glossary › playing a card, p. 18, and › attempting missions, pp. 15–16; Turn Sequence, p. 8. Derived from the log and the table, never stored: the step of the last action entry, and the spans that hold with their subjects. |
| overcome (4.a) | `TimingEvent` `'dilemma.overcome'`, and `'dilemma.aboutToOvercome'` just before it; the `GameEvent` kind `dilemmaOvercome` with its `how` (`OvercomeHow`); the hook `dilemma.overcome` of `PlacedHooks` (#2168, part A of #2087) | Glossary › attempting missions, 4.a, p. 16: "if the Active Player has not been instructed to place it somewhere, it is overcome". Derived from the log: a bot's Resolve that puts the dilemma beneath the mission (`faced`, or `overCost` with the rest of the stack), Attempt done for each dilemma left in the stack (`noOneLeft`, p. 12), and a solo move of a seen dilemma from the stack beneath the attempted mission in the facing (`faced`). A dilemma placed anywhere else is not overcome. `copy` and `wrongType` (p. 12) exist, but the table never gives them. `exchanged` (#2170): the dilemma a "When … about to be overcome" response put beneath the mission in the faced one's place. The pending overcome is the event `aboutToOvercome` at step `'dilemma.aboutToOvercome'`. |

The rulebook win score is 100 points. `SCORE_MAX` is 140, so the counter can show a
score above the win score. See [section 7](#7-names-kept-and-why).

## 5. Headquarters and playability

The rulebook says that you **play** personnel, ships and equipment **at** a
headquarters mission, and that the mission's game text says which cards may be
played there.

The code says "reports to" for the same idea. "Reports to" is not a rulebook term.
[Section 7](#7-names-kept-and-why) gives the reason the code keeps it.

| Idea | Code |
|---|---|
| the list of headquarters missions | `HQ_NAMES` in `src/lib/reportsToOptions.ts`, the headquarters with a rule in their definitions and the no-headquarters values |
| which cards a headquarters accepts | the headquarters' rule, a `place` ability of the mission's definition (`headquartersRule` in `src/lib/cards/placeAbilities.ts`), and a card's own "at your [HQ] {Mission}"; `headquartersAdmits` in `src/lib/playPlaces/headquarters.ts` reads both, and `reportsToMatches` in `src/lib/reportsToOptions.ts` adds the no-headquarters values |
| a deck with no headquarters (Caretaker's Array with U.S.S. Voyager or U.S.S. Equinox, Curnab Sector with U.S.S. Relativity, Ceti Alpha V with To Rule in Hell) | a `reportsTo` value of a `place` ability of the card that grants it (`reportsToRule` in `src/lib/cards/placeAbilities.ts`), with the cards of the host clause the card prints; `noHeadquartersAdmits` in `src/lib/playPlaces/headquarters.ts` reads it |
| game text that lets a card play aboard a ship | `playableOnDeck` and `deckPlaceTableOf` in `src/lib/playPlaces/deck.ts`, which read the play-place model (`playPlacesOfRow`) on a table built from the deck |
| the headquarters options of the loaded deck | `getReportsToOptions` in `src/lib/reportsToOptions.ts`: the deck's headquarters, and each no-headquarters value whose granting card and mission the deck holds |
| the search fields | `reportsto:` (`rt:`) and `playable:currentDeck` |
| where a card may be played on the practice table (play at a headquarters, play aboard a ship, play at a mission) | `playPlacesOfRow` in `src/lib/playPlaces/` (a `PlayPlaces` of away teams, crews and ship rows), `playPlacesOf` in `src/app/decks/practice/playPlaces.ts`. A `{Title}` in the text names a persona: it matches a card whose title is the reference or starts with it and a space, so `{Earth}` is Earth Cradle of the Federation. During a drag from the hand in play and draw the targets it names show `data-highlight="eligible"` and the others `dimmed` (#1856); nothing is enforced |

`reportsto` and `playable` are computed search fields. They are not columns of the
data file.

A bracket token in the game text, such as `[Baj]` or `[Rom]`, means an affiliation.
An icon column value, such as `[Stf]` or `[DS9]`, means an icon. `src/lib/playPlaces/words.ts`
holds this rule at the top of the file.

## 6. Rulebook terms the code does not model

The deck builder and the practice table do not enforce the rules. The practice table
lets you drag any card to almost any zone; `zoneAccepts.ts` only changes a
highlight, and a drop always lands. Where the table checks a rule, it warns
(`RuleWarning`, with "Check uniqueness and limits" on) and never refuses.

Many rulebook terms now have a code name in the sections above: the turn segments
(`TableState.segment`), counters and cost, an order action on a card (`ORDER_MODELS`),
a response action (`TriggerRow`), prevent (`revealedPreventionOf`, #1761, #2140), exchange and
replace (`exchange` of `effectSteps.ts`, #1765, #1826; `replacedRequirementsOf`, #1909),
a download that puts a card into play (`DownloadTo`, #1811), and in play (`inPlay`,
#1821). The code still has no name for these rulebook terms:

- the orders beam personnel and move a ship as orders: the table moves the cards by drag, and a move only records the span total (`rangeUsed`); staffing is not checked
- overcoming a dilemma as a rule (the dilemma bot checks the mission requirements, see [section 9](#9-the-dilemma-bot); the practice table models a mission attempt as `TableState.attempt`, facing dilemmas as a phase of it, `Attempt.phase`, see [section 4](#4-the-practice-table); a phase is the attempt's, a segment the turn's), and checking mission requirements at a completion
- owner, and "an opponent's" (for "command" and "your", see [section 4](#4-the-practice-table), the table view)
- combat, engagement, damage, captive
- equipped with (the dilemma bot reads "present with", see [section 9](#9-the-dilemma-bot))
- winning the game (`SCORE_MAX` below)

Do not invent a name for one of these in a component. If you need one, add the
rulebook term to this file first, then use it.

## 7. Names kept, and why

The owner decided to keep each name below, though it differs from the rulebook (#833,
#843). The sections above give the rulebook term beside each code name. This section
gives the reason, so that the next reader does not open the same issue again.

| Name | Reason to keep it |
|---|---|
| `reportsto`, the search fields `reportsto:` and `rt:` | The rulebook says that you play a card at a headquarters mission. But `reportsto:` is a search field that players type, and other *Star Trek* CCG tools use the same word. A rename breaks every saved search and every bookmark. |
| `dilemmaHand` | The rulebook does not name the place, because in a game it exists only inside one mission attempt. The model keeps the zone at all times, but the table shows the dilemma hand only in the dilemma choice of an attempt (#1223). |
| `shipRow`, `MissionSlot` | They name a layout of the screen, not a game concept. The rulebook has no word because the table is a picture, not a rule. |
| `SMALL_CARD_WIDTH`, `SMALL_CARD_ART_HEIGHT` | A size of the screen, not a card type. The small card is not a ship: it sizes a ship in the ship row, but also every card of any type in the core and the brig, and part of the height of the dilemma stack. The names were `SHIP_CARD_WIDTH` and `SHIP_CARD_ART_HEIGHT` until #931. They sit in `TableCard.tsx` beside `TABLE_CARD_WIDTH` and `TABLE_CARD_ART_HEIGHT`, the larger size. |
| `SCORE_MAX = 140` | The win score is 100 in a normal game, but certain cards change it. This codebase does not model those cards. It only allows a higher maximum, so the counter can show a score above 100. |
| `resetWithPiles`, `?fixture=piles` | The fixture deal of the practice table, a test scaffold and not a game step (#854). "Seed" is the rulebook word for placing cards at the start of a game, so no fixture name says it: the constants are `FIXTURE_AWAY_TEAM`, `FIXTURE_CREW`, `FIXTURE_BRIG`, `FIXTURE_CORE`, `FIXTURE_PLACED`, `FIXTURE_UNDER_MISSION` and `FIXTURE_DILEMMA_STACK` (#1024), and `FIXTURE_SHIP_SLOT` names the mission of the crewed ship and of the dilemmas under it (#1166), and the parameter of `dealDeck` is `fixturePiles`. The real start of a game is "deal" and the action `reset`. The action and the URL value keep "piles", because a change of the URL breaks the browser checks of `AGENTS.md`. |
| The hand takes any number of cards | The rulebook applies the limit of seven in the Discard Excess Cards segment. The table models that segment (#1605) and prompts for the discard (`DiscardPrompt`, #1928), but the hand itself never stops a drop. |

## 8. Cases found by the second search

A second search of the code (#835) found these cases. The number is the number of the row
in #833. Cases 1 to 13 and case 17 are the ones the sections above already
describe.

The owner decided every case. A row goes away when its rename lands and the
sections above hold the new name.

| # | The case | Decision |
|---|---|---|
| 14 | "Download" is a rulebook word for an effect that takes a card from your deck and puts it into play. The UI uses it for opening the draw deck or the dilemma pile to take any card by hand. | **Resolved by #827.** The panel's Download button takes the chosen cards into the hand and shuffles the pile, so section 4 has a row for download and section 6 lists only the into-play part as not modeled. `DownloadPileButton` keeps its name. |
| 16 | The limit of three copies counts one `collectorsinfo` value. The rulebook limit counts one card title, so two versions of one card let a deck hold six copies. | **Keep, and see "A rule the code does not enforce" below.** #834 blocks a fix, because no field holds the card title alone. |

### A rule the code does not enforce

The rulebook allows three copies of one card title in a deck. The deck builder counts by
`collectorsinfo`: `findExisting` keys the deck by that value, and `belowMaximumCount` caps
each key at 3. Two versions of one card, such as a card and its `*VP` reprint, hold two
`collectorsinfo` values, so a deck can hold six copies and the builder allows it.

A count by title needs a field that holds the title alone, and no field does. #834 tracks
that. Until #834 lands, this stays a known gap, not a bug to fix.

## 9. The dilemma bot

The dilemma bot (#1282) chooses the dilemma stack for the opponent in the dilemma choice. It
lives in `src/lib/dilemmaBot/`. The page `/dilemma-lab` lets you test it. The practice table deals
the Chula pile as the dilemma pile of a bot game (#1289), and there Start lets the bot choose the
stack (#1299).

The bot is the pile bot (#1320): `src/lib/dilemmaBot/pile/` models any dilemma pile as entries of a
registry, so it plays the Chula pile (#1507) and the Championship piles, such as Think Tank 50's and
Cardassian in Gamma Quadrant. The practice table (#1508) and the lab (#1509) both use it, and its
beam search, `choosePileStack`, is its only search (#1510). `scripts/dilemma_bot_pile_pilot.ts`
measures it.

| Game term | Code | Note |
|---|---|---|
| the opponent's dilemma pile | `OPPONENT_DILEMMAS`, `COPIES_OF_EACH` in `opponentPile.ts`; `drawLabTitles` in `pile/labAttempt.ts` | A fixed pile: 3 copies of each of 9 Chula dilemmas, each with its title, its collector's info and its cost. The lab draws from it as titles. |
| the Chula pile on the table | `chulaPileDeck(data)` in `chulaPile.ts`, `collectorsKey` in `opponentPile.ts` | The pile as a `DeckList` of card rows, 27 cards, each found by its collector's info, not its title, since other versions such as `Chula: The Dice (Promo)` share it. |
| a game against the bot | `TableState.opponent: 'bot'` | Not a rulebook term. Absent in a game of one player. Only a new game sets or clears it. A bot game's dealt deck is the player's deck with the Chula pile in place of its dilemmas. `?fixture=bot` deals one. |
| the bot's draw and spend | `Attempt.botDraw`, `Attempt.botSpend`, `drawSpendText` in `drawSpend.ts`; the popup's fields `attempt-bot-draw`, `attempt-bot-spend` | Not a rulebook term: in the rules both equal N. The table cannot work out the bot's limits for certain, so in a bot game the player sets them in the attempt popup before Start (#1291). Each field shows N until the player edits it. Absent in a game with a deck's dilemmas. The text reads "draw D, spend S", or "draw/spend N" when both are N. |
| the mission requirements | `RequirementBranch`, `parseRequirementBranches`, `meetsRequirements` in `requirements.ts` | The skills and the attribute checks, such as `Cunning>34`. `parseMissionRequirements` in `src/lib/missionRequirements.ts` reads the skills only. |
| the attempting personnel, and the copies of Chula: The Game on the mission | `PileAttempt` in `pile/model.ts` | The attempting personnel, the mission's requirements, the mission, the ship at a space mission, the player's table, and the copies of Chula: The Game on the mission. **This is not `Attempt` of the practice table** (`TableState.attempt`). |
| a legal dilemma stack | `isLegalPileStack`, `legalPileStacks` in `pile/search.ts` | Drawn dilemmas only, each of a type that fits the mission, no title twice unless its model is `repeatable`, and a total cost, for this attempt, of N or less (`stackCostOf`, which reads the order). |
| the cost the bot may spend at reveal | `PileAttempt.spend`, `PileAttempt.revealedCost`, `PlayState.costLeft`, `revealCostOf` in `pile/model.ts` | N, the spend of the attempt (#1555), plus the `extraBudget` of every title of the chosen stack, and of a fetched title from its reveal, less the total cost of the dilemmas revealed so far, with the discounts of `stackCostOf`: both read one step, `revealCostOf`, so a stack legal at N never goes over on its own titles. A fetched dilemma counts too. Absent `spend`: no cost rule. |
| a dilemma overcome over the cost | `PlayState.overBudget`, `faceRest` in `pile/play.ts` | A dilemma whose reveal takes the total cost over what the bot may spend: it and every dilemma after it, a fetched one too, are overcome at once, not faced, and go beneath the mission (#1555). |
| a fetch of nothing | `PileResult.fetchedNothing`, `PileStackScore.fetchedNothing`, `PlayState.addBestOnTop` | A fetching dilemma (Vault of Tomorrow, Talosian Trial) that fetched nothing: no candidate fits the cost left, none helps (fails the attempt where the play without it does not, does more lasting damage, or stops more personnel), or it was not faced. The search never chooses a stack with one (#1555). |
| the probability that a stack fails the attempt | `PileStackScore.pFail` | |
| lasting damage | `PileStackScore.damage` | Not a rulebook term. The average lasting damage, with the weights of #1320 (`lastingDamage`, below). A stop does not count: stopped personnel are unstopped each turn. |
| the dilemmas a stack puts under the mission | `PileStackScore.under`, `underOf` in `pile/search.ts`; `PileResult.backToPile`, `PileResult.notUnder` | The average over the plays: every dilemma of the stack whose model goes beneath the mission, so not Chula: The Game, faced or not, less the dilemmas a play sent elsewhere, back to the pile (`backToPile`, #1518) or, when its effect fired, to the core or a ship (`notUnder`, `PlayState.notPlacedUnder`, #1534). A static `goesUnder: false` is only for a title that never goes beneath this mission. |
| the bot's choice of a stack | `choosePileStack`, `beamPileSearch`, `BEAM_DEFAULTS`, `rankPileScores`, `CONFIDENT`, `CANNOT_FAIL`, `DecisionMode` in `pile/search.ts` | The beam search (#1320): it builds the stacks one dilemma at a time, keeps the best `width` of each length, and gives the best finalists more plays. The rank is P(fail) first, then the lasting damage, then the dilemmas under the mission (#1282); from a P(fail) of `CONFIDENT` the bot takes the most damage among the sure stacks, and below `CANNOT_FAIL` the most damage of all. |
| the bot's attempting personnel on the table | `pileAttemptOf(input)` in `pile/tableAttempt.ts`; `attemptingCards(table, missionIndex, shipId?)`, `botTableFactsOf(table)` in `attempt.ts` | Builds a `PileAttempt` from card rows, not from `TableState` (#1298, #1508): the unstopped personnel of the attempting cards (the away team at a planet mission, the crew of the ship at a space mission; no equipment), the mission's requirements, the mission, the ship, the player's table, the copies of Chula: The Game placed on the mission, and the table facts (`BotTableFacts`, #1352) that `useBotAttemptStart` builds with `botTableFactsOf` and passes on to `pilePersonnelOf`. Its `random` is true when the requirements cannot be read, and the caller then picks a random legal stack. |
| the bot's draw on the table | `drawFromDilemmaPile(pile, count)` in `tableReducer.ts`; `drawnPileTitles(rows)` in `pile/tableAttempt.ts` | Up to D draws from the dilemma pile, with the shuffle of a face-up top card before each draw (#1283). It is random, so the page calls it, not the reducer. `drawnPileTitles` gives the title of each drawn card, in draw order; a card with no name is left out. |
| the map back from the bot's stack to the drawn cards | `pileStackCardIds(drawn, stack)` in `pile/tableAttempt.ts` | Each title of the chosen stack takes the first drawn card of that title not taken yet, so the stack's order holds and two copies of a title stay apart. |
| the search of the bot | `useSearchWorker` in `useSearchWorker.ts`; `answerSearch`, `SearchRequest`, `SearchResponse` in `searchRequest.ts`; `search.worker.ts` | Shared by `/dilemma-lab` and the practice table. The worker and the main-thread fallback both answer with `answerSearch`. The kind `'table'` runs `choosePileStack` with no baseline; the lab's `'lab'` scores a 2,000-play baseline too. |
| the bot's dilemma choice on the table | `botAttempt` (a `TableAction` and a `RecordEntry` kind) in `tableReducer.ts` and `game/record/entries.ts`; `useBotAttemptStart` in `useBotAttemptStart.ts` | Start in a bot game (#1299). The page draws the bot's dilemmas, asks the search for the stack with the popup's Spend, and then dispatches one `botAttempt`: it starts the attempt, puts the drawn cards in the dilemma hand, moves the chosen ones to the stack in the bot's order, and switches to `'face'`, so the rest go to the bottom of the dilemma pile face up. One log entry counts the cards drawn and stacked without naming the stack, and one undo takes it all back. While the bot chooses, Start reads "The bot is choosing…" and undo does nothing. |
| a personnel's gain from its own game text, and when it applies | `PersonnelGain`, `GainCondition`, `MissionCondition`, `AttemptedMission`, `SelfGain`, `GainSpan`, `personnelGainOf`, `gainHoldsAt`, `attemptedMissionOf`, `personnelGainsOf` in `gains.ts`; `selfGain` in `cards/modifierAbilities.ts` | Not a rulebook term (#1349, #1350, parts 1 and 2 of #1340). The skills (as levels) and attribute changes a personnel gives itself. Each clause is a `selfGain` row of its card's definition (#2109): a `SelfGain` on a modifier row from `self` to `self`, plain data with no function. The table's `attributeOf` and `skillsGainedOf` read the rows it can test (`tableCountsGain`, #2110): an `attemptingMission` gain with a partner or a table term and no `MissionCondition`, the partner test over the printed traits of the others of the group, a stopped one too, and the table term over `tableFactsOf`, `botTableFactsOfView` (`dilemmaBot/tableFacts.ts`) with the keyword changes in force. `personnelRowOnTable` leaves the own gains out of the row the bot reads, so the bot counts each once, itself. `personnelGainsOf` looks the card up by its name less the version suffix, so a reprint shares the rows, and projects each row onto a `PersonnelGain`. The span `facingDilemma` is the condition `'facing'`, "while this personnel is facing a dilemma, …", and `attemptingMission` is `'attempting'`, "while this personnel is attempting a mission, …". A `MissionCondition` narrows either to the attempted mission: a space or planet mission (`missiontype`), a quadrant ("[DQ] mission", `quadrant`), or its points ("worth 50 or more points", "worth 30 or fewer points"). `AttemptedMission` is the fields of the attempted mission's row that it reads, and `attemptedMissionOf` takes them from a row, for the practice table and the lab alike. A gain that needs a partner (#1356) carries a `PartnerRequirement`: "while this personnel is present with <partner>, …" is `attemptingMission`, and "while this personnel is facing a dilemma and you have <partner> present, …" is `facingDilemma`; see "present with" below. A gain on the player's own table (#1352) carries a `TableCondition` and is `attemptingMission`. The self clause "he/she and each … present (is\|are\|gains) …" has a row for its self part only, so Seven of Nine, Annika has an `attemptingMission` gain at a [DQ] mission. A choice ("you may"), a count ("for each"), a loss, an "if" condition, any other qualifier and a gain for other personnel have no row. Rom, Undercover Spy's row reads Engineer where the card data misspells it "Enginner". The dilemma lab's page projects each personnel's gains and loss (`LabPersonnel.gains`, `LabPersonnel.loss`, #2111), so its client reads no definition (`labRowOf`). |
| a gain while a condition on the player's own table holds | `TableCondition`, `BotTableFacts`, `tableConditionHolds`, `PersonnelGain.table`, `PartnerTest.personnel`, `PartnerTraits.type` in `gains.ts`; `partnerTraitsOf` in `simulator.ts`; `botTableFactsOf` in `attempt.ts` | Not a rulebook term (#1352, part 4 of #1340). A gain whose head reads the player's own table: the completed missions ("while you (do not) command a completed (space) mission", "two completed space missions", "fewer than two completed missions"), the discard pile ("while you have <cards> in your discard pile", "while <cards> is/are in your discard pile", with the cards read as a `PartnerTest` where "personnel" tests the card type, "cards" means any card, and "ten or more" is a count), or the core ("while you command an event in your core"). The gain is `'attempting'`, with a `TableCondition` that counts completed missions, discard pile cards or core events between a `min` and a `max`. `BotTableFacts` is what the conditions read, built once per bot attempt by `botTableFactsOf`: the `missiontype` of each completed mission, the `PartnerTraits` and type of each discard pile card, the number of events in the core, and the `PartnerTraits` of each personnel the player commands (`commanded`, #1360): every away team and every ship's crew, at every mission. The brig is not read. With no facts, the dilemma lab's case, every table condition holds. A head that compares with an opponent (Rusot: "than each of your opponents"; Richardson: "each player") and a head on the hand, captives, an event keyword or title, a mission keyword or "three [X] personnel" give no gain. |
| a recorded choice, "add one of their skills to the requirements of each mission in play" | the effect step `chooseSkill` (`ChooseSkillStep`, `chooseSkillOptions`), the order cost `placeFromDiscardOnThis`, `CardInstance.named`, `CARD_REQUIREMENT_ROWS` and `RequirementCard` in `requirementRules.ts` | Not a rulebook term (#1837, Renewal Scroll). The choice an order makes is kept on its own card as `named`, which any move of the card clears and a second use replaces; a card of the core with a requirement row adds that skill to the requirements of each mission with requirements, read by the table view and the bot. The deck builder sees no table and passes no cards. |
| a personnel gains a skill from another card, "each of your Science personnel present gains Archaeology" | the quantity `skills`, `SkillGain`, `skillsGainedOf` in `src/lib/modifiers/`, `SKILL_ROWS` in `titles/skills.ts` | Not a rulebook term (#1836). A modifier row whose `changes.skills` names the skills gained and `who` the personnel that gain them (a `TraitQuery`, `unique: false` for "non-unique"), from an equipment or personnel of the group (`group`), a ship for its crew (`shipRow`/`crew`) or the core. Only the dilemma bot reads it, through `pileTableInputOf`, with "Apply card text to attributes" on. `skillsGainedOf` also returns the gains a personnel gives itself that the table counts (`SelfGain`, #2110), but `pileTableInputOf` leaves those out: the bot reads them from the rows. |
| a gained skill is not a "listed skill"; a skill a personnel already has gains a level | the attempt-ability step `gainSkill` (`GainSkillStep`, `gainSkillOptionsOf`), `TimedChange.skills`, `timedSkillsOf`, `PilePersonnel.firstSkillLevel` and the row field `listedSkills` | Rulebook v4, "Important Game Terms" › Skills, p. 9: "New skills that are gained are not "listed skills". If a personnel gains a skill he or she already has, it increases his or her level of that skill." (#1958). The step offers only the skills the target has on the table and keeps the level on `Attempt.timed` until its timing ends. `personnelRowOnTable` appends the gains after the printed skills and passes the printed ones as `listedSkills`, so the pile's `firstSkill` is the first printed one and turning it off (Accelerated Aging) removes its listed level only. |
| a personnel loses all of its skills while you command a [Bor] non-Dissident personnel | `SkillLoss`, `personnelLossOf`, `PersonnelGain.nextAbility`, `PartnerTest.notTraits`, `KeywordChange`, `keywordChangeHolds`, `withKeywordChanges`, `lossSuspendedBy` in `gains.ts`; `skillLoss`, `borgSkillLoss`, `keywordChange` in `cards/modifierAbilities.ts`; `keywordChangesOn`, `keywordsOf`, `keywordChangesInForce`, `tableFactsOf` in `src/lib/modifiers`; `botPersonnelOf` in `simulator.ts`; `LabDeck.keywordChanges` in `DilemmaLabClient.tsx` | Not a rulebook term (#1360). "While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability" (Tuvok, Mostly Assimilated, and the other Borg Dissidents). The loss is a `skillLoss` row of the card's definition (#2109), plain data: a `TableCondition` of the kind `'commanded'`, which counts the personnel of `BotTableFacts.commanded` that pass one of its tests ("non-dissident" is a negated trait), and `nextAbility`. While it holds, `botPersonnelOf` sets every skill to 0 in both profiles and drops the gain rows marked `nextAbility`, those of the sentence after the loss (Seven of Nine, Annika; Tuvok, Mostly Assimilated). `PartnerTraits.skills` keep the printed skills. The brig is not commanded. With no facts, the dilemma lab's case, the loss always holds, and the lab page sends the projected loss of every card with one (`LabPersonnel.loss`). A keyword change (#1363, #2111) is a `keywords` row of a ship's definition, from `shipRow` to `commanded`, plain data: the keywords a target gains and loses, the `TraitQuery` it must pass, and a `MissionCondition` each of the player's missions must pass, with one mission at least (`keywordChangeHolds`). Sphere 117, Renegade Borg Sphere, has one: "while each of your missions is a [DQ] mission, each {Drone} you own gains Dissident and loses Drone". On the practice table, `keywordChangesOn` reads the rows of each unstopped ship of each ship row, over the missions of the view (an empty slot does not count), and `tableFactsOf` builds `BotTableFacts.commanded` through it, so a commanded Drone reads Dissident in place of Drone. No other trait reader of the table reads the change. In the lab, `keywordChangesInForce` gives `LabDeck.keywordChanges`: the rows of the titles of the deck's draw deck whose condition holds over its missions, the headquarters too. `lossSuspendedBy` sets `lossSuspended` of `botPersonnelOf` when a change in force gains a trait the loss's `commanded` test excludes. Partner tests keep the printed keywords. |
| present with | `PartnerRequirement`, `PartnerTest`, `PartnerTraits`, `passesPartnerTest` in `gains.ts`; `BotPersonnel.traits`, `BotPersonnel.partnerGains`, `PartnerGainEntry`, `partnerGainEntriesOf`, `partnerGroupOf` (the group step), `withPartnerGains`, `PileAttempt.livePartners`, `LivePartnerProfile`, `LivePartnerGain` in `simulator.ts` | A gain "while … present with <partner>" needs `count` **other** personnel of the attempting group (1 by default; "two", "three"), each passing one of the alternatives joined by "or". A personnel is never its own partner, and a stopped personnel is not present: `pileAttemptOf` leaves stopped personnel out of the group. A `PartnerTest` is a conjunction of printed traits: an affiliation from a bracket token through `AFFILIATION_ICONS` of `playPlaces/words.ts`, perhaps negated ("non-[na]"); a card icon, any other bracket token ("[pa]", "[maq]"); a skill (`SKILL_INDEX`), read from the partner's **base** skills, never its gains; a title, "{odo}", a prefix of the lowercased name; and a trait word (`traits`), which passes when it is in the partner's keyword list **or** its species list; each trait word of a row is a keyword or a species of the card data (`gains.test.ts`). A clause with "stopped", an opponent's partner or two different partners (Amanda Cole, Sfreett, Talak'talan) has no row, so it gives no gain. `botPersonnelOf` keeps the partner gains that hold at the mission in `partnerGains` and counts none; `partnerGroupOf`, called once per group by `pileAttemptOf` and by the lab's crew and random-crew check, resolves each to the indexes of its partners (`partnerGainEntriesOf`), counts in `personnel` every gain whose count is met against the whole group as the attempt starts, and keeps in `PileAttempt.livePartners` the base profiles and the met-able gains of each personnel with one (`withPartnerGains` gives the `personnel` alone). The gain is live in a play (#1357, part 3b of #1340): `playPileStack` settles it again (`PlayState.settleBeforeDilemma`) before each dilemma, after the copies of Chula: The Game on the mission stop their personnel, against the unstopped personnel, so a partner that a dilemma stops, or that Chula: Pick One to Save Two returns to the hand, ends the gain from the next dilemma on, never within the dilemma that removed it. The requirements check after the last dilemma reads the `'attempting'` gains settled against the final unstopped personnel, and the player's choices against each set they test. An attempt with no `livePartners` takes the path with no refresh. The play does no string matching. |
| the dilemma checks, and the mission-requirements check after the last dilemma | `BotPersonnel.attrs` and `skills` (the dilemma profile), `BotPersonnel.requirementProfile`, `requirementProfileOf` in `simulator.ts` | Not rulebook terms. Every check of a dilemma reads the dilemma profile, the base plus the `'facing'` and `'attempting'` gains. The requirements check at the end of `playPileStack`, and the prediction of it in Chula: Pick One to Save Two, read the requirements profile, the base plus the `'attempting'` gains. `botPersonnelOf` builds both once, for the attempted mission it is given: a gain with a `MissionCondition` counts only when that mission meets it, and with no mission it never counts. A gain that needs a partner is settled per group as the attempt starts, by `partnerGroupOf`, into the same two profiles by its condition, and `playPileStack` settles it again before each dilemma and before the requirements check (see "present with"). |
| a dilemma, as the bot plays it | `DilemmaModel` in `pile/model.ts`; `REGISTRY`, `modelOf`, `pileTitleOf` in `pile/registry.ts`; the models in `pile/titles/*.ts`, one file per group of titles, built with `dilemmaList` of `pile/define.ts` | One model per title, and one title per model: `REGISTRY` throws on a title two files define. A new group of titles is a new file of `titles/`, added to the list in `registry.ts`. "Sylvia *VP" and "Sylvia" are one model. `kind` is the dilemma's type (planet, space or dual), `printedCost` its cost, `cost` its cost for the attempt under the assumptions of #1320, `status` `'play'` or `'ignore'`, `category` the category of #1320 when it reads the bot's side, and `family` the shape of its text. |
| the shape of a dilemma's text | the builders of `pile/families.ts`: `unless`, `chooseOrElse`, `selectRandom`, `selectUntil`, `botChooses`, `allButOne`, `anyOfAffiliation`, `playerStops` | Not a rulebook term. For example "Unless you have <requirements>, <effect>" is `unless(requirements, effect)`. |
| the opponent chooses, you choose | `PlayState.botChooses`, `PlayState.playerChooses` in `pile/play.ts` | The bot takes the personnel whose loss fails the attempt, then the most valuable. The player takes one whose loss keeps the requirements met. |
| the bot's choice shown to the player | `PileResult.labels` | The label of #1320, such as "Named Navigation". It states the choice, not its result. |
| a skill dot, `[SD]` | `PilePersonnel.skillDots` | One per skill line of a personnel: "2 Treachery" is one dot. |
| a personnel cannot use its abilities | `PlayState.abilitiesOff`, `PilePersonnel.printed` | Dereliction of Duty. Every check reads the printed skills and attributes, with no gain. |
| the player's side of the table, as the pile reads it | `PileTable`, `PileMission`, `PileShip` in `pile/model.ts` | The headquarters, the completed missions, the hand size, the dilemmas beneath the mission, the turn; the mission's type, points and span; the ship's Range, Weapons and Shields. |
| lasting damage, with the weights of #1320 | `lastingDamage`, `DAMAGE_WEIGHTS` in `pile/model.ts` | A kill, a hold in the core, a move off the attempt, a personnel in the bot's brig and each personnel aboard a lost ship count 1, a return to the hand 0.75, a stop 0. |
| Chula: The Game on the mission, and a stack that starts with it | `PileAttempt.gameOnMission`, `PlayState.gameCopies`, `DilemmaModel.leads` | Before a dilemma whose title begins with "Chula", each copy on the mission stops one random unstopped personnel; a copy in the stack adds to them and goes onto the mission, not beneath it. When the draw holds a copy, every stack the search builds starts with one copy (#1282, #1507). |
| the player's choice in Chula: Pick One to Save Two | `PileAttempt.choice` | `'best'` (the default) or `'random'`. |
| present with, in a play of the pile bot | `PileAttempt.livePartners`, `PlayState.settleBeforeDilemma` | The partner gains of #1357: the play settles them again before each dilemma, after the Game's stops, and the requirements check and the player's choices settle them against the personnel they test. |
