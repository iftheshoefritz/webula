// Issue #1998: the "when you play" rows, the events' resolve rows and the orders moved into the card definitions
// of `src/lib/cards/`. Each registry holds the rows it held before (`effectStepEquivalence.json`, recorded on `main`
// before the move with `EFFECT_STEP_EQUIVALENCE=record yarn test effectStepDefinitions`), and nothing but its
// derived index. A condition is compared by what it reads on each cost fixture table, at no place and at each
// mission slot.
import { writeFileSync } from 'fs';
import { join } from 'path';
import { costFactsOf } from '../../app/decks/practice/costFacts';
import { indexOf } from '../../lib/cards';
import { ORDER_MODELS } from '../../lib/orderModels';
import { PLAY_MODELS, playConditionOf, type PlayedAt, type PlayModel } from '../../lib/playModels';
import { RESOLVE_MODELS } from '../../lib/resolveModels';
import recorded from '../fixtures/effectStepEquivalence.json';
import { costFixtureTables } from '../fixtures/costTables';
import { expectSameRegistry } from '../fixtures/registryEquality';

const TABLES = costFixtureTables().map(([, t]) => t.table);
const PLACES: PlayedAt[] = [{}, { missionIndex: 0 }, { missionIndex: 1 }, { missionIndex: 2 }];

// A row with its functions named and its condition replaced by what it reads on each table and place.
const shapeOf = (row: object & Pick<PlayModel, 'condition'>): unknown => {
  const plain = JSON.parse(JSON.stringify(row, (_k, v) => (typeof v === 'function' ? '[function]' : v)));
  if (!row.condition) return plain;
  return {
    ...plain,
    condition: TABLES.flatMap((table) => {
      const facts = costFactsOf(table, []);
      const id = table.hand[0]?.id ?? 'none';
      return PLACES.map((at) => playConditionOf(row, facts, { id, ...at }));
    }),
  };
};

const shapes = () => ({
  play: PLAY_MODELS.map(shapeOf),
  // `prompt` (#2112) came after the recording: it moved These Are The Voyages' title out of `ResolvePrompt.tsx`.
  resolve: RESOLVE_MODELS.map(({ prompt: _prompt, ...r }) => shapeOf({ ...r, condition: undefined })),
  order: ORDER_MODELS.map(shapeOf),
});

if (process.env.EFFECT_STEP_EQUIVALENCE === 'record') {
  writeFileSync(join(process.cwd(), 'src/tests/fixtures/effectStepEquivalence.json'), `${JSON.stringify(shapes(), null, 1)}\n`);
}

type Shape = { title: string; index?: number };
const old = recorded as { play: Shape[]; resolve: Shape[]; order: Shape[] };

// The orders modelled since the move, each with the issue that added it. The recording stays as it was, so a change
// to an old row still fails; a later issue that models an order adds its row here.
const ORDERS_ADDED_SINCE: Record<string, string> = {
  'Krim Thoughtful Tactician 0': '#2026',
  'Joachim Sensible Challenger 0': '#2026',
  'Mitena Haro Planted Observer 0': '#2025',
  // The interrupts' orders (#2402), used from the hand: `interruptOrders.test.ts` tests them.
  'Alternate Identity 0': '#2402',
  'Ambitious Intellect 0': '#2637',
  'Defend It and Hope 0': '#2402',
  'Homeward Bound 0': '#2402',
  'Old Feelings 0': '#2402',
  'Flaw in the Plan 0': '#2696',
  'Left with No Choice 0': '#2618',
  'Signs of Sentience 0': '#2402',
  'Stunning Reversal 0': '#2402',
  // The interrupts' orders that download, draw or destroy (#2403): `interruptOrderVerbs.test.ts` tests them.
  'Coordinated Attack 0': '#2403',
  "Fajo's Menagerie 0": '#2403',
  'Grav-Plating Trap 0': '#2403',
  'Lustful Distraction 0': '#2403',
  // Superior Position's order (#2616): `aboutToKillInterrupts.test.ts` tests it.
  'Superior Position 0': '#2616',
  // The interrupts' orders that download or take into hand (#2603): `interruptOrderDownloads.test.ts` tests them.
  'A Long Road 0': '#2603',
  'Allies on the Inside 0': '#2603',
  'Fresh Tactic 0': '#2603',
  'If Wishes Were Horses 0': '#2603',
  'One-Upsmanship 0': '#2603',
  'Sensor Sweep 0': '#2603',
  // The interrupts' orders that examine or reveal the top of the deck, or place a commanded personnel (#2619):
  // `interruptOrderExamines.test.ts` tests them.
  'Cryptic Revelation 0': '#2619',
  'Symbol of Devotion 0': '#2619',
  'You Could Be Invaluable 0': '#2619',
  // Biological Distinctiveness's order (#2448): `ownership.test.ts` tests it.
  'Biological Distinctiveness 0': '#2448',
  // Watch Dog's order (#2516): `watchDogOrder.test.ts` tests it.
  'Watch Dog 0': '#2516',
  // Rule of Acquisition #76's return and Optimism's second and third orders (#2553): `returnAndOptimismOrders.test.ts`
  // tests them.
  'Rule of Acquisition #76 0': '#2553',
  'Optimism 1': '#2553',
  'Optimism 2': '#2553',
  // Preeminent Precision and Face Off (#2557), the first orders to change numbers: `precisionAndFaceOff.test.ts`.
  'Preeminent Precision 0': '#2557',
  'Face Off 0': '#2557',
  // Exceed Engine Output (#2559): `exceedEngineOutput.test.ts`.
  'Exceed Engine Output 0': '#2559',
  // Transwarp Conduit (#2612): `transwarpConduit.test.ts`.
  'Transwarp Conduit 0': '#2612',
  // The Range orders of 17a (#2624): `rangeOrders.test.ts`.
  'Full Throttle 0': '#2624',
  'Quantum Slipstream Drive 0': '#2624',
  'Hidden Resource 0': '#2624',
  'Opportunity Seized 0': '#2624',
  "Warrior's Resolve 0": '#2689',
  // Just Like Old Times (#2649), the first order to begin combat: `combat.test.ts`.
  'Just Like Old Times 0': '#2649',
  // Brutal Struggle and Let Honor Guide You (#2676), its by-hand note: `combat.test.ts`.
  'Brutal Struggle 0': '#2676',
  'Let Honor Guide You 0': '#2676',
  // BaH! and We Will Not Surrender (#2650), the orders that begin an engagement: `engagement.test.ts`.
  'BaH! 0': '#2650',
  'We Will Not Surrender 0': '#2650',
  // All-Out War and Born for Conquest (#2652), combat or an engagement: `klingonCombatEvents.test.ts`.
  'All-Out War 0': '#2652',
  'Born for Conquest 0': '#2652',
  // Point Blank Strike and Precise Attack (#2653), engagements with an "Otherwise": `leadershipEngagement.test.ts`.
  'Point Blank Strike 0': '#2653',
  'Precise Attack 0': '#2653',
  // Bar Brawl (#2736), a combat of cost the opponent may prevent: `barBrawl.test.ts`.
  'Bar Brawl 0': '#2736',
  // The Killers Are Here (#2737), an engagement of the ship of the paid kill: `killersAreHere.test.ts`.
  'The Killers Are Here 0': '#2737',
  // Silent Strike's order (#2738): `silentStrike.test.ts` tests it.
  'Silent Strike 0': '#2738',
  // Organ Harvesting, Culling Raid and The Will of the Collective (#2654), combat or an engagement: `capturingCombatEvents.test.ts`.
  'Organ Harvesting 0': '#2654',
  'Culling Raid 0': '#2654',
  'The Will of the Collective 0': '#2654',
  // Quick Trip's three orders (#2640): `quickTrip.test.ts`.
  'Quick Trip 0': '#2640',
  'Quick Trip 1': '#2640',
  'Quick Trip 2': '#2640',
  // Signs of Sentience's second order (#2555): `signsOfSentienceReveal.test.ts` tests it.
  'Signs of Sentience 1': '#2555',
  // Desperate Sacrifice and Moment of Triumph (#2558): `sacrificeAndTriumph.test.ts`.
  'Desperate Sacrifice 0': '#2558',
  'Moment of Triumph 0': '#2558',
  // Vorta Discipline's Order (#2646): `vortaDisciplineOrder.test.ts`.
  'Vorta Discipline 0': '#2646',
  // Vendetta and Straight and Steady (#2554): `vendettaAndStraightAndSteady.test.ts` tests them.
  'Vendetta 0': '#2554',
  'Straight and Steady 0': '#2554',
  // One With the Borg (#2461): `commandedNotOwnedCards.test.ts` tests it.
  'One With the Borg 0': '#2461',
  // Kevin Uxbridge and Quinn (#2638): `pointInterrupts.test.ts` tests them.
  'Kevin Uxbridge 0': '#2638',
  'Quinn 0': '#2638',
  // Historical Monitor (#2697): `interruptOrderVerbs.test.ts` tests it.
  'Historical Monitor 0': '#2697',
  // A Royal Welcome (#2698): `royalWelcome.test.ts` tests it.
  'A Royal Welcome 0': '#2698',
  // Broca Grovelling Lackey (#2665): `brocaGrovellingLackey.test.ts` tests it.
  'Broca Grovelling Lackey 0': '#2665',
  // Cultist Attack and Rebuilding the Fleet (#2639): `interruptOrderDiscardPile.test.ts` tests them.
  'Cultist Attack 0': '#2639',
  'Rebuilding the Fleet 0': '#2639',
  // The orders on the top or bottom of a pile, and on the dilemma pile (#2604): `interruptOrderPiles.test.ts` tests them.
  'Souls of the Dead 0': '#2604',
  "The Prophets' Guidance 0": '#2604',
  'Pooling Resources 0': '#2604',
  'Curious Companion 0': '#2604',
  'Diversionary Tactics 0': '#2604',
  'Improved Scenery 0': '#2604',
  // The second part of those orders (#2620): `interruptOrderPilesB.test.ts`.
  'My Patience Has Limits 0': '#2620',
  'Rule of Acquisition #239 0': '#2620',
  'Lasting Peace 0': '#2620',
  // An unstop, a gain of a captive's skills and two places (#2605): `ownTableInterrupts.test.ts`.
  'Ruling Council 0': '#2605',
  'Torture 0': '#2605',
  'Condition Captive 0': '#2605',
  'Forcing Their Way 0': '#2605',
  // A gain of the skills of a crew member at a space mission (#3274): `tarquinLonelyExile.test.ts`.
  'Tarquin Lonely Exile 0': '#3274',
  // Two places, a place of a ship and two orders of a ship at a span 4 mission (#2623): `ownTableInterrupts16b.test.ts`.
  'Invasive Transporters 0': '#2623',
  'Dimensional Shifting 0': '#2623',
  'Enduring Love 0': '#2623',
  'Emergency Repairs 1': '#2623',
  'Emergency Repairs 2': '#2623',
  // The order of a mission card: `missionsShippedDecks17a2.test.ts`.
  'Genesis Planet Analyze Unstable World 0': '#2857',
  // Orders that kill their own card or take a personnel from the discard pile (#3043): `discardPileOrders.test.ts`.
  'Yassim Vocal Martyr 0': '#3043',
  'Macius 0': '#3043',
  'Ke Hovath The Sirah 0': '#3043',
  'Borum Selfless Hero 0': '#3043',
  // Orders each turn: a removal, a Damage card, a card on the deck (#3044): `ordersEachTurn18a3.test.ts`.
  'Dukat Pah-Wraith Puppet 0': '#3044',
  'Charles Tucker III Damaged Engineer 0': '#3044',
  'U.S.S. Defiant Stolen Warship 0': '#3044',
  // Orders on the bot's dilemma pile (#2841): `botDilemmaPile20b.test.ts`.
  'Malcolm Reed Weapons Expert 0': '#2841',
  'Assimilated Transport 0': '#2841',
  // Orders on the cards beneath Ferenginar (#3042): `ferenginarOrders.test.ts`.
  'Ishka Moogie 0': '#3042',
  'Zek The Grand Nagus 0': '#3042',
  'Nog Drill Instructor 0': '#3042',
  // Orders on a Harbinger dilemma, a card on an event and the revealed interrupts (#3053): `ordersShippedDecks18b3.test.ts`.
  'Jane Taylor 0': '#3053',
  'Susan Khouri Humane Caregiver 0': '#3053',
  'Edward Jellico Brusque Martinet 0': '#3053',
  // Orders with a new cost (#3052): `droneAndTopOfDeckOrders.test.ts`.
  'Seven of Nine Part of the Greater Whole 0': '#3052',
  "Locutus' Borg Cube 0": '#3052',
  'Andro 0': '#3052',
  // Orders that change their own card, and an examine count (#3051): `selfChangeOrders.test.ts`.
  'Four of Twelve Standardization Drone 0': '#3051',
  "I.S.S. Avenger Admiral's Ship 0": '#3051',
  'Kilana Dissembling Envoy 0': '#3051',
  // Orders on a captive and on the whole hand (#3055): `captiveAndHandOrders.test.ts`.
  'Markus Forbes Extraction Specialist 0': '#3055',
  'Yelgrun Blunt Negotiator 0': '#3055',
  // Orders with a beam and a ship from the discard pile (#3056): `beamAndDiscardShipOrders.test.ts`.
  'Robin Lefler Mission Specialist 0': '#3056',
  'Joaquin Superhuman Lieutenant 0': '#3056',
  // Orders with a choice kept until the order is executed again (#3054): `keptChoiceOrders.test.ts`.
  'Benjamin Sisko Outlaw 0': '#3054',
  'Marouk Placing Orders 0': '#3054',
  // Orders that begin an engagement at this mission and combat involving this personnel (#3068):
  // `combatEngagementOrders.test.ts`.
  "Limara'Son Fierce Soldier 0": '#3068',
  'Metreon Cloud Engage Enemy Ship 0': '#3068',
  // #3070: the order of `combatAftermath.test.ts`.
  'Omnipotent Armament 0': '#3070',
  // #3275: the place from one ship aboard another of `centralPlexus.test.ts`.
  'Central Plexus 0': '#3275',
};
const orderKey = (o: Shape) => `${o.title} ${o.index}`;
// The play models since the move, each with the issue that added it: a card whose `module` path became a row. In the
// order of the card definitions; `whenPlayedDrawOrDownload.test.ts` tests those of #2785, and
// `whenPlayedPlacesRevealsTakes.test.ts` those of #2874.
const PLAYS_ADDED_SINCE: Record<string, string> = {
  // #3111: the draw of the keyword Ritual, `ritualDraw.test.ts`.
  'Shadows of the Night': '#3111',
  // #3276: the name of a personnel at play, `singularPurpose.test.ts`.
  'Singular Purpose': '#3276',
  // #2878: the "When you play" clauses of `whenPlayedHeadquartersAboardShip.test.ts`.
  'Leonardo da Vinci Renaissance Man': '#2878',
  // #2873: the "When you play" effects of `whenPlayedDestroyDownloadPlace.test.ts`.
  'Khan Noonien Singh Superior Sleeper': '#2873',
  // #2954: the region named at play, `attemptBeginsRequirements.test.ts`.
  'Wixiban Old Friend': '#2954',
  // #2876: the "When you play" downloads of `whenPlayedPickBounds.test.tsx`.
  'Third Neonatal Drone': '#2876',
  'Fourth Neonatal Drone': '#2876',
  // #2849: the "When you play" downloads of `whenPlayedDownloadsWithChoices.test.ts`.
  'First Unstable': '#2849',
  // #3090: the effects of an optional play cost, `optionalCostEffects22b.test.ts`.
  'Jeffrey Pierce On The Edge': '#3090',
  'Rata Profiteer': '#2874',
  // #2909: the "When you play" places of `whenPlayedPlaceFromHandAndDeck.test.ts`.
  'U.S.S. Voyager Home Away From Home': '#2909',
  // #2902: the "When you play" changes and score of `whenPlayedTurnChangesAndScore.test.ts`.
  'Stadi Focused': '#2902',
  'Charles Whatley Professional Admiral': '#2878',
  'Jaresh-Inyo Federation President': '#2878',
  // #2872: the "When you play" costs of `whenPlayedCostEffects.test.ts`.
  'Broca "Leader" of the Cardassian Union': '#2872',
  // #2910: the "When you play" clauses of `whenPlayedReturnAndDiscardPile.test.ts`.
  'Koral Dour Smuggler': '#2910',
  'U.S.S. Enterprise-D Humanitarian Envoy': '#2873',
  // #2848: the "When you play" downloads of `whenPlayedDownloads.test.ts`.
  'Lwaxana Troi Psychic Tutor': '#2848',
  // #2841: Worf's examine of the bot's dilemma pile, of `botDilemmaPile20b.test.ts`.
  'Worf Principled Warrior': '#2841',
  'Jean-Luc Picard Battleship Captain': '#2785',
  'Logan Black': '#2848',
  'Fontaine Enigmatic Rebel': '#2849',
  'Homeward Bound': '#2507',
  'Gint Avaricious Author': '#2876',
  Toq: '#2872',
  'Crom Open-minded': '#2875',
  Simmons: '#2785',
  'Seven of Nine Undercover Operative': '#2785',
  Emanations: '#3111',
  'Juel Ducane Above Reproach': '#2910',
  // #2875: the "When you play" counts of `whenPlayedMissionCoreCounts.test.ts`.
  "B'Etor Ambitious Renegade": '#2875',
  // All-Out War's "Lose 5 points to play" (#2652): `klingonCombatEvents.test.ts`.
  'All-Out War': '#2652',
  'Guinan Listener': '#2902',
  Hophalin: '#2785',
  'Nadirum Grim Reaper': '#2785',
  'Dereth Justifying the Means': '#2785',
  'Drapanas Outbreak Historian': '#2875',
  // #2877: the "When you play" clauses of `whenPlayedCountsAndChoices.test.ts`.
  'Amaros Freedom Fighter': '#2877',
  'Holding Cell': '#2696',
  // #2879: the "When you play" take of `whenPlayedRemovedBack.test.ts`.
  'Benjamin Sisko Man of Two Worlds': '#2879',
  'Dukat Cardassian Representative': '#2848',
  'Trellium-D': '#2872',
  'Klingon Tea Ceremony': '#3111',
  'Alvera Tree Ritual': '#3111',
  'Kathryn Janeway Regretful Leader': '#2848',
  // #2903: the "When you play" clauses of `whenPlayedDiscardPileAndShip.test.ts`.
  'Kira Nerys Lela': '#2903',
  'U.S.S. Bellerophon Conference Host': '#2909',
  'Lojal Investigative Ambassador': '#2903',
  'Kathryn Janeway Wry Admiral': '#2849',
  'Nel Apgar Temperamental Researcher': '#2785',
  'Vash Treasure Hunter': '#2874',
  'Li Nalas Legend of Bajor': '#2785',
  // #2903: the "When you play" clauses of `whenPlayedDiscardPileAndShip.test.ts`.
  "Ranjen Koral Student of B'hala": '#2903',
  "Nu'Daq Tenacious Rival": '#2903',
  'Ocett Dogged Rival': '#2910',
  'Mark Jameson Senior Mission Specialist': '#2849',
  // #3089: the effects of an optional play cost, `optionalCostEffects.test.ts`.
  'Spock Flirting with Danger': '#3089',
  // #2912: the "When you play" clauses of `whenPlayedDiscardPlayAndDilemmaReturn.test.ts`.
  'Benjamin Sisko Master Chef': '#2912',
  'William Gardner': '#2909',
  'Winn Adami Uneasy Shepherd': '#2849',
  'Regency 1 Alliance Flagship': '#2877',
  'Code of the Ushaan': '#3111',
  'Quark True Ferengi': '#2849',
  'Ruk Old One Servitor': '#2902',
  Kol: '#2909',
  'Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue': '#2785',
  // #3089: the effects of an optional play cost, `optionalCostEffects.test.ts`.
  'James T. Kirk Dubious Duplicate': '#3089',
  'Ilia Probing Simulacrum': '#2872',
  'Deal With the Count Man': '#2483',
  // #2911: the "When you play" clauses of `whenPlayedSearchAndChoice.test.ts`.
  'Kira Nerys Rescuer': '#2911',
  'Orfil Quinteros': '#2877',
  // #3089: the effects of an optional play cost, `optionalCostEffects.test.ts`.
  'Areel Shaw': '#3089',
  'Hikaru Sulu Senior Helmsman': '#3089',
  'James T. Kirk Highly-Decorated Captain': '#3089',
  // #3090: the effects of an optional play cost, `optionalCostEffects22b.test.ts`.
  "Janice Rand Captain's Yeoman": '#3090',
  'Spock Science Officer': '#3090',
  'Nanu Ari': '#2874',
  'The Doctor Emergency Command Hologram': '#2849',
  // #2912: the "When you play" clauses of `whenPlayedDiscardPlayAndDilemmaReturn.test.ts`.
  'Sarek Logical Being': '#2912',
  // #3090: the effects of an optional play cost, `optionalCostEffects22b.test.ts`.
  'Benjamin Finney Bitter Records Officer': '#3090',
  Heler: '#2785',
  'Pavel A. Chekov Experienced Adept': '#2902',
  // #2903: the "When you play" clauses of `whenPlayedDiscardPileAndShip.test.ts`.
  'Hikaru Sulu Experienced Helmsman': '#2903',
  'Willard Decker Recommended Replacement': '#2910',
  // #2913: the gained text of `kirkExperiencedCommander.test.ts`.
  'James T. Kirk Experienced Commander': '#2913',
  'Quark Vastly Outnumbered': '#2848',
  // `removedOnCommandLost.test.tsx` tests it.
  Pemberton: '#2457',
  'Self-Replicating Roadblock': '#2114',
  'Uhura Experienced Technician': '#2848',
  'Kortar Slayer of Gods': '#2912',
  Obol: '#2909',
  'Charles Tucker III Horse Trader': '#2848',
  'Ajur Temporal Thief': '#2911',
  'Boratus Temporal Thief': '#2911',
  'Kira Nerys Defiant Leader': '#2873',
  // #3090: the effects of an optional play cost, `optionalCostEffects22b.test.ts`.
  'Helen Noel Enterprise Psychiatrist': '#3090',
  'Vash Duplicitous Damsel': '#2849',
  'Playing by the Rules': '#3111',
  'Spock Statesman': '#2785',
};
// The resolve models since the move, each with the issue that added it: `tackingAndChristening.test.ts` and
// `kosstAmojanAndDisruptivePresence.test.ts`, `tripToRomulusAndWakenSuperiorSleeper.test.ts` and
// `quarksAdviceAndCallOfTheNagus.test.ts`, `worthThePriceAndCommonGround.test.ts` and `fieldStudiesAndRescueCaptives.test.ts` test them.
const RESOLVES_ADDED_SINCE: Record<string, string> = {
  'Tacking Into the Wind': '#2530',
  Christening: '#2530',
  'Invocation of Kosst Amojan': '#2531',
  'Disruptive Presence': '#2531',
  'How Would You Like a Trip to Romulus?': '#2537',
  'Waken Superior Sleeper': '#2537',
  "Quark's Advice": '#2538',
  'Call of the Nagus': '#2538',
  'Common Cause': '#2544',
  'Worth the Price': '#2547',
  'Common Ground': '#2547',
  'Common Purpose': '#2545',
  'Field Studies': '#2548',
  'Rescue Captives': '#2548',
  'At What Cost?': '#2543',
  'Bajoran Gratitude Festival': '#2543',
};
// The rows recomposed since the move, each with the issue that changed its shape and not its behaviour (its own tests
// keep that): a recorded row of another title still fails on a change.
const RESOLVES_RECOMPOSED_SINCE: Record<string, string> = {
  'Vidiian Organ Bank': '#2302',
  'The Crossing': '#2302',
  'Second Edition': '#2294',
  'Days of Atonement': '#2297',
  "Order of the Bat'leth": '#2297',
  "That's the Last Time": '#2297',
  'Downfallen Civilization': '#2297',
  'These Are The Voyages': '#2297',
  'Miracle Working': '#2297',
};
// #2296 moved every order's cost onto the cost steps (`src/lib/costSteps.ts`): a row recomposed by #2296 alone is
// compared less its cost, whose own tests keep its behaviour.
const ORDERS_RECOMPOSED_SINCE: Record<string, string> = {
  'Damar Ambitious Glinn 0': '#2296, #2297',
  'Finding Our Way 0': '#2296, #2297',
  'Four of Nine Heuristics Drone 0': '#2296',
  'Indebtedness 0': '#2296, #2297',
  'Henry Archer Trailblazing Engineer 0': '#2296, #2297',
  'Rule of Acquisition #6 0': '#2296',
  'Charles Tucker III Horse Trader 0': '#2296',
  'Optimism 0': '#2296, #2297',
  'Revised Doctor Mass Murderer 0': '#2296, #2297',
  'Stewart Rivers Patriotic Engineer 0': '#2296, #2297',
  'Anij Guiding Light 0': '#2296',
  'Seven of Nine Efficient Analyst 0': '#2296',
  'Seven of Nine Efficient Analyst 1': '#2302, #2296',
  'Foresight 0': '#2296',
  'Borg Nanoprobes 0': '#2296, #2297',
  'Dukat Cardassian Representative 0': '#2296, #2297',
  'Renewal Scroll 0': '#2295, #2296',
  'Harry Kim Diligent Ensign 0': '#2296, #2297',
  "B'Elanna Torres Straightforward Engineer 0": '#2296, #2297',
  'Furel Resistance Scout 0': '#2296',
  'Data From the City of Rateg 0': '#2296',
  // #2877: its count for each completed mission is the `perMission` count of a download.
  'Sulan Chief Surgeon 0': '#2296, #2877',
  'Geordi La Forge Battleship Engineer 0': '#2296, #2297',
  'Geordi La Forge Chief Engineer 0': '#2296, #2297',
  'Brunt FCA Liquidator 0': '#2296, #2297',
  'Starship Defiant Ripe for the Taking 0': '#2296, #2297',
  "They're Still Coming Through! 0": '#2296',
  'Roger Korby A Shadow of His Former Self 0': '#2296',
  'Two of Nine Transtator Drone 0': '#2296, #2297',
  'Three of Nine Tactician Drone 0': '#2296, #2297',
};
const COST_STEPS = '#2296';
const PLAYS_RECOMPOSED_SINCE: Record<string, string> = {
  'Harry Kim Remorseful Survivor': '#2293',
  'Lenara Kahn Wormhole Theorist': '#2293',
  "Keiko O'Brien Botanist": '#2293',
  'U.S.S. Enterprise Where She Belongs': '#2294',
  'Enabran Tain "Retired" Spymaster': '#2297',
  Borven: '#2297',
  'Damar Martyred Outlaw': '#2297',
  'Elim Garak Imposing Patriot': '#2297',
  'Jake Sisko Reporter Behind the Lines': '#2297',
  'Kira Nerys Reformed Collaborator': '#2297',
  'Leeta Rebel Supporter': '#2297',
  Marris: '#2297',
  'Natima Lang Professor of Political Ethics': '#2297',
  'Odo Wayward Link': '#2297',
  'Quark Resistance Informant': '#2297',
  Rekelen: '#2297',
  'Rom Undercover Spy': '#2297',
  'Tekeny Ghemor Prominent Official': '#2297',
  'Tora Ziyal Beloved Daughter': '#2297',
  'Yassim Vocal Martyr': '#2297',
  'Niala Intelligence Asset': '#2297',
};

describe('the registries hold the same rows after their move into the card definitions (#1998)', () => {
  const now = shapes() as typeof old;

  it('the play models: the rows recorded before the move, each condition by what it reads', () => {
    expect(now.play.filter((p) => p.title in PLAYS_ADDED_SINCE).map((p) => p.title)).toEqual(Object.keys(PLAYS_ADDED_SINCE));
    const recomposed = (p: Shape) => p.title in PLAYS_RECOMPOSED_SINCE;
    expect(
      now.play
        .filter(recomposed)
        .map((p) => p.title)
        .sort(),
    ).toEqual(Object.keys(PLAYS_RECOMPOSED_SINCE).sort());
    expectSameRegistry(
      old.play.filter((p) => !recomposed(p)),
      now.play.filter((p) => !(p.title in PLAYS_ADDED_SINCE) && !recomposed(p)),
      {
        orderFree: '`playModelOf` reads by title, one model per title',
      },
    );
  });

  it('the resolve models', () => {
    expect(
      now.resolve
        .filter((r) => r.title in RESOLVES_ADDED_SINCE)
        .map((r) => r.title)
        .sort(),
    ).toEqual(Object.keys(RESOLVES_ADDED_SINCE).sort());
    const recomposed = (r: Shape) => r.title in RESOLVES_RECOMPOSED_SINCE;
    expect(
      now.resolve
        .filter(recomposed)
        .map((r) => r.title)
        .sort(),
    ).toEqual(Object.keys(RESOLVES_RECOMPOSED_SINCE).sort());
    expectSameRegistry(
      old.resolve.filter((r) => !recomposed(r)),
      now.resolve.filter((r) => !(r.title in RESOLVES_ADDED_SINCE) && !recomposed(r)),
      {
        orderFree: '`resolveModelOf` reads by title, one model per title',
      },
    );
  });

  it('the orders, each with its index', () => {
    const added = now.order.filter((o) => orderKey(o) in ORDERS_ADDED_SINCE);
    expect(added.map(orderKey).sort()).toEqual(Object.keys(ORDERS_ADDED_SINCE).sort());
    const recomposed = (o: Shape) => orderKey(o) in ORDERS_RECOMPOSED_SINCE;
    expect(now.order.filter(recomposed).map(orderKey).sort()).toEqual(Object.keys(ORDERS_RECOMPOSED_SINCE).sort());
    // A row whose cost alone moved onto the cost steps is compared less its cost.
    const costOnly = (o: Shape) => ORDERS_RECOMPOSED_SINCE[orderKey(o)] === COST_STEPS;
    const kept = (o: Shape): Shape => (costOnly(o) ? ({ ...o, cost: undefined } as Shape) : o);
    const compared = (o: Shape) => !recomposed(o) || costOnly(o);
    expectSameRegistry(
      old.order.filter(compared).map(kept),
      now.order.filter((o) => !(orderKey(o) in ORDERS_ADDED_SINCE) && compared(o)).map(kept),
      {
        titleOf: orderKey,
        orderFree: '`orderModelOf` reads by title and index',
      },
    );
  });

  it('the fixture tables make some condition hold and some fail', () => {
    const statuses = new Set(now.play.flatMap((p) => ((p as { condition?: { status: string }[] }).condition ?? []).map((c) => c?.status)));
    expect([...statuses].sort()).toEqual(['met', 'notMet', 'unchecked']);
  });
});

describe('no row is left in the old arrays (#1998)', () => {
  it('each registry is its derived index', () => {
    expect(PLAY_MODELS).toEqual(indexOf('play'));
    expect(RESOLVE_MODELS).toEqual(indexOf('resolve'));
    expect(ORDER_MODELS).toEqual(indexOf('order'));
  });
});
