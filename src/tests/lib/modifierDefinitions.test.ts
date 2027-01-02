// Issue #2000: the modifier rows moved from `modifiers/titles/` into the card definitions. `MODIFIER_ROWS` holds the
// rows it held before, each with the outputs it gave (`modifierRowShapes.json`, recorded on `main` before the move).
// The tables are built from the card data, so an update of `cards_with_processed_columns.txt` changes them: check
// the change, then record the shapes again with `MODIFIER_ROW_SHAPES=record yarn test modifierDefinitions`.
import { existsSync, writeFileSync } from 'fs';
import { join } from 'path';
import recorded from '../fixtures/modifierRowShapes.json';
import { rowShapesOf, shapeContexts } from '../fixtures/modifierRowShapes';
import { expectSameRegistry } from '../fixtures/registryEquality';
import { MODIFIER_ROWS, modifierTitles, rowsByTitle, spanOf, type ModifierRow, type Quantity } from '../../lib/modifiers';
import type { ViewCard } from '../../lib/tableView';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ORDER_FREE =
  'the amounts are summed and then floored, a permission is read on the play of its own card (`forbiddenBy`), ' +
  '`modifierTitles` builds a map, and `spanOf` applies the set values of the core in core order, then the rows of each card in row order';

// The rows of the table's evaluators: the bot's gains and losses of a personnel's own (#2109) and the keyword changes
// (#2111), which came later, are not among the rows of the move.
// The "about to move" span rows of #2154 and #2957 came later too: `aboutToMoveSpan.test.ts` tests them. So did the stop
// immunity of #2167 (Lore The One), which `cannotBeStopped.test.ts` tests, and the guard of command of #2448 (They're
// Still Coming Through!), which `ownership.test.ts` tests, and the Consume count of #2485 (Debate Over Dinner), which
// `consume.test.ts` tests, and the attempt permission of an event on a mission card of #2481 (Biogenic Weapon), which
// `placeAttemptPermissions.test.ts` tests, and the replacement of the headquarters destination of #2487 (Finding Our
// Way), which `findingOurWay.test.ts` tests, and the play from on an event of #2517 (Watch Dog), which
// `watchDogPlayFrom.test.ts` tests.
const LATER_MOVE_ROWS = new Set([
  'Barzan Wormhole Preliminary Incursion',
  'Hawk Conn Officer',
  'Hikaru Sulu Loyal Captain',
  'Kovalaan Nebula Navigate Xindi Corridor',
  'Roganil Nebula Collect Omicron Particles',
  'Shuttlepod One Reliable Transport',
  'Shuttlepod Two Landing Craft',
  "U.S.S. Enterprise Earth's Savior",
  'U.S.S. Enterprise Superior Starship',
  'U.S.S. Rio Grande Built to Last',
  'U.S.S. Yangtzee Kiang Modified Transport',
  'Wormhole Terminus Protect Wormhole',
  'Xhosa',
  'Xhosa Sponsored Transport',
]);
const isLaterMoveRow = (r: (typeof MODIFIER_ROWS)[number]) =>
  LATER_MOVE_ROWS.has(r.title) && (!!r.changes.span || !!r.changes.quadrantWaiver);
// Oo-mox's "Each of your [Fer] personnel is attributes +1." came with its end-of-turn clause (#2190), later than the move:
// `endOfTurnEvents.test.tsx` tests it. Accession's play requirement came with its interrupt (#2401):
// `attemptingInterrupts.test.ts` tests it.
// The play requirements of Homeward Bound and Signs of Sentience came with their orders (#2402): `interruptOrders.test.ts`.
// Those of Coordinated Attack and Lustful Distraction (#2403): `interruptOrderVerbs.test.ts`. Quark's Advice's came with
// its resolve (#2538): `quarksAdviceAndCallOfTheNagus.test.ts`. Those of Worth the Price and Common Ground came with their
// resolves (#2547): `worthThePriceAndCommonGround.test.ts`. One With the Borg's came with its order (#2461):
// `commandedNotOwnedCards.test.ts`. Knowledge and Experience's came with its interrupt (#2462):
// `commandNotOwnPersonnel.test.ts`. Those of A Long Road, Fresh Tactic and Sensor Sweep came with their orders (#2603):
// `interruptOrderDownloads.test.ts`. Those of Cryptic Revelation, Symbol of Devotion and You Could Be Invaluable came
// with their orders (#2619): `interruptOrderExamines.test.ts`.
const LATER_ROWS = new Set([
  'One With the Borg',
  'Knowledge and Experience',
  'Oo-mox',
  'Accession',
  'Homeward Bound',
  'Signs of Sentience',
  'Coordinated Attack',
  'Lustful Distraction',
  "Quark's Advice",
  'Worth the Price',
  'Common Ground',
  'Bajoran Gratitude Festival',
  // The play requirement of an interrupt modelled with its 2.a row (#2561).
  'Disinterested Visitant',
  // The play requirement of an interrupt modelled with its attempt-end rows (#2671).
  'Indomitable',
  'A Long Road',
  'Fresh Tactic',
  'Sensor Sweep',
  'Cryptic Revelation',
  'Symbol of Devotion',
  'You Could Be Invaluable',
  // The play requirements of the Range orders (#2624): `rangeOrders.test.ts`.
  'Quantum Slipstream Drive',
  'Opportunity Seized',
  // The play requirement of Means of Control, modelled with its attempt row (#2642): `captiveInterrupts.test.ts`.
  'Means of Control',
  // The play requirements of the selection interrupts (#2611): `changeOfHeart.test.ts` and `shroudedInLight.test.ts`.
  'Change of Heart',
  'Shrouded in Light',
  // Kevin Uxbridge's, with its order (#2638): `pointInterrupts.test.ts`.
  'Kevin Uxbridge',
  // The play requirement of Slithering Escape, modelled with its prevent (#2616): `aboutToKillInterrupts.test.ts`.
  'Slithering Escape',
  // The play requirement of Ambitious Intellect, the cost of its two abilities (#2637): `killedAndReturnedInterrupts.test.ts`.
  'Ambitious Intellect',
  // The play requirement of the interrupt of step 5.b (#2672): `checkingRequirementsInterrupts.test.ts`.
  'Outlining the Stakes',
  // The play requirements of the interrupts that need {U.S.S. Equinox} (#2618): `equinoxInterrupts.test.ts`.
  'Left with No Choice',
  'Triquadric Algorithms',
  // The play requirements of Cultist Attack and Rebuilding the Fleet, with their orders (#2639):
  // `interruptOrderDiscardPile.test.ts`.
  'Cultist Attack',
  'Rebuilding the Fleet',
  // The play requirements of Souls of the Dead, The Prophets' Guidance and Diversionary Tactics, with their orders (#2604):
  // `interruptOrderPiles.test.ts`.
  'Souls of the Dead',
  "The Prophets' Guidance",
  'Diversionary Tactics',
  // The play requirements of Cold Calculations, Surprise Snag and And Raise You, modelled with their triggers (#2645):
  // `chosenDilemmaCards.test.ts`, `aboutToDrawCards.test.ts` and `raiseAndHeartInterrupts.test.ts`.
  'Cold Calculations',
  'Surprise Snag',
  'And Raise You',
  // All-Out War's "Lose 5 points to play" (#2652), with its play row: `klingonCombatEvents.test.ts`.
  'All-Out War',
  // The play requirements of My Patience Has Limits and Lasting Peace, with their orders (#2620):
  // `interruptOrderPilesB.test.ts`.
  'My Patience Has Limits',
  'Lasting Peace',
  // The play requirement of For Cardassia!, with its response (#2644): `completionAndFailInterrupts.test.ts`.
  'For Cardassia!',
  // The play requirements of Ruling Council and Forcing Their Way, with their orders (#2605): `ownTableInterrupts.test.ts`.
  'Ruling Council',
  'Forcing Their Way',
  // The play requirements of Enduring Love and Emergency Repairs, with their orders (#2623):
  // `ownTableInterrupts16b.test.ts`.
  'Enduring Love',
  'Emergency Repairs',
  // The play requirement of Silent Strike, with its order (#2738): `silentStrike.test.ts`.
  'Silent Strike',
  // The ship rows of "the first mission you completed this game" and a Damage row (#2968):
  // `shippedDeckModifiers10a1.test.ts`.
  'Columbia The Second Warp Five Ship',
  'Travis Mayweather Space Boomer',
  'Vidiian Grappling Claw',
  // The rows of an order's kept choice (#3054): `keptChoiceOrders.test.ts`.
  'Benjamin Sisko Outlaw',
  'Marouk Placing Orders',
  // The Strength +1 "while in combat" of four Hand Weapons (#3066): `strengthInCombat.test.ts`.
  'Bajoran Phaser Pistol',
  'Resistance Rifle',
  'TR-116 Rifle',
  'Vidiian Harvester',
  // The Strength +1 "while in combat" and the gain of Hand Weapon of Satan's Robot (#3067): `inCombatOrEngagement.test.ts`.
  "Satan's Robot Dangerous Minion",
  // The attributes of the costliest event of the core (#3091): `shippedDeckBatch22c.test.ts`.
  'Morik',
  // The staffing requirements and the attributes of a staffed ship (#3271): `staffingChanges.test.ts`.
  'Special Modifications',
  'Wyatt Reno Defiant Helmsman',
  // The play requirement of Central Plexus (#3275): `centralPlexus.test.ts`.
  'Central Plexus',
  // The play requirement of Singular Purpose (#3276): `singularPurpose.test.ts`.
  'Singular Purpose',
]);
// The play requirement of a title whose other rows the move recorded (#2968): `shippedDeckModifiers10a1.test.ts`.
const LATER_PLAY_ROWS = new Set(['Biological Distinctiveness']);
// The Weapons +1 in an engagement of a title whose other row the move recorded (#3067): `inCombatOrEngagement.test.ts`.
const LATER_SHIP_ROW_ROWS = new Set(['I.K.S. Chontay On the Hunt']);
const TABLE_ROWS = MODIFIER_ROWS.filter(
  (r) =>
    !r.changes.selfGain &&
    !r.changes.skillLoss &&
    !r.changes.keywords &&
    !r.changes.icons &&
    // What staffs a ship by its own text (#2840): `shipWhileAboard.test.ts`.
    !r.changes.staffedByTitle &&
    // What makes a personnel the Commander of the ship he is aboard (#3091): `shippedDeckBatch22c.test.ts`.
    !r.changes.commandsShipAboard &&
    // A ship's begin of an engagement at a headquarters mission (#3068): `combatEngagementOrders.test.ts`.
    !r.changes.hqEngagement &&
    !r.changes.regions &&
    !r.changes.stop &&
    !r.changes.loseCommand &&
    !r.changes.playFrom &&
    r.changes.consume === undefined &&
    !r.changes.hqPlacement &&
    !r.changes.beneath &&
    // A mission's points (#2926), a function of its own context: `missionsShippedDecks17c1.test.ts`.
    !r.changes.points &&
    // A mission's attribute requirements (#2928), a counted change of its own context: `missionsShippedDecks17c3.test.ts`.
    !r.changes.requirementAttributes &&
    // A standing protection from dilemmas (#2920): `mullibokProtection.test.ts`.
    !r.changes.byDilemmas &&
    // A change of the selections of a faced dilemma (#2827): `facedSelections.test.ts`.
    !r.changes.facedSelection &&
    // The personnel that count as in combat for a keyword's cards (#3272): `asIfInCombat.test.ts`.
    !r.changes.asIfInCombat &&
    // A ship's move to a different mission (#3283): `chaoticSpace.test.ts`.
    !r.changes.move &&
    !(r.source === 'missionCard' && r.changes.attempt) &&
    !isLaterMoveRow(r) &&
    !(LATER_PLAY_ROWS.has(r.title) && r.changes.play) &&
    !(LATER_SHIP_ROW_ROWS.has(r.title) && r.source === 'shipRow') &&
    !LATER_ROWS.has(r.title),
);

if (process.env.MODIFIER_ROW_SHAPES === 'record') {
  const titles = [...new Set(TABLE_ROWS.map((r) => r.title.toLowerCase()))];
  const rows = rowShapesOf(TABLE_ROWS, shapeContexts(titles));
  const text = `{\n "titles": ${JSON.stringify(titles)},\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]\n}\n`;
  writeFileSync(join(process.cwd(), 'src/tests/fixtures/modifierRowShapes.json'), text);
}

// The nine titles whose attribute row of a function became a gain row of plain data (#2110), which the table reads
// with the same numbers (`attributeModels*.test.ts`, the equivalence of `modifiers.test.ts`).
//
// Three recorded digests changed with the icon changes of the core (#2570): Slar Gorn, Jonathan Archer Defiant
// Commander and Watch Dog read the [AU] of a personnel, which Unimatrix Zero in the core of a context now gives
// (`iconChanges.test.ts`).
const NOW_GAIN_ROWS = [
  'Akorem Laan Revered Poet',
  'Bruce Maddox Chair of Robotics',
  'Jadzia Dax Communications Staffer',
  'Jadzia Dax Sworn Ally',
  'Motura Eminent Sculptor',
  'Nadia Myers',
  'Quark Little Green Man',
  "S'rrel",
  'Stefan DeSeve Disillusioned Expatriate',
];

describe('the modifier rows after their move into the card definitions (#2000)', () => {
  it('hold the rows of before, each with the outputs it gave', () => {
    const now = rowShapesOf(TABLE_ROWS, shapeContexts(recorded.titles));
    expectSameRegistry(
      recorded.rows.filter((r) => !NOW_GAIN_ROWS.includes(r.title)),
      now,
      { orderFree: ORDER_FREE },
    );
  });

  it('leaves no row in `modifiers/titles/`', () => {
    expect(existsSync(join(process.cwd(), 'src/lib/modifiers/titles'))).toBe(false);
  });
});

// The order of the rows (#2000). Changes are summed and then floored, so no order of the titles matters, except for
// the set values, which `spanOf` applies before the reductions whatever the order of the core.
describe('the order of the modifier rows (#2000)', () => {
  const card = (id: string, name: string, row: Record<string, unknown>) =>
    ({ id, title: name, type: row.type, row: { originalName: name, ...row }, placedOn: [] }) as unknown as ViewCard;
  // A move of 4 + 0 between two space missions of one quadrant, by a ship of cost 3.
  const from = card('from', 'Invented Mission One', { type: 'mission', missiontype: 's', quadrant: 'a', span: '4' });
  const to = card('to', 'Invented Mission Two', { type: 'mission', missiontype: 's', quadrant: 'a', span: '0' });
  const ship = card('ship', 'Invented Ship', { type: 'ship', cost: '3' });
  const shadows = card('shadows', 'Shadows of the Night', { type: 'event' });
  const hurried = card('hurried', 'Hurried Departure', { type: 'event' });

  it('Shadows of the Night sets the total before Hurried Departure takes 3 off, in either order of the core', () => {
    expect(spanOf(from, to, ship, [])).toBe(4);
    expect(spanOf(from, to, ship, [shadows])).toBe(5);
    expect(spanOf(from, to, ship, [hurried])).toBe(1);
    // The total of 4 becomes 5, and 3 comes off what it set; the other way round it would be 5.
    expect(spanOf(from, to, ship, [shadows, hurried])).toBe(2);
    expect(spanOf(from, to, ship, [hurried, shadows])).toBe(2);
  });

  it('the rows in the reverse order of the titles give the same rows by title and the same titles', () => {
    const titles = [...new Set(MODIFIER_ROWS.map((r) => r.title))];
    const reversed: ModifierRow[] = [...titles].reverse().flatMap((t) => MODIFIER_ROWS.filter((r) => r.title === t));
    const sorted = (m: ReadonlyMap<string, readonly ModifierRow[]>) => [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
    expect(sorted(rowsByTitle(reversed))).toEqual(sorted(rowsByTitle(MODIFIER_ROWS)));
    const quantities: Quantity[] = [
      'integrity',
      'cunning',
      'strength',
      'range',
      'weapons',
      'shields',
      'span',
      'quadrantWaiver',
      'skills',
      'play',
      'playPlace',
      'attempt',
      'spendToDraw',
      'selfGain',
      'skillLoss',
      'keywords',
      'icons',
      'staffedByTitle',
      'staffing',
      'commandsShipAboard',
      'hqEngagement',
      'regions',
      'stop',
      'loseCommand',
      'consume',
      'hqPlacement',
      'beneath',
      'points',
      'requirementAttributes',
      'byDilemmas',
      'facedSelection',
      'asIfInCombat',
      'move',
    ];
    expect(new Set(modifierTitles(quantities).keys())).toEqual(new Set(titles.map((t) => t.toLowerCase())));
  });
});
