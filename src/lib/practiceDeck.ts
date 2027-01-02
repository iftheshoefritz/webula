// Hardcoded practice fixture deck used when ?fixture=1 is set in the URL.
// Format mirrors the deck export format: "<qty>\t<originalName>" per line.
export const PRACTICE_DECK_TSV = `1\tTricorder
3\tChristening *VP
2\tEnergize *VP
2\tSurprise Party
2\tTacking Into the Wind *VP
1\tAnthony Braxton Forward-thinking Recruiter
1\tBeverly Crusher Captain Picard *VP
1\tChakotay The Galaxy's Most Wanted
1\tDaniels Timeless Guardian
1\tData Lucasian Chair *VP
1\tGeordi La Forge Temporal Enforcer
1\tHarry Kim Remorseful Survivor
1\tIcheb Second Officer
1\tJean-Luc Picard Vintner
1\tJessel Housekeeper
1\tJuel Ducane Above Reproach
1\tJulian Bashir Nostalgic Doctor
1\tKathryn Janeway Regretful Leader
3\tMarris
1\tMiral Paris Daughter of B'Elanna
1\tNaomi Wildman Astrometrics Officer
1\tNog Defiant Captain (SS)
1\tRevised Doctor Mass Murderer *VP
1\tRevised Janeway Cold-Blooded Killer *VP
1\tSeven of Nine Undercover Operative
3\tSimmons
1\tTessa Omond Temporal Conspirator
1\tWilliam T. Riker Wistful Admiral
3\tU.S.S. Relativity Federation Timeship (BP)
1\tOutclassed
1\tTemporal Conduit
3\tVault of Tomorrow
1\tStripped Down *AP
1\tBreaking the Ice
1\tTime for Action
1\tCausal Recursion
1\tPersonal Duty *VP
3\tTimescape *VP
1\tHealing Hand
1\tHonorable Pursuit
1\tSecret Identity *VP
1\tOne Step Ahead
1\tGomtuu Shock Wave *VP
1\tIntimidation
1\tIngenious Jury-rig
1\tPivotal Destiny
1\tAdopted Authority
1\tThe Dal'Rok *VP
1\tRapid Progress
1\tCounterinsurgency Program *VP
2\tPest Control
1\tChula: The Chandra *VP
2\tDead Ringer
1\tBecalmed
1\tPitching In *VP
1\tPolywater Intoxication *VP
1\tExcalbian Drama *VP
1\tInferiority *VP
1\tDivergent Goals
1\tOverindulgence
2\tNothing to Lose
1\tAdopted Authority *VP
2\tMore of Gravy Than of Grave
1\tSuspicion
1\tAdopted Authority (SS)
1\tNesting Symbiote
1\tOutmatched *VP
3\tIn Development *VP
2\tThe Alien's Graveyard
1\tMoab IV Avert Danger
1\tAngel I Track Survivors
1\tBilana System Evaluate Soliton Wave
1\tMetron Arena Resolve Standing Conflict
1\tCurnab Sector Prevent Historical Disruption (MAH)`;

// Second hardcoded practice fixture deck, used alongside PRACTICE_DECK_TSV to populate the
// reports fixture (?fixture=1 on /decks/reports) with two decks. Partially overlaps
// PRACTICE_DECK_TSV so the "Cards in common" table has rows, but differs enough that the
// comparison views aren't trivial.
export const PRACTICE_DECK_TSV_2 = `2\tCommon Cause (SS)
3\tCommon Purpose *VP
1\tHolding Cell *VP
2\tU.S.S. Enterprise-J *VP
3\tReprimand
1\tBareil Antos Selfless Scapegoat
1\tBenjamin Sisko Bold Captain
1\tElim Garak Cold-Blooded Mastermind
1\tElizabeth Lense Valedictorian
1\tGrathon Tolar Hologram Forger
1\tJabara
1\tJean-Luc Picard Compassionate Advocate
1\tJulian Bashir Medical Staffer
1\tKaga Melodious Epicure
1\tKira Nerys Ambitious Ally
1\tL.M.H. Mark I Scintillating Personality
1\tLojal Investigative Ambassador
1\tLwaxana Troi Extraordinary Ambassador
1\tMelora Pazlar Independent Personality
1\tMiles O'Brien Vastly Outnumbered
1\tNel Apgar Temperamental Researcher
1\tNog Drill Instructor
1\tOdo Stalwart Ally
1\tPaxton Reese Stellar Cartographer
1\tPersis Loyal Daughter *AP
1\tQuark Vastly Outnumbered
1\tRegana Tosh
1\tSarish Rez Ministerial Adjutant
1\tT'Rul Guarded Attache
1\tTallera Covert Isolationist
1\tTimicin Irresolute Scientist
1\tTolian Soran Renegade Scientist *VP
1\tWixiban Old Friend
1\tU.S.S. Centaur Patrolling Ship
1\tU.S.S. Enterprise-A Chariot of "God" *VP
1\tXhosa Sponsored Transport
3\tVault of Tomorrow
1\tStripped Down *AP
1\tBreaking the Ice
1\tCausal Recursion
2\tSlightly Overbooked
2\tThe Caretaker's "Guests" *VP
3\tTimescape *VP
1\tHealing Hand
1\tInfinite Diversity
2\tGomtuu Shock Wave *VP
1\tWhere No One Has Gone Before *VP
1\tIntimidation
1\tIngenious Jury-rig
1\tPivotal Destiny
1\tThe Dal'Rok *VP
1\t"Rapid Progress"
1\tThe Weak Will Perish *VP
1\tArtistic License
1\tMoral Choice *VP
2\tDead Ringer
1\tBecalmed
1\tThe Clown: Go Away (IDR)
1\tPitching In *VP
1\tPolywater Intoxication *VP
1\tExcalbian Drama *VP
1\tInferiority *VP
1\tDivergent Goals
1\tOverindulgence
2\tNothing to Lose
2\tAdopted Authority *VP
1\tDivisive Patron
3\tMore of Gravy Than of Grave
1\tSuspicion
1\tOutmatched *VP
1\tRacial Tension (FOW)
2\tIn Development *VP
1\tThe Alien's Graveyard
1\tGhosts of Reality
1\tAndorian-Tellarite Border Provoke Interstellar Incident
1\tAlpha 5 Approach Transport Crash Survivor (IDR)
1\tMouth of the Wormhole Deep Space 9 *VP
1\tVarria III Locate Missing Crewman
1\tVarria Corona Defeat Rogue Borg Vessel *VP`;

// The cards `?fixture=costs` (#1654) adds to the fixture deck: the hand gets every card but the last,
// after the hand of `?fixture=piles`, and the crewed ship's crew gets the last, a Borg personnel, so
// the player commands a Borg. Surprise Party and the Tricorder are in the hand of the piles deal already.
// Rollins, and Tacking Into the Wind of the piles hand (`card-9`, `card-10`), show a counted choice (#1695).
// Common Purpose shows a choice of personnel (#1712). Delivery Boy goes into the core, where it offers
// its use for the play of Machinations, a Temporal event of the hand (#1713): its play offers "Destroy
// Delivery Boy: −3". For the exchange of Vidiian Organ Bank, play Bridon onto the ship first, so each side
// has a [Vid] personnel. The draw deck holds the rest, for a Download.
export const PRACTICE_COSTS_TSV = `1\tBorg Nanoprobes
1\tGoran
1\tTricia Jenkins Relaxed Pilot
1\tSarish Rez Ministerial Adjutant
1\tJadzia Dax Problem Solver
1\tRollins Trusted Subordinate
1\tCommon Purpose
1\tMachinations
1\tAnnexation Drone
1\tDelivery Boy
1\tThese Are The Voyages
1\tAt What Cost?
1\tFerengi Tradition
1\tAlliance Galor
1\tType III Galor
1\tDays of Atonement
1\tSecond Edition
1\tVidiian Organ Bank
1\tBridon
1\tDanara Pel Loving Life
1\tPeak Performance`;

// The name of the card of `PRACTICE_COSTS_TSV` that goes into the crew.
export const PRACTICE_COSTS_CREW = 'Annexation Drone';

// The name of the card of `PRACTICE_COSTS_TSV` that goes into the core (#1713).
export const PRACTICE_COSTS_CORE = 'Delivery Boy';

// The names of the cards of `PRACTICE_COSTS_TSV` that join the end of the hand after the others (#1727),
// two events that resolve when played. Their ids come after every other card's, so the cards of the
// fixture before #1727 keep theirs. Ferengi Tradition (#1730), an event that removes itself from the game,
// comes after them, so the two before it keep theirs too. Alliance Galor and Type III Galor (#1744), two
// ships that discard the top of the draw deck, come next, and Days of Atonement (#1745), an event that
// discards a card from hand to draw two, then Second Edition (#1746), which downloads a copy of a commanded
// personnel (Marris and Simmons have copies in the draw deck), then Vidiian Organ Bank and two [Vid] personnel,
// Bridon and Danara Pel (#1765), then Peak Performance (#1796), a core event with a "When you play this event"
// clause, last, so every card before each keeps its id.
export const PRACTICE_COSTS_LATE_HAND = [
  'These Are The Voyages',
  'At What Cost?',
  'Ferengi Tradition',
  'Alliance Galor',
  'Type III Galor',
  'Days of Atonement',
  'Second Edition',
  'Vidiian Organ Bank',
  'Bridon',
  'Danara Pel Loving Life',
  'Peak Performance',
];
// The event `?fixture=resolving` (#1728) deals already resolving, played from that hand.
export const RESOLVING_FIXTURE_EVENT = PRACTICE_COSTS_LATE_HAND[0];

// The card `?fixture=bot-costs` (#1738) adds to the end of the hand of the `?fixture=bot` table: Ptol,
// whose play in a bot game reveals the top four cards of the bot's dilemma pile.
export const PRACTICE_BOT_COSTS_TSV = `1\tPtol`;

// The cards `?fixture=bot-orders` (#2026) adds to the crew of the `?fixture=bot` table: Krim Thoughtful Tactician and
// Joachim Sensible Challenger, whose orders act on the bot's dilemma pile. The deal then marks Moab IV (slot 0, a planet
// mission) completed, places a copy of a Chula dilemma beneath it and another on top of the bot's pile, and scores 5:
// Krim's order takes the third copy beneath Moab IV, and Joachim's reveals the top card and removes it from the game.
export const PRACTICE_BOT_ORDERS_TSV = `1\tKrim Thoughtful Tactician
1\tJoachim Sensible Challenger`;

// The cards `?fixture=bot-roadblock` (#1789) adds to the end of the hand of the `?fixture=bot` table:
// Self-Replicating Roadblock, an event that names a dilemma when it is played on a mission card; then (#2513) Ohhhh!
// Nothing Happened! and The Manheim Effect, two Temporal core events: with the first in the core, the play of the second
// offers to destroy it to name a dilemma and remove a copy of it from the bot's dilemma pile. Then (#2520) Quick Trip and
// Relative Dimensions, two Temporal interrupts: the play of either, an order or an attempt ability, puts it in the
// resolving zone, where Ohhhh! is offered before its text resolves. Relative Dimensions needs a [SF] Engineer facing a
// dilemma at a space mission, so Callaghan, one, goes at the end of the crew at Bilana System (`BOT_ROADBLOCK_CREW`).
export const BOT_ROADBLOCK_CREW = ['Callaghan'];
export const PRACTICE_BOT_ROADBLOCK_TSV = `1\tSelf-Replicating Roadblock
1\tOhhhh! Nothing Happened!
1\tThe Manheim Effect
1\tQuick Trip
1\tRelative Dimensions
1\tCallaghan`;

// The cards `?fixture=bot-select-again` (#1847) adds to the `?fixture=bot` table: Let's Try That Again,
// Shall We? at the end of the core, and Dessert Disaster at the end of the hand, the two player cards that
// change the kept roll of a planet dilemma that selects at random.
export const SELECT_AGAIN_FIXTURE_TITLE = "Let's Try That Again, Shall We?";
export const REPLACE_PICK_FIXTURE_TITLE = 'Dessert Disaster';
export const PRACTICE_BOT_SELECT_AGAIN_TSV = `1\t${SELECT_AGAIN_FIXTURE_TITLE}
1\t${REPLACE_PICK_FIXTURE_TITLE}`;

// The cards `?fixture=bot-change-of-heart` (#2611) adds to the `?fixture=bot` table: Change of Heart at the end of the
// hand, and three [Rom] personnel with no game text at the end of the crew at Bilana System (`BOT_CHANGE_OF_HEART_CREW`),
// its play requirement, so the revealed Hard of Heart at Moab IV offers it on its own button.
export const CHANGE_OF_HEART_TITLE = 'Change of Heart';
export const BOT_CHANGE_OF_HEART_CREW = ['Palteth', 'Chagrith', 'Dralvak'];
export const PRACTICE_BOT_CHANGE_OF_HEART_TSV = [CHANGE_OF_HEART_TITLE, ...BOT_CHANGE_OF_HEART_CREW]
  .map((title) => `1\t${title}`)
  .join('\n');

// The cards `?fixture=bot-resolve-choice` (#2636) adds to the `?fixture=bot` table: Delegated Assignment at the end of the
// hand, and Weyoun Hologram Inquisitor's Tool, a unique [DS9] personnel with Intelligence and no game text, at the end of
// the crew at Bilana System (`BOT_DELEGATED_CREW`). Choosing him for the revealed Covert Extraction's stop offers the
// interrupt, whose cost stops two of the crew present with him.
export const BOT_DELEGATED_CREW = ["Weyoun Hologram Inquisitor's Tool"];
export const PRACTICE_BOT_DELEGATED_TSV = ['Delegated Assignment', ...BOT_DELEGATED_CREW].map((title) => `1\t${title}`).join('\n');

// The cards `?fixture=bot-resolve-pattern` (#2685) adds to the `?fixture=bot` table: Leap of Faith at the end of the
// hand, and Winn Adami Religious Opportunist, a Vedek of cost 3, above A Pattern of Lies' 2, at the end of the crew at
// Bilana System (`BOT_LEAP_OF_FAITH_CREW`). When the revealed dilemma's roll takes that Vedek, the interrupt is offered, and
// after its use that Vedek cannot be the one chosen to be stopped.
export const BOT_LEAP_OF_FAITH_CREW = ['Winn Adami Religious Opportunist'];
export const PRACTICE_BOT_LEAP_OF_FAITH_TSV = ['Leap of Faith', ...BOT_LEAP_OF_FAITH_CREW].map((title) => `1\t${title}`).join('\n');

// The cards `?fixture=bot-rite` (#2641) adds to the `?fixture=bot` table: The Rite of Emergence at the end of the hand,
// and Jadzia Dax Problem Solver, a Host, at the end of the crew at Bilana System (`BOT_RITE_CREW`). Her chip on the
// attempt strip offers the interrupt, whose cost discards two random cards of the hand.
export const BOT_RITE_CREW = ['Jadzia Dax Problem Solver'];
export const PRACTICE_BOT_RITE_TSV = ['The Rite of Emergence', ...BOT_RITE_CREW].map((title) => `1\t${title}`).join('\n');
// The cards `?fixture=bot-tricorder` (#2788) adds to the `?fixture=bot` table: Vulcan Tricorder, an equipment, and Jonathan
// Archer Headstrong Captain, a [SF] Leadership personnel, at the end of the crew at Bilana System. While the crew faces
// the revealed dilemma, the Tricorder offers its gain to Archer alone, for a card of the hand.
export const BOT_TRICORDER_CREW = ['Vulcan Tricorder', 'Jonathan Archer Headstrong Captain'];
export const PRACTICE_BOT_TRICORDER_TSV = BOT_TRICORDER_CREW.map((title) => `1\t${title}`).join('\n');
// The cards `?fixture=bot-androids` (#2962) adds to the `?fixture=bot` table: Soong-type Android and Lal Beloved at the end
// of the crew at Bilana System (`BOT_ANDROIDS_CREW`), and three Androids at the end of the hand. While the crew faces the
// revealed dilemma, Soong-type Android offers its change, and Lal hers while the crew attempts the mission; the cost of
// each reveals the three Androids.
export const BOT_ANDROIDS_CREW = ['Soong-type Android', 'Lal Beloved'];
export const PRACTICE_BOT_ANDROIDS_TSV = [...BOT_ANDROIDS_CREW, 'Data Commanding Officer', 'Data Pinocchio', 'B-4 Dangerous Simpleton']
  .map((title) => `1\t${title}`)
  .join('\n');
// The card `?fixture=bot-counted` (#2965) adds to the `?fixture=bot` table: Stol Wealthy Cousin at the end of the crew at
// Bilana System. While the crew attempts the mission he is attributes +1 for each non-Ferengi personnel of the crew
// (limit +3), so the attempt's totals count his +3.
export const BOT_COUNTED_CREW = ['Stol Wealthy Cousin'];
export const PRACTICE_BOT_COUNTED_TSV = BOT_COUNTED_CREW.map((title) => `1\t${title}`).join('\n');
// The cards `?fixture=bot-gains` (#2964) adds to the `?fixture=bot` table: Joe Carey Next In Line and Kasidy Yates Freighter
// Captain at the end of the crew at Bilana System. The attempt has three or less dilemmas beneath Bilana System and its ship is
// staffed, so the bot's attempt counts Joe's attributes +1 and Kasidy's attributes +2, Honor and Navigation.
export const BOT_GAINS_CREW = ['Joe Carey Next In Line', 'Kasidy Yates Freighter Captain'];
// The ship of the deck that `?fixture=bot-gains` deals as the crewed ship at Bilana System (#2967), in place of U.S.S.
// Relativity: while its crew attempts a mission with fewer than four dilemmas beneath it, each [DS9] personnel of the
// crew is attributes +1, Kasidy Yates among them, so her gain in the attempt's totals is attributes +3.
export const BOT_GAINS_SHIP = 'U.S.S. Centaur Patrolling Ship';
export const PRACTICE_BOT_GAINS_TSV = [...BOT_GAINS_CREW, BOT_GAINS_SHIP].map((title) => `1\t${title}`).join('\n');
// The cards `?fixture=bot-group-gains` (#2966) adds to the `?fixture=bot` table: Three of Twelve Specialty Drone and Leonard
// H. McCoy Remarkable Man at the end of the crew at Bilana System. The player has completed no missions, so the bot's attempt
// counts McCoy's attributes +2 to each personnel of the crew, and Three of Twelve's attributes +1 to each unique one.
export const BOT_GROUP_GAINS_CREW = ['Three of Twelve Specialty Drone', 'Leonard H. McCoy Remarkable Man'];
export const PRACTICE_BOT_GROUP_GAINS_TSV = BOT_GROUP_GAINS_CREW.map((title) => `1\t${title}`).join('\n');
// The card `?fixture=bot-required-skill` (#2983) adds to the `?fixture=bot` table: Silik Chameleon at the end of the crew
// at Bilana System. While the crew faces Bynars' Password, he may discard a random card of the hand to gain Engineer or
// Programming, a skill the dilemma requires, until the end of the turn.
export const BOT_REQUIRED_SKILL_CREW = ['Silik Chameleon'];
export const PRACTICE_BOT_REQUIRED_SKILL_TSV = BOT_REQUIRED_SKILL_CREW.map((title) => `1\t${title}`).join('\n');
// The cards `?fixture=bot-mission-skills` (#2985) adds to the `?fixture=bot` table: Melora Pazlar Independent Personality
// and Richard Galen Legendary Archaeologist at the end of the crew at Bilana System, facing Bynars' Password. Each loses
// 5 points to gain: two different skills or an attribute of a personnel present for her, the skills of Bilana System's
// requirements for a personnel present for him. The score starts at 0: raise it first.
export const BOT_MISSION_SKILLS_CREW = ['Melora Pazlar Independent Personality', 'Richard Galen Legendary Archaeologist'];
export const PRACTICE_BOT_MISSION_SKILLS_TSV = BOT_MISSION_SKILLS_CREW.map((title) => `1\t${title}`).join('\n');
// The cards `?fixture=bot-kobayashi` (#3309) adds to the `?fixture=bot` table: Alvera Tree Ritual, a Ritual event, and
// Astrometrics Lab and Line of Defense, two events with no Ritual keyword, at the end of the core, facing Kobayashi Maru
// Scenario. Its reveal offers to destroy any of the three; the Resolve then kills one personnel for each non-Ritual
// event left, two with none destroyed.
export const BOT_KOBAYASHI_CORE = ['Alvera Tree Ritual', 'Astrometrics Lab', 'Line of Defense'];
export const PRACTICE_BOT_KOBAYASHI_TSV = BOT_KOBAYASHI_CORE.map((title) => `1\t${title}`).join('\n');

// The cards `?fixture=bot-resolve-return` (#2492) adds to the `?fixture=bot` table: Playing by the Rules at the end of
// the core, and Altman, a [Fed] personnel with no game text, at the end of the hand, the non-[Bor] personnel its use
// discards. Then (#2621) Essential Regrets after Altman in the hand, and Tasha Yar Tactical Officer, Integrity 7, at the
// end of the crew (`BOT_RETURN_CREW`), the personnel its use stops. Then (#2961) Sybok Fanatical Missionary after her,
// whose use removes the returning dilemma from the game.
export const PLAYING_BY_THE_RULES_TITLE = 'Playing by the Rules';
export const BOT_RETURN_CREW = ['Tasha Yar Tactical Officer', 'Sybok Fanatical Missionary'];
export const PRACTICE_BOT_RETURN_TSV = `1\t${PLAYING_BY_THE_RULES_TITLE}
1\tAltman
1\tEssential Regrets
1\tTasha Yar Tactical Officer
1\tSybok Fanatical Missionary`;

// The card `?fixture=bot-consume` (#2485) adds to the end of the hand of the `?fixture=bot` table: Debate Over Dinner,
// which the fixture's attempt places on Moab IV (`BOT_REVEAL_FIXTURES`), so the Consume of the revealed Frozen in Place
// places one less.
export const PRACTICE_BOT_CONSUME_TSV = `1\tDebate Over Dinner`;

// The card `?fixture=bot-space-seed-nanoprobes` (#2458) adds to the end of the hand of the `?fixture=bot` table: Borg
// Nanoprobes, which the fixture's attempt puts in Moab IV's away team (`BOT_REVEAL_FIXTURES`), so it is present with
// every personnel the revealed Space Seed takes command of.
export const PRACTICE_BOT_NANOPROBES_TSV = `1\tBorg Nanoprobes`;

// The card `?fixture=bot-space-seed-drone` (#2457) adds to the end of the hand of the `?fixture=bot` table: Annexation
// Drone, which the fixture's attempt puts in Moab IV's away team (`BOT_REVEAL_FIXTURES`), so the revealed Space Seed takes
// command of it.
export const PRACTICE_BOT_DRONE_TSV = `1\tAnnexation Drone`;

// The cards `?fixture=bot-overrun` (#2529) adds to the `?fixture=bot` table: Overrun at the end of the core, and ten
// [Bor] Drones with no game text at the end of the crew at Bilana System, so ten [Bor] personnel face the revealed
// Becalmed and Overrun is offered on it. Then (#2643) The First of Many and Data Laughing at the end of the hand: the
// first on a stop of a Drone while another is stopped, the second at the end of the attempt, which began with ten or
// more personnel.
export const OVERRUN_TITLE = 'Overrun';
export const BOT_OVERRUN_CREW = [
  'Allocation Drone',
  'Appraisal Drone',
  'Archival Drone',
  'Cartography Drone',
  'Continuity Drone',
  'Evaluation Drone',
  'Guidance Drone',
  'Information Drone',
  'Preservation Drone',
  'Research Drone',
];
export const BOT_OVERRUN_HAND = ['The First of Many', 'Data Laughing'];
export const PRACTICE_BOT_OVERRUN_TSV = [OVERRUN_TITLE, ...BOT_OVERRUN_CREW, ...BOT_OVERRUN_HAND].map((title) => `1\t${title}`).join('\n');

// The cards `?fixture=bot-rousing` (#2524) adds to the `?fixture=bot` table: Rousing Reminiscence at the end of the core,
// and three Dissidents at the end of the crew at Bilana System, Damar Cardassian Liberator with 2 Leadership first, so
// the bot's choice of the revealed The Oracle's Punishment draws from a pool with three Dissidents and Rousing
// Reminiscence is offered on it.
export const ROUSING_REMINISCENCE_TITLE = 'Rousing Reminiscence';
export const BOT_ROUSING_CREW = ['Damar Cardassian Liberator', 'Noram', 'Talvin'];
export const PRACTICE_BOT_ROUSING_TSV = [ROUSING_REMINISCENCE_TITLE, ...BOT_ROUSING_CREW].map((title) => `1\t${title}`).join('\n');

// The cards `?fixture=bot-ambassadors` (#2609) adds to the `?fixture=bot` table: Team of Ambassadors at the end of the
// hand, and five Diplomacy personnel at the end of the crew at Bilana System, Integrity 43 and Cunning 31 together, the
// only ones unstopped there (`BOT_AMBASSADORS_STOPPED`), so the revealed Financial Pitfall, "Unless you have 3
// Acquisition or Cunning>35, …", stops them all until Team of Ambassadors meets its Cunning requirement with Integrity.
export const TEAM_OF_AMBASSADORS_TITLE = 'Team of Ambassadors';
export const BOT_AMBASSADORS_CREW = [
  'Opaka Healer',
  "Bareil Antos Opaka's Protector",
  'Maques Cairn Delegate',
  'Benjamin Sisko The Emissary of the Prophets',
  'Aaron Conor Born Leader',
];
export const PRACTICE_BOT_AMBASSADORS_TSV = [TEAM_OF_AMBASSADORS_TITLE, ...BOT_AMBASSADORS_CREW].map((title) => `1\t${title}`).join('\n');

// The card `?fixture=bot-drills` (#1959) adds to the end of the core: Security Drills, whose cost the [Fed]
// U.S.S. Relativity of the hand pays.
export const SECURITY_DRILLS_TITLE = 'Security Drills';
export const PRACTICE_BOT_DRILLS_TSV = `1\t${SECURITY_DRILLS_TITLE}`;
// The interrupts the page's `?fixture=bot-drills` adds at the end of the hand: I Need A Little Counseling (#2401), used
// while the crew attempts the mission, to give one of them a skill of a [TNG] personnel present; then Fitting In (#2398),
// played on the revealed dilemma: every personnel of the crew is [Fut], so it offers their attributes; then Common Enemy
// (#2399), played on the revealed dilemma to make one of the crew attributes +1 for each affiliation present; then Shady
// Resources (#2598), played on the revealed dilemma for a card of the hand: the crew holds three other Treachery
// personnel to copy.
export const PRACTICE_BOT_DRILLS_HAND_TSV = '1\tI Need A Little Counseling\n1\tFitting In\n1\tCommon Enemy\n1\tShady Resources';
// The cards of #2400 the page's `?fixture=bot-drills` adds: Defragmentation Drone and Ishka Moogie at the end of the crew,
// neither with Engineer or Programming, so Bynars' Password's preview stays "Stops Data Lucasian Chair *VP"; then
// Ascertain and Rule of Acquisition #33 at the end of the hand. Security Drills on Ishka's Acquisition makes it 3, and Rule
// of Acquisition #33's "replace … Engineer with 3 Acquisition" then previews "No effect"; Ascertain stops the Drone.
// The cards of #2599 it adds after them: Cunningham Assigned to the Galley, a [SF] personnel with no Engineer or
// Programming, at the end of the crew, and He Speaks in Shale at the end of the hand, which adds Bynars' Password's cost,
// 3, to Cunningham's attributes until the end of that dilemma.
// The card of #2963 it adds last: Goval Follower of the One at the end of the crew, with no Engineer or Programming, whose
// "discard an equipment or event card from hand" the hand's events pay for attributes +2 until the end of the attempt.
export const BOT_DRILLS_CREW = ['Defragmentation Drone', 'Ishka Moogie', 'Cunningham Assigned to the Galley', 'Goval Follower of the One'];
export const PRACTICE_BOT_REQUIREMENTS_TSV = '1\tDefragmentation Drone\n1\tIshka Moogie\n1\tAscertain\n1\tRule of Acquisition #33';
export const PRACTICE_BOT_FACING_BONUS_TSV = '1\tCunningham Assigned to the Galley\n1\tHe Speaks in Shale';
export const PRACTICE_BOT_COSTS_CHANGE_TSV = '1\tGoval Follower of the One';

// The cards `?fixture=bot-responses` (#2093) adds to the `?fixture=bot` table, for the "about to" prevents of #2082:
// Relam and Revised Chakotay Imposturous First Officer at the end of the crew of the ship at Bilana System, Security
// Drills at the end of the core, and Chakotay First Officer, a card titled Chakotay, at the end of the hand, for Revised
// Chakotay's cost. The hand's events (Surprise Party, Tacking Into the Wind) pay Relam's "discard an event from hand".
// Shran In Archer's Debt (#2166), a Leadership and Officer personnel, follows at the end of the crew: Command Decisions
// can choose him, and its stop, which overcomes the dilemma, offers his "take your overcome dilemma and place it on the
// bottom of your dilemma pile". Lore The One (#2167), a Leadership personnel who "cannot be stopped" while he faces a
// dilemma, follows him: Command Decisions cannot choose him. The ids count on from the deal, so a check finds the cards
// by name.
export const BOT_RESPONSES_CREW = ['Relam', 'Revised Chakotay Imposturous First Officer', "Shran In Archer's Debt", 'Lore The One'];
export const PRACTICE_BOT_RESPONSES_TSV = `1\tRelam
1\tRevised Chakotay Imposturous First Officer
1\t${SECURITY_DRILLS_TITLE}
1\tChakotay First Officer
1\tShran In Archer's Debt
1\tLore The One`;

// The cards the page's `?fixture=bot-responses` adds after those (#2083), so every id before them stays: Rusot Proud
// Nationalist, a [Car] Officer and Treachery personnel, at the end of the crew, then Escape and The Central Command at
// the end of the hand, the interrupts that prevent a dilemma's action from the hand. Choosing Rusot for Command
// Decisions offers The Central Command before the stop; its prevent reaches the "if you cannot" branch's random kill,
// which offers Escape.
export const BOT_INTERRUPTS_CREW = ['Rusot Proud Nationalist'];
export const PRACTICE_BOT_INTERRUPTS_TSV = `1\tRusot Proud Nationalist
1\tEscape
1\tThe Central Command`;

// The cards the page's `?fixture=bot-responses` adds after those (#2085), for the "While … facing a dilemma" actions:
// Mardel Overseer, Borg Queen Guardian of the Hive and Allocation Drone, a Drone (the keyword), at the end of the
// crew; Selveth Tal Shiar Pilot, a cost-3 personnel, at the end of the hand, for Mardel's discard; and Acclimation
// Drone in the discard pile, the Drone the Borg Queen replaces Allocation Drone with. Command Decisions stays on top.
export const BOT_REPLACE_CREW = ['Mardel Overseer', 'Borg Queen Guardian of the Hive', 'Allocation Drone'];
export const BOT_REPLACE_DISCARD = ['Acclimation Drone'];
export const PRACTICE_BOT_REPLACE_TSV = `1\tMardel Overseer
1\tBorg Queen Guardian of the Hive
1\tAllocation Drone
1\tSelveth Tal Shiar Pilot
1\tAcclimation Drone`;

// The cards the page's `?fixture=bot-responses` adds after those (#2397), for the interrupts of batch 1 of #2361:
// Martok Soldier of the Empire, an Honor Klingon with 2 Leadership and Officer, at the end of the crew (Command Decisions
// can choose him, which offers Relentless before his stop); then Bridge Officer's Test, Relentless and Adapt at the end of
// the hand. The fixture places a second copy of Command Decisions beneath Bilana System (`beneath`), so Adapt is offered
// at the reveal while Allocation Drone, a [Bor] personnel, faces it. With Martok the only unstopped personnel, his stop
// stops all of them, which offers Bridge Officer's Test. Escape and The Central Command pay Relentless's discard.
export const BOT_INTERRUPT_PREVENTS_CREW = ['Martok Soldier of the Empire'];
export const PRACTICE_BOT_INTERRUPT_PREVENTS_TSV = `1\tMartok Soldier of the Empire
1\tBridge Officer's Test
1\tRelentless
1\tAdapt`;

// The cards the page's `?fixture=bot-responses` adds after those (#2499, part A of #2474), for the events of the core
// that prevent a stop by a dilemma: Cunningham Assigned to the Galley, a [SF] Officer, at the end of the crew (Command
// Decisions can choose him, which offers Accumulated Knowledge before his stop); Accumulated Knowledge and Unyielding at
// the end of the core; and Requisitions Drone, a [Bor] personnel, at the end of the hand, for Unyielding's cost. Choosing
// Borg Queen Guardian of the Hive, a [Bor] Leadership personnel, offers Unyielding.
export const BOT_STOP_PREVENTS_CREW = ['Cunningham Assigned to the Galley'];
export const BOT_STOP_PREVENTS_CORE = ['Accumulated Knowledge', 'Unyielding'];
export const PRACTICE_BOT_STOP_PREVENTS_TSV = `1\tCunningham Assigned to the Galley
1\tAccumulated Knowledge
1\tUnyielding
1\tRequisitions Drone`;

// The card the page's `?fixture=bot-responses` adds after those (#2517, part 2 of #2433): Watch Dog at the end of the
// core. An interrupt placed on it by hand (a hold on `on-<id>`) is offered as if it were in hand while a personnel faces
// the dilemma: Adapt, placed on it at the reveal of Command Decisions, is offered from there, and its use plays it from
// on Watch Dog to the discard pile.
export const BOT_WATCH_DOG_CORE = ['Watch Dog'];
export const PRACTICE_BOT_WATCH_DOG_TSV = '1\tWatch Dog';

// The card the page's `?fixture=bot-responses` adds after those (#2846): Williams Starfleet Commander at the end of the
// crew. Choosing Cunningham Assigned to the Galley, a [SF] personnel present with him, for Command Decisions offers his
// "you may stop this personnel to prevent that" before Cunningham's stop. Dukat Prefect of Bajor (#2847), a [Car]
// Leadership Officer, follows him: choosing Dukat, or Rusot Proud Nationalist, a [Car] personnel present with him, offers
// his "you may discard a non-[Car] personnel from hand to prevent that"; the hand's Chakotay First Officer pays it.
export const BOT_SHIPPED_PREVENTS_CREW = ['Williams Starfleet Commander', 'Dukat Prefect of Bajor'];
export const PRACTICE_BOT_SHIPPED_PREVENTS_TSV = '1\tWilliams Starfleet Commander\n1\tDukat Prefect of Bajor';

// The card `?fixture=bot-damar` (#2152) adds to the `?fixture=bot` table, for step 2.a, "about to draw dilemmas": Damar
// Useful Adjutant at the end of the crew of the ship at Bilana System. An attempt there offers his discard before the
// bot draws, so the Start waits; the hand pays the discard, and the bot then draws one fewer.
export const BOT_DAMAR_CREW = ['Damar Useful Adjutant'];
export const PRACTICE_BOT_DAMAR_TSV = '1\tDamar Useful Adjutant';

// The cards `?fixture=attributes` (#1666) adds to the fixture deck: a [TN] personnel joins the crewed
// ship's crew, and Dark Dissension, which makes each [TN] personnel Integrity -1 and Cunning +1, the
// core, for the arrows of the attribute bands. Soliton Wave (#1827), which makes each ship in play
// Range +1, follows it at the end of the core, so every other card keeps its id.
export const PRACTICE_ATTRIBUTES_TSV = `1\tKira Nerys Reformed Collaborator
1\tDark Dissension
1\tSoliton Wave`;

// The card the page's `?fixture=attributes` adds after those (#1835): Storil Courageous Captain joins the crew
// after Kira, for his attempt ability, with the last id. The digest tests of the fixture read
// `PRACTICE_ATTRIBUTES_TSV` alone.
export const PRACTICE_ATTRIBUTES_STORIL_TSV = `1\tStoril Courageous Captain`;

// The names of the cards of `PRACTICE_ATTRIBUTES_TSV` that go into the core, in core order; the rest
// go into the crew.
export const PRACTICE_ATTRIBUTES_CORE = ['Dark Dissension', 'Soliton Wave'];

// The deck of `?fixture=completion` (#1757): the practice deck with the five missions whose completion
// acts on the player's cards in place of its own, in slot order Aldea (the planet of the away team),
// Starbase 718, Bassen Rift (the space mission of the crewed ship), Saturn and Gateway, and Population 9
// Billion - All Borg in the draw deck, for Saturn's download.
export const PRACTICE_COMPLETION_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tPopulation 9 Billion - All Borg
1\tAldea Aid Legendary Civilization
1\tStarbase 718 Investigate Cryosatellite
1\tBassen Rift Interdict Genocidal Praetor
1\tSaturn Continue Invasion
1\tGateway Flee in Terror`;

// The personnel `?fixture=completion` adds to the end of the crew at Bassen Rift (#2269): Weyoun Loyal Subject of the
// Dominion, whose "uses a skill to complete a mission" row reads the cover, so a completion there after an attempt opens
// the cover step before Bassen Rift's panel. He provides Security, which the default cover may leave to another
// personnel. Heyath Yar is the crew's second Honor: with Beverly Crusher's alone the crew cannot meet "2 Honor" or
// "2 Intelligence", and a completion it cannot meet asks nothing (`coverPossible`).
export const PRACTICE_COMPLETION_CREW_TSV = `1\tWeyoun Loyal Subject of the Dominion
1\tHeyath Yar`;

// The cards `?fixture=completion` adds after its other rows (#2507): Respect in Diversity in the core, whose chip a
// completion offers, and Homeward Bound at the end of the hand, whose order loses 5 points while the player commands
// Aldea, a planet mission. Its play requirement is not met, so the order shows it as not met.
export const PRACTICE_COMPLETION_CORE = 'Respect in Diversity';
export const PRACTICE_COMPLETION_HAND = 'Homeward Bound';
export const PRACTICE_COMPLETION_EXTRAS_TSV = `1\t${PRACTICE_COMPLETION_CORE}
1\t${PRACTICE_COMPLETION_HAND}`;

// The deck of `?fixture=voyager` (#2488): a Voyager deck with no headquarters, for Finding Our Way's "When a card
// instructs you to place a personnel on your headquarters mission, that personnel may be placed aboard your [Voy] ship
// instead." The practice deck with its missions replaced, in slot order Aldea (the planet of the away team), Starbase
// 718 Investigate Cryosatellite, Bassen Rift (the space mission of the crewed ship), Caretaker's Array Protect Ocampa
// and Gateway. Finding Our Way is placed on Caretaker's Array (`PRACTICE_VOYAGER_ON_MISSION`), U.S.S. Voyager Home Away
// From Home, a [Voy] ship with no crew, stands on its ship row (`PRACTICE_VOYAGER_SHIP`), and two unique personnel of
// total cost 4, whose titles are on no other card of the deck, are in the discard pile (`PRACTICE_VOYAGER_DISCARD`).
// A completion of Starbase 718 offers them, and the panel names U.S.S. Voyager as a destination, beside the crewed
// U.S.S. Relativity at Bassen Rift, a [Voy] ship too.
export const PRACTICE_VOYAGER_SHIP = 'U.S.S. Voyager Home Away From Home';
export const PRACTICE_VOYAGER_SHIP_SLOT = 3;
export const PRACTICE_VOYAGER_ON_MISSION = ['Finding Our Way'];
export const PRACTICE_VOYAGER_DISCARD = ['Kes Curious Ocampa', 'Joe Carey Next In Line'];
export const PRACTICE_VOYAGER_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\t${PRACTICE_VOYAGER_SHIP}
1\t${PRACTICE_VOYAGER_ON_MISSION[0]}
1\t${PRACTICE_VOYAGER_DISCARD[0]}
1\t${PRACTICE_VOYAGER_DISCARD[1]}
1\tAldea Aid Legendary Civilization
1\tStarbase 718 Investigate Cryosatellite
1\tBassen Rift Interdict Genocidal Praetor
1\tCaretaker's Array Protect Ocampa
1\tGateway Flee in Terror`;

// The deck of `?fixture=set67` (#1828): the practice deck with the three missions of set 67 (60S), Cheron Aid
// Planetary Recovery in slot 0 (the planet of the away team of 20, of more than four species), Caldos IV
// Upgrade Colony in slot 1 and Crescent Nebula Take Out the Trash in slot 2 (the space mission of the crewed
// ship), so every other non-[Fed] mission requires Intelligence.
export const PRACTICE_SET67_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tCheron Aid Planetary Recovery
1\tCaldos IV Upgrade Colony
1\tCrescent Nebula Take Out the Trash
1\tMetron Arena Resolve Standing Conflict
1\tCurnab Sector Prevent Historical Disruption (MAH)`;

// The deck of `?fixture=turnstart` (#2162), a plain new game dealt in deck order, with no shuffle: the practice deck
// with Ceti Alpha V Forge Settlement in slot 0, Boreth Place of Questions in slot 1, Qo'noS Heart of the Empire in
// slot 2, Ferenginar Financial Hub in slot 3 and Kreetassa Perform Intricate Ritual in slot 4 (#2175), so Draw 7
// offers the start-of-turn chips of Forge Settlement, Boreth and Kreetassa, and To Rule in Hell and Kahless, the cards
// they download, at the bottom of the draw deck. Levin (#2148) is on top of the draw deck, so Draw 7 deals him with the
// Tricorder, the three Christenings and the two Energizes, and offers his chip of the first turn, as the player
// commands Ferenginar; Felicium, a non-Artifact Commodity event he downloads, is just above To Rule in Hell. Alvera
// Tree Ritual and Klingon Tea Ceremony, the Rituals Kreetassa downloads, are just above Felicium. Next turn offers
// Forge Settlement's chip again, and not Boreth's, Kreetassa's or Levin's, which are for the first turn.
export const PRACTICE_TURNSTART_TSV = `1\tLevin
${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tAlvera Tree Ritual
1\tKlingon Tea Ceremony
1\tFelicium
1\tTo Rule in Hell
1\tKahless The Greatest Warrior of Them All
1\tCeti Alpha V Forge Settlement
1\tBoreth Place of Questions
1\tQo'noS Heart of the Empire
1\tFerenginar Financial Hub
1\tKreetassa Perform Intricate Ritual`;

// The deck of `?fixture=missions` (#1754): the practice deck with Earth, Lush and Beautiful Home in slot
// 0 (the headquarters of the away team) and Nimbus III, Staff Backwater Embassy in slot 1, the missions
// whose text lets the player spend counters, and Korrd and Caithlin Dar for Nimbus III's download.
// Robert Tomlinson, a [TOS] personnel of cost 1, joins the end of the hand (`PRACTICE_MISSIONS_HAND`), for
// Earth's draw.
// The cards `?fixture=dissident` (#1763) adds to the `?fixture=piles` table: The New Resistance at the end of
// the core, Leeta Rebel Supporter, a Dissident personnel, at the end of the hand, and Damar Cardassian
// Liberator, a Dissident personnel of cost 4, on top of the draw deck.
export const PRACTICE_DISSIDENT_TSV = `1\tThe New Resistance
1\tLeeta Rebel Supporter
1\tDamar Cardassian Liberator`;
// The cards `?fixture=recall` (#1764) deals into the discard pile of the `?fixture=costs` table: Miracle
// Working, an event with Recall: 1, and a second Vidiian Organ Bank, whose Recall needs two completed missions.
export const PRACTICE_RECALL_TSV = `1\tMiracle Working
1\tVidiian Organ Bank`;
// The cards `?fixture=unique` (#1821) adds to the `?fixture=piles` table, two of each: Yarka Harbinger of the
// Prophets, a unique personnel, one in the crew of the ship at Bilana System and one at the end of the hand;
// Vina Orion Slave Girl, a unique personnel, one in the discard pile and one at the end of the hand; and
// Self-Replicating Roadblock "(limit one per mission)" and Inspiring Leader "(limit one per ship)", both copies
// at the end of the hand; and Julian Bashir Medical Staffer at the end of the hand, a unique personnel of the
// card title of Julian Bashir Nostalgic Doctor, whom the piles table deals in play (#1944).
export const PRACTICE_UNIQUE_TSV = `2\tYarka Harbinger of the Prophets
2\tVina Orion Slave Girl
2\tSelf-Replicating Roadblock
2\tInspiring Leader
1\tJulian Bashir Medical Staffer`;
export const PRACTICE_UNIQUE_IN_PLAY = 'Yarka Harbinger of the Prophets';
export const PRACTICE_UNIQUE_DISCARDED = 'Vina Orion Slave Girl';
export const PRACTICE_UNIQUE_HAND = [
  'Yarka Harbinger of the Prophets',
  'Vina Orion Slave Girl',
  'Self-Replicating Roadblock',
  'Inspiring Leader',
  'Julian Bashir Medical Staffer',
];
// The cards `?fixture=orders` (#1866) adds to the `?fixture=piles` table: three events with an order at the end of
// the core, Damar Ambitious Glinn and Quark Resistance Informant, a [Fer] personnel, at the end of the crew of the
// ship at Bilana System, and Galor, a [Car] ship for Damar's order, at the end of the hand. For the examines of #2017,
// Foresight ends the core, and Seven of Nine Efficient Analyst, a [Fed] personnel, and Annexation Drone, a [Bor]
// personnel who pays Foresight's cost, end that crew: Quark and Seven are not candidates of the cost.
// For the orders that lose points (#2020), Furel Resistance Scout and the Bajoran Resistance personnel Kulan Militia
// Soldier and Treyam Militia Soldier, then Aaron Conor Born Leader, a Genetically Enhanced personnel, end that crew,
// and They're Still Coming Through! ends the core. The score starts at 0, so neither order is offered until the score
// control raises it; stop the personnel by selection to give the orders candidates.
// B'Elanna Torres Straightforward Engineer (#2019) follows in that crew, for her order "remove a Damage card from that
// ship". Seven's second order (#2023) exchanges a hand card with the top of the draw deck: the piles deal's hand and
// deck. For the orders that name a card (#2024), Data From the City of Rateg, who names a dilemma, and Roger Korby A
// Shadow of His Former Self, who names a unique personnel of the player's (not a Hologram), follow Two of Nine in that
// crew, before Sulan: the name shows on the card in the crew's card list panel.
// For the orders that return their card to hand (#2021), Geordi La Forge Battleship Engineer and Brunt FCA Liquidator
// follow Korby in that crew, before Sulan. Geordi's order returns him to hand and offers the ship he was aboard
// for the missions of the other slots: the ship and its crew go to the ship row of the one picked. Brunt's returns him
// to hand and destroys an event in play.
// For the kept change of affiliation (#2025), Mitena Haro Planted Observer, a Non-Aligned personnel, ends that crew,
// after Sulan. The crew holds at least three unstopped Bajoran personnel (Furel, Kulan, Treyam) and three Borg
// (Annexation Drone, Three of Nine, Two of Nine), so her order offers those affiliations; her new one shows as a label
// on her card in the crew's card list panel.
export const PRACTICE_ORDERS_TSV = `1\tIndebtedness
1\tOptimism
1\tRule of Acquisition #6
1\tDamar Ambitious Glinn
1\tQuark Resistance Informant
1\tGalor
1\tRenewal Scroll
1\tKira Nerys The Intendant
1\tForesight
1\tSeven of Nine Efficient Analyst
1\tAnnexation Drone
1\tBorg Nanoprobes
1\tLimited Welcome
1\tThree of Nine Tactician Drone
1\tFurel Resistance Scout
1\tKulan Militia Soldier
1\tTreyam Militia Soldier
1\tAaron Conor Born Leader
1\tThey're Still Coming Through!
1\tB'Elanna Torres Straightforward Engineer
1\tDukat Cardassian Representative
1\tLeeta Rebel Supporter
1\tModern Galor
1\tSulan Chief Surgeon
1\tArrest Order
1\tTorture
1\tTwo of Nine Transtator Drone
1\tData From the City of Rateg
1\tRoger Korby A Shadow of His Former Self
1\tGeordi La Forge Battleship Engineer
1\tBrunt FCA Liquidator
1\tMitena Haro Planted Observer
1\tDefend It and Hope
1\tOld Feelings
1\tFajo's Menagerie
1\tGrav-Plating Trap
1\tBiological Distinctiveness
1\tWatch Dog
1	Quantum Slipstream Drive
1	If Wishes Were Horses
1	Quick Trip`;
// Renewal Scroll (#1837) ends the core, and Kira Nerys The Intendant, a personnel for its order, is in the discard pile.
// Three of Nine Tactician Drone (#2015) is in the crew: her order places her on the bottom of the draw deck, discards
// its top four, and offers those four and Kira Nerys to shuffle back into the deck.
// Biological Distinctiveness (#2448) ends the core's events: every personnel of the table is the player's own, so its
// order offers no personnel to place. Watch Dog (#2516) follows it: its order places an interrupt of the hand, Defend It
// and Hope, Old Feelings or Grav-Plating Trap, on it.
export const PRACTICE_ORDERS_CORE = [
  'Indebtedness',
  'Optimism',
  'Rule of Acquisition #6',
  'Renewal Scroll',
  'Foresight',
  "They're Still Coming Through!",
  'Biological Distinctiveness',
  'Watch Dog',
];
export const PRACTICE_ORDERS_DISCARD = ['Kira Nerys The Intendant'];
// Borg Nanoprobes (#2013), an equipment, is in the crew, and Limited Welcome, a dilemma with no card on it, ends the
// core: the order destroys the equipment and removes the dilemma from the game. B'Elanna Torres (#2019) follows in the crew.
// Dukat Cardassian Representative (#2016) follows in the crew, with Leeta Rebel Supporter, a [TN] personnel, and Modern Galor, a
// [TN] ship, at the end of the hand: his order's [TN] option takes those two, and its non-personnel option every ship,
// event, interrupt and equipment of the hand but not Leeta. The events of the core are the events it may destroy.
// Two of Nine Transtator Drone (#2018) follows in the crew: his order places him on the bottom of the draw deck to destroy an
// event of the core, download a card of cost 5 or more, or draw three cards, as the player chooses.
export const PRACTICE_ORDERS_CREW = [
  'Damar Ambitious Glinn',
  'Quark Resistance Informant',
  'Seven of Nine Efficient Analyst',
  'Annexation Drone',
  'Borg Nanoprobes',
  'Three of Nine Tactician Drone',
  'Furel Resistance Scout',
  'Kulan Militia Soldier',
  'Treyam Militia Soldier',
  'Aaron Conor Born Leader',
  "B'Elanna Torres Straightforward Engineer",
  'Dukat Cardassian Representative',
  'Two of Nine Transtator Drone',
  'Data From the City of Rateg',
  'Roger Korby A Shadow of His Former Self',
  'Geordi La Forge Battleship Engineer',
  'Brunt FCA Liquidator',
];
export const PRACTICE_ORDERS_CORE_DILEMMA = 'Limited Welcome';
// The Damage cards `?fixture=orders` places on that ship (#2019), after the piles deal's event that is no Damage
// card: Crippling Attack, a dilemma, and Pierce Their Defenses, an event. B'Elanna's order offers these two and
// not the third; the dilemma goes to the bottom of the dilemma pile, the event to the discard pile. They join the
// dealt deck, so a reload restores them, but the deal keeps them out of the dilemma pile and the draw deck, which
// stay those of the piles deal.
export const PRACTICE_ORDERS_ON_SHIP_TSV = `1\tCrippling Attack
1\tPierce Their Defenses`;
// Defend It and Hope and Old Feelings (#2402), interrupts with an order, end the hand: in the orders segment a drag of
// either onto the Play target uses its order (#2659). Aaron Conor's Leadership pays Defend It and Hope; Old Feelings' options are Limited
// Welcome in the core and Kira Nerys in the discard pile.
// Fajo's Menagerie and Grav-Plating Trap (#2403) follow: Fajo's downloads an equipment of the draw deck and draws for
// each non-Hand Weapon equipment, Borg Nanoprobes in the crew among them; Grav-Plating Trap destroys Borg Nanoprobes to
// destroy an event of the core.
// Quantum Slipstream Drive (#2624) comes next: Geordi La Forge Battleship Engineer is an Engineer aboard the crewed
// ship, so its order makes that ship Range +4.
// If Wishes Were Horses (#2603) ends the hand, last in the deck so every other id stays: its order discards a card of
// the hand, downloads an event, then discards a random card of the hand. The draw deck of this deal holds no event: move
// one of the two Surprise Party of the hand into it first to see the download.
// Quick Trip (#2640) follows it, last in the deck so every other id stays: its orders begin the Discard Excess Cards
// segment with no hand limit, flip the dilemma pile over, and shuffle the draw deck.
export const PRACTICE_ORDERS_HAND = [
  'Galor',
  'Leeta Rebel Supporter',
  'Modern Galor',
  'Defend It and Hope',
  'Old Feelings',
  "Fajo's Menagerie",
  'Grav-Plating Trap',
  'Quantum Slipstream Drive',
  'If Wishes Were Horses',
  'Quick Trip',
];
// Sulan Chief Surgeon (#2022) ends the crew, and Arrest Order, a Capture interrupt, and Torture,
// a Punishment interrupt, are on top of the draw deck in that order: the order places two hand cards on the bottom of
// the draw deck and downloads one of them for each completed mission, none until a mission is marked completed.
export const PRACTICE_ORDERS_CREW_LATE = ['Sulan Chief Surgeon', 'Mitena Haro Planted Observer'];
export const PRACTICE_ORDERS_DRAW_TOP = ['Arrest Order', 'Torture'];
// The cards `?fixture=permissions` (#1916) adds to the `?fixture=piles` table: Particle 010, whose play needs three
// [Bor] personnel, at the end of the hand, and Rule of Acquisition #6, which forbids a spend of counters to draw, at
// the end of the core. Anij Guiding Light (#1917), who "may (and must) play to {Ba'ku Planet}", follows Particle 010 at
// the end of the hand.
export const PRACTICE_PERMISSIONS_TSV = `1\tParticle 010
1\tRule of Acquisition #6
1\tAnij Guiding Light`;
export const PRACTICE_PERMISSIONS_CORE = ['Rule of Acquisition #6'];
export const PRACTICE_PERMISSIONS_HAND = ['Particle 010', 'Anij Guiding Light'];
// The cards `?fixture=watch-dog` (#2518, part 3 of #2433) adds to the `?fixture=piles` table, whose hand it deals into
// the draw deck: Watch Dog at the end of the core with Lustful Distraction placed on it, and two [AU][SF] personnel at
// the end of the crew of the ship at Bilana System, for the order's stop cost. With the hand empty, "While you have no
// cards in hand, you may play this interrupt from on your {Watch Dog}." opens Lustful Distraction's order there.
export const PRACTICE_WATCH_DOG_TSV = `1\tWatch Dog
1\tLustful Distraction
1\tLogan Black
1\tTravis Mayweather Opportunistic Sergeant`;
export const PRACTICE_WATCH_DOG_CORE = ['Watch Dog'];
export const PRACTICE_WATCH_DOG_ON_CORE = ['Lustful Distraction'];
export const PRACTICE_WATCH_DOG_CREW = ['Logan Black', 'Travis Mayweather Opportunistic Sergeant'];
// The cards `?fixture=combat` (#2649) adds to the `?fixture=piles` table: Just Like Old Times and Brutal Struggle (#2676)
// at the end of the core, and Lupaza Resistance Fighter, a Bajoran Resistance personnel, at the end of the crew of the
// ship at Bilana System, a space mission that is no headquarters. In the orders segment each event's order begins
// combat with that crew: every unstopped personnel aboard is involved. A win of Just Like Old Times scores 15 points;
// one of Brutal Struggle, with the crew's Leadership personnel, tells the player to kill an opponent's one by hand.
// The Warrior's Anthem (#2651) goes at the end of the hand, and Let Honor Guide You, an Assault event, into the discard
// pile: Just Like Old Times, an Assault event too, makes two there once it is destroyed, so a win offers the interrupt.
// Vision of Violence (#2655) ends the hand, and Kulan Militia Soldier, a [Baj] personnel of Strength 5, the discard pile:
// a combat with Lupaza offers the interrupt before the result, and its use adds 5 to the total.
export const PRACTICE_COMBAT_TSV = `1\tJust Like Old Times
1\tBrutal Struggle
1\tLupaza Resistance Fighter
1\tThe Warrior's Anthem
1\tLet Honor Guide You
1\tVision of Violence
1\tKulan Militia Soldier`;
export const PRACTICE_COMBAT_CORE = ['Just Like Old Times', 'Brutal Struggle'];
export const PRACTICE_COMBAT_CREW = ['Lupaza Resistance Fighter'];
export const PRACTICE_COMBAT_HAND = ["The Warrior's Anthem", 'Vision of Violence'];
export const PRACTICE_COMBAT_DISCARD = ['Let Honor Guide You', 'Kulan Militia Soldier'];
// The cards `?fixture=engagement` (#2650) adds to the `?fixture=piles` table: BaH! and We Will Not Surrender at the end
// of the core, Render Assistance at the end of the hand (for the join of #2726), and two Klingon ships at Bilana System,
// a space mission that is no headquarters, beside the crewed U.S.S. Relativity: I.K.S. Lukara, staffed ([Stf][Stf][Stf])
// by Dokar, a [Kli] Officer with [Cmd], and Kroval and Vorax with [Stf], and I.K.S. Pagh with no crew, so not staffed.
// In the orders segment each event's order begins an engagement with I.K.S. Lukara alone: BaH! makes it Weapons 9.
// All-Out War and Born for Conquest (#2652) follow them in the core: All-Out War offers combat or an engagement with
// the Lukara, and Born for Conquest combat with its crew, Dokar the [Kli] Officer among them. Precise Attack (#2653)
// follows them, and Kahmis, a Leadership personnel with [Stf], ends the Lukara's crew: its order begins an engagement
// with the Lukara, Weapons +2, and stays in the core until the result. The Killers Are Here (#2737) ends the core, and
// U.S.S. Constitution, a [TOS] ship ([Cmd][Stf]), follows the Klingon ships, staffed by three [TOS] Assassins: Patrick
// West with [Cmd], Burke and Samno with [Stf]. Its order kills Burke or Samno, never West, whose kill would leave the
// ship unstaffed, and begins an engagement with the Constitution alone. Organ Harvesting, Culling Raid and The Will of
// the Collective (#2654) follow it in the core, and two more ships follow: Vidiian Interceptor ([Stf][Stf][Stf]) staffed by three
// [Vid] personnel, Dilanum, Losarus and Monala, for Organ Harvesting's combat of three [Vid] personnel and Culling
// Raid's engagement; and Borg Sphere ([Stf][Stf][Stf][Stf]) staffed by four [Bor] drones, Guidance, Allocation,
// Archival and Appraisal Drone, for The Will of the Collective's combat or engagement.
// Ferocity (#2735) follows them: a won combat or engagement of the Lukara's [Kli] crew offers it, and its use tells
// the player to kill by hand.
// Ja'chuq (#2734) follows Render Assistance in the hand: a won engagement of the Lukara, or a won combat of its crew, with
// Kahmis aboard offers it.
// Engage Cloak (#2738) follows Ferocity in the core and Silent Strike ends the hand: the Lukara, put on Engage Cloak with
// its crew, may be placed by Silent Strike from the next turn on.
export const PRACTICE_ENGAGEMENT_TSV = `1\tBaH!
1\tWe Will Not Surrender
1\tAll-Out War
1\tBorn for Conquest
1\tPrecise Attack
1\tRender Assistance
1\tJa'chuq
1\tI.K.S. Lukara
1\tI.K.S. Pagh
1\tDokar
1\tKroval
1\tVorax
1\tKahmis
1\tThe Killers Are Here
1\tU.S.S. Constitution
1\tPatrick West Co-Conspirator
1\tBurke Xenophobic Yeoman
1\tSamno Petty Officer
1\tOrgan Harvesting
1\tCulling Raid
1\tThe Will of the Collective
1\tVidiian Interceptor
1\tDilanum
1\tLosarus
1\tMonala
1\tBorg Sphere
1\tGuidance Drone
1\tAllocation Drone
1\tArchival Drone
1\tAppraisal Drone
1\tFerocity
1\tEngage Cloak
1\tSilent Strike`;
export const PRACTICE_ENGAGEMENT_CORE = [
  'BaH!',
  'We Will Not Surrender',
  'All-Out War',
  'Born for Conquest',
  'Precise Attack',
  'The Killers Are Here',
  'Organ Harvesting',
  'Culling Raid',
  'The Will of the Collective',
  'Ferocity',
  'Engage Cloak',
];
export const PRACTICE_ENGAGEMENT_HAND = ['Render Assistance', "Ja'chuq", 'Silent Strike'];
export const PRACTICE_ENGAGEMENT_SHIPS: { ship: string; crew: string[] }[] = [
  { ship: 'I.K.S. Lukara', crew: ['Dokar', 'Kroval', 'Vorax', 'Kahmis'] },
  { ship: 'I.K.S. Pagh', crew: [] },
  { ship: 'U.S.S. Constitution', crew: ['Patrick West Co-Conspirator', 'Burke Xenophobic Yeoman', 'Samno Petty Officer'] },
  { ship: 'Vidiian Interceptor', crew: ['Dilanum', 'Losarus', 'Monala'] },
  { ship: 'Borg Sphere', crew: ['Guidance Drone', 'Allocation Drone', 'Archival Drone', 'Appraisal Drone'] },
];
// The cards `?fixture=vorta-discipline` (#2646) adds to the `?fixture=piles` table: Gelnon Aloof Tactician, a Treachery
// Vorta, and Ixtana'Rax Honored Elder, a Jem'Hadar of cost 2, at the end of the crew of the ship at Bilana System;
// Brutal Struggle, an event of cost 2, and Tapestry, one of cost 4, at the end of the core; and Vorta Discipline at the
// end of the hand. In the orders segment its Order kills Ixtana'Rax and destroys Brutal Struggle, never Tapestry.
export const PRACTICE_VORTA_DISCIPLINE_TSV = `1\tGelnon Aloof Tactician
1\tIxtana'Rax Honored Elder
1\tBrutal Struggle
1\tTapestry
1\tVorta Discipline`;
export const PRACTICE_VORTA_DISCIPLINE_CORE = ['Brutal Struggle', 'Tapestry'];
export const PRACTICE_VORTA_DISCIPLINE_CREW = ['Gelnon Aloof Tactician', "Ixtana'Rax Honored Elder"];
export const PRACTICE_VORTA_DISCIPLINE_HAND = ['Vorta Discipline'];
// The cards `?fixture=bar-brawl` (#2736) adds to the `?fixture=piles` table: three [Pa] Klingons of cost 3, Ro'suv,
// Khod Conniving Captain and Kras Merciless Officer, at the end of the crew of the ship at Bilana System, and Bar Brawl at
// the end of the hand. In the orders segment its Order begins combat with that crew, totalling the cost of every
// unstopped personnel of it; an opponent's total below it asks whether the opponent prevents the combat.
export const PRACTICE_BAR_BRAWL_TSV = `1\tRo'suv
1\tKhod Conniving Captain
1\tKras Merciless Officer
1\tBar Brawl`;
export const PRACTICE_BAR_BRAWL_CREW = ["Ro'suv", 'Khod Conniving Captain', 'Kras Merciless Officer'];
export const PRACTICE_BAR_BRAWL_HAND = ['Bar Brawl'];
// The cards `?fixture=self-change-orders` (#3051) adds to the `?fixture=piles` table, at the end of the crew of the ship
// at Bilana System: Kilana Dissembling Envoy and Founder Architect, a Changeling, so her order examines one card; Four
// of Twelve Standardization Drone and Engineering Kit, the equipment present her order destroys for attributes +2.
export const PRACTICE_SELF_CHANGE_ORDERS_TSV = `1\tKilana Dissembling Envoy
1\tFounder Architect
1\tFour of Twelve Standardization Drone
1\tEngineering Kit`;
export const PRACTICE_SELF_CHANGE_ORDERS_CREW = [
  'Kilana Dissembling Envoy',
  'Founder Architect',
  'Four of Twelve Standardization Drone',
  'Engineering Kit',
];
// The cards `?fixture=beam-orders` (#3056) adds to the `?fixture=piles` table: Robin Lefler Mission Specialist and
// Joaquin Superhuman Lieutenant at the end of the crew of the ship at Bilana System, and U.S.S. Centaur Patrolling Ship
// in the discard pile. Joaquin's order places the Centaur on the ship row of Bilana System, Non-Aligned; Robin's order
// stops her and beams stopped personnel of that mission aboard a ship there.
export const PRACTICE_BEAM_ORDERS_TSV = `1\tRobin Lefler Mission Specialist
1\tJoaquin Superhuman Lieutenant
1\tU.S.S. Centaur Patrolling Ship`;
export const PRACTICE_BEAM_ORDERS_CREW = ['Robin Lefler Mission Specialist', 'Joaquin Superhuman Lieutenant'];
export const PRACTICE_BEAM_ORDERS_DISCARD = ['U.S.S. Centaur Patrolling Ship'];
// The card `?fixture=state-effect` (#3099) adds to the `?fixture=piles` table: Kes Curious Ocampa at the end of the crew
// of the ship at Bilana System. Moab IV, mission 0, is a planet mission: marking it complete places her in her owner's
// discard pile, a state effect, in a log entry of its own that one undo takes back.
export const PRACTICE_STATE_EFFECT_TSV = `1\tKes Curious Ocampa`;
export const PRACTICE_STATE_EFFECT_CREW = ['Kes Curious Ocampa'];
// The cards `?fixture=kept-choice-orders` (#3054) adds to the `?fixture=piles` table, at the end of the crew of the ship
// at Bilana System: Benjamin Sisko Outlaw, whose order chooses Honor or Treachery personnel present to be Cunning +1, and
// Marouk Placing Orders, whose order names one of the unique personnel present, both until the order is executed again.
export const PRACTICE_KEPT_CHOICE_ORDERS_TSV = `1\tBenjamin Sisko Outlaw
1\tMarouk Placing Orders`;
export const PRACTICE_KEPT_CHOICE_ORDERS_CREW = ['Benjamin Sisko Outlaw', 'Marouk Placing Orders'];
// The cards `?fixture=captive-orders` (#3055) adds to the `?fixture=piles` table, at the end of the crew of the ship at
// Bilana System, a non-headquarters mission: Yelgrun Blunt Negotiator, a [Dom] non-Changeling, so his order may kill
// himself to exchange the hand for as many cards of the bottom of the draw deck; and Markus Forbes Extraction
// Specialist, whose order places a captive of the brig present with him.
export const PRACTICE_CAPTIVE_ORDERS_TSV = `1\tYelgrun Blunt Negotiator
1\tMarkus Forbes Extraction Specialist`;
export const PRACTICE_CAPTIVE_ORDERS_CREW = ['Yelgrun Blunt Negotiator', 'Markus Forbes Extraction Specialist'];
// The card `?fixture=chaotic-space` (#3284) places on the crewed ship of the `?fixture=piles` table, at Bilana System.
export const PRACTICE_CHAOTIC_SPACE_TSV = `1\tChaotic Space`;
// The cards `?fixture=borg-owners` (#2461) adds to the `?fixture=piles` table: three [Bor] personnel with no text at the
// end of the crew of the ship at Bilana System, so One With the Borg plays with no requirement warning, and the three
// cards that count "each personnel you command but do not own" at the end of the hand. The player commands no card of
// the bot's, so each shows its unchanged numbers: the Drone costs 2, the Tool adds nothing, the order scores 0.
export const PRACTICE_BORG_OWNERS_TSV = `1\tAllocation Drone
1\tAppraisal Drone
1\tArchival Drone
1\tOne With the Borg
1\tAcclimation Drone
1\tThe Perfect Tool`;
export const PRACTICE_BORG_OWNERS_CREW = ['Allocation Drone', 'Appraisal Drone', 'Archival Drone'];
export const PRACTICE_BORG_OWNERS_HAND = ['One With the Borg', 'Acclimation Drone', 'The Perfect Tool'];
// The cards `?fixture=triggers` (#1904) adds to the `?fixture=piles` table: VIP Welcome at the end of the core,
// Enrique Muniz Dependable Troubleshooter at the end of the crew of the ship at Bilana System, U.S.S. Enterprise-E
// Federation Envoy on the ship row of Moab IV, a [Fed] planet mission, so its completion offers the Envoy's score,
// and Elim Garak Cold-Blooded Mastermind, a [DS9] Cardassian of cost 3, at the end of the hand, whose play offers
// both VIP Welcome's draw and Enrique's. Noble Intentions (#2512) follows VIP Welcome in the core, and T'Pol Austere
// Commander, a [SF] Vulcan of cost 2, follows Garak in the hand: her play offers Noble Intentions alone, whose use
// discards the top card and downloads a personnel of another species, then draws a card when that one is non-Human.
export const PRACTICE_TRIGGERS_TSV = `1\tVIP Welcome
1\tNoble Intentions
1\tEnrique Muniz Dependable Troubleshooter
1\tElim Garak Cold-Blooded Mastermind
1\tT'Pol Austere Commander
1\tU.S.S. Enterprise-E Federation Envoy`;
export const PRACTICE_TRIGGERS_CORE = ['VIP Welcome', 'Noble Intentions'];
export const PRACTICE_TRIGGERS_CREW = ['Enrique Muniz Dependable Troubleshooter'];
export const PRACTICE_TRIGGERS_HAND = ['Elim Garak Cold-Blooded Mastermind', "T'Pol Austere Commander"];
// The card `?fixture=attempt-trial` (#2170) adds to the `?fixture=attempt` table: The Trial Never Ended at the end of
// the core. Flip the top dilemma of the stack at Bilana System, and its "about to be overcome" offer stands until the
// dilemma moves; its use exchanges the dilemma with the top card of the dilemma pile, which goes beneath Bilana System.
export const PRACTICE_ATTEMPT_TRIAL_TSV = `1\tThe Trial Never Ended`;
export const PRACTICE_ATTEMPT_TRIAL_CORE = ['The Trial Never Ended'];
// The deck of `?fixture=about-to-fail` (#2196): the piles table with Archer IV Survey New World, a planet mission, in
// place of Moab IV in slot 0, and Five of Twelve Secondary Adjunct of Trimatrix 942, dealt at the end of the crew and
// moved to the end of the away team there. That away team of 21 is in an attempt at Archer IV, in facing, with the
// stack of `?fixture=attempt`. Attempt done on it is about to fail (5.c): Five of Twelve's prevent keeps him unstopped,
// and Archer IV's row places a random involved personnel on the bottom of the draw deck; both are mandatory, so Done
// fails the attempt once both are settled. The table does not check that Archer IV bars [Bor] personnel, so one
// attempt shows both cards.
export const PRACTICE_ABOUT_TO_FAIL_MISSION = 'Archer IV Survey New World';
export const PRACTICE_ABOUT_TO_FAIL_TSV = `1\tFive of Twelve Secondary Adjunct of Trimatrix 942`;
export const PRACTICE_ABOUT_TO_FAIL_CREW = ['Five of Twelve Secondary Adjunct of Trimatrix 942'];
export const PRACTICE_ABOUT_TO_FAIL_DECK_TSV = PRACTICE_DECK_TSV.replace('1\tMoab IV Avert Danger', `1\t${PRACTICE_ABOUT_TO_FAIL_MISSION}`);
export const PRACTICE_TRIGGERS_SHIP = 'U.S.S. Enterprise-E Federation Envoy';
export const PRACTICE_TRIGGERS_SHIP_SLOT = 0;
export const PRACTICE_DISSIDENT_CORE = 'The New Resistance';
export const PRACTICE_DISSIDENT_HAND = 'Leeta Rebel Supporter';
export const PRACTICE_DISSIDENT_DRAW_TOP = 'Damar Cardassian Liberator';

// The deck of `?fixture=kmtar` (#1762): the practice deck with five missions in place of its own, each
// non-headquarters one requiring Diplomacy, in slot order Tarod IX (the planet of the away team), Korma,
// Tirapet Expanse (the space mission of the crewed ship), Volan III and Qo'noS, a headquarters, K'mtar at the
// end of the hand, so his play offers the download of up to two events, and three events in the draw deck.
export const PRACTICE_KMTAR_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tThese Are The Voyages
1\tAt What Cost?
1\tFerengi Tradition
1\tAlexander Rozhenko K'mtar
1\tTarod IX Investigate Massacre
1\tKorma Security Briefing
1\tTirapet Expanse Peaceful Contact
1\tVolan III Investigate Maquis Activity
1\tQo'noS Heart of the Empire`;

// The card of `PRACTICE_KMTAR_TSV` that joins the end of the hand.
export const PRACTICE_KMTAR_HAND = "Alexander Rozhenko K'mtar";

// The deck of `?fixture=tain` (#1800): the practice deck with five missions in place of its own, each
// non-headquarters one requiring Intelligence, in slot order Celtris III (the planet of the away team), Farius
// Prime, Argus Array (the space mission of the crewed ship), Sector 21396 and Cardassia Prime, a headquarters,
// and Enabran Tain "Retired" Spymaster at the end of the hand, so his play opens his "when you play" effect.
// After him Requisitions Drone, Lenara Kahn Wormhole Theorist and Keiko O'Brien Botanist (#1809), whose plays
// examine the top four cards of the draw deck. Then Annexation Drone and DaiMon Solok Cargo Runner (#1812), whose
// plays score 5 points: every non-headquarters mission is an [AQ] mission, so Annexation Drone's condition holds.
export const PRACTICE_TAIN_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tEnabran Tain "Retired" Spymaster
1\tRequisitions Drone
1\tLenara Kahn Wormhole Theorist
1\tKeiko O'Brien Botanist
1\tAnnexation Drone
1\tDaiMon Solok Cargo Runner
1\tCeltris III Construct Elaborate Trap
1\tFarius Prime Approach Criminal Organization
1\tArgus Array Redirect Subspace Telescope
1\tSector 21396 Commandeer Prototype
1\tCardassia Prime Hardscrabble World`;

// The cards of `PRACTICE_TAIN_TSV` that join the end of the hand, in this order.
export const PRACTICE_TAIN_HAND = [
  'Enabran Tain "Retired" Spymaster',
  'Requisitions Drone',
  'Lenara Kahn Wormhole Theorist',
  "Keiko O'Brien Botanist",
  'Annexation Drone',
  'DaiMon Solok Cargo Runner',
];

// The cards `?fixture=downloads` (#1810) adds to the `?fixture=piles` table: Opaka Kai of Bajor and Jean-Luc
// Picard Vintner *VP (the piles deck holds his other version) at the end of the hand, whose plays download into
// hand, and two [Baj] personnel, Furel and Lupaza, on top of the draw deck, for Opaka's download. After them
// (#1811) Gelnon Aloof Tactician, U.S.S. Enterprise Where She Belongs and Reconnaissance Drone, whose plays download
// to a place, and Jem'Hadar Attack Ship, a [Dom] ship for Gelnon, end the hand; James T. Kirk Original Thinker, a
// [TOS] personnel of cost 5, and Ixtana'Rax, a Jem'Hadar, follow them on top of the draw deck.
export const PRACTICE_DOWNLOADS_TSV = `1\tOpaka Kai of Bajor
1\tJean-Luc Picard Vintner *VP
1\tFurel Resistance Fighter
1\tLupaza Resistance Fighter
1\tGelnon Aloof Tactician
1\tU.S.S. Enterprise Where She Belongs
1\tReconnaissance Drone
1\tJem'Hadar Attack Ship
1\tJames T. Kirk Original Thinker
1\tIxtana'Rax Honored Elder`;
export const PRACTICE_DOWNLOADS_HAND = [
  'Opaka Kai of Bajor',
  'Jean-Luc Picard Vintner *VP',
  'Gelnon Aloof Tactician',
  'U.S.S. Enterprise Where She Belongs',
  'Reconnaissance Drone',
  "Jem'Hadar Attack Ship",
];
export const PRACTICE_DOWNLOADS_DRAW_TOP = [
  'Furel Resistance Fighter',
  'Lupaza Resistance Fighter',
  'James T. Kirk Original Thinker',
  "Ixtana'Rax Honored Elder",
];

// The cards `?fixture=60s` (#1826) adds to the `?fixture=piles` table, of the set 60S: Blue Skies to the end of the
// core, which caps the counters at 7; Tavana Reinvigorated Soldier, Qartum Delegation Transport, The Crossing and
// Saavik Seeking Possibilities, a Federation personnel for The Crossing's replace at Moab IV, to the end of the
// hand; and The Warrior's Anthem and Latinum Storage, for the downloads of Tavana and Qartum, on top of the draw
// deck.
export const PRACTICE_60S_TSV = `1\tBlue Skies
1\tTavana Reinvigorated Soldier
1\tQartum Delegation Transport
1\tThe Crossing
1\tSaavik Seeking Possibilities
1\tThe Warrior's Anthem
1\tLatinum Storage`;
export const PRACTICE_60S_CORE = ['Blue Skies'];
export const PRACTICE_60S_HAND = [
  'Tavana Reinvigorated Soldier',
  'Qartum Delegation Transport',
  'The Crossing',
  'Saavik Seeking Possibilities',
];
export const PRACTICE_60S_DRAW_TOP = ["The Warrior's Anthem", 'Latinum Storage'];

// The cards `?fixture=replacements` (#2439) adds to the `?fixture=piles` table: Cardassian Protectorate, whose offer
// holds the counter draw, and Emanations, which prevents a take of an event or interrupt from the discard pile, at
// the end of the core; T'Pol Non-believer, who takes an Artifact or event from the discard pile when she uses a skill
// to complete a mission, at the end of the crew at Bilana System; and Common Cause, an event, in the discard pile.
export const PRACTICE_REPLACEMENTS_TSV = `1\tCardassian Protectorate
1\tEmanations
1\tT'Pol Non-believer
1\tCommon Cause`;
export const PRACTICE_REPLACEMENTS_CORE = ['Cardassian Protectorate', 'Emanations'];
export const PRACTICE_REPLACEMENTS_CREW = ["T'Pol Non-believer"];
export const PRACTICE_REPLACEMENTS_DISCARD = ['Common Cause'];

export const PRACTICE_MISSIONS_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tKorrd Obsolete Consul
1\tCaithlin Dar Innocent Consul
1\tRobert Tomlinson
1\tEarth Lush and Beautiful Home
1\tNimbus III Staff Backwater Embassy
1\tBilana System Evaluate Soliton Wave
1\tMetron Arena Resolve Standing Conflict
1\tCurnab Sector Prevent Historical Disruption (MAH)`;

// The card of `PRACTICE_MISSIONS_TSV` that joins the end of the hand.
export const PRACTICE_MISSIONS_HAND = 'Robert Tomlinson';

// The deck of `?fixture=transwarp` (#2612): the piles deck with Grid 986 Destroy Transwarp Hub in slot 2 in place of
// Bilana System, so the crewed ship stays on Grid 986's ship row, and Transwarp Conduit, which joins the end of the hand.
export const PRACTICE_TRANSWARP_HAND = 'Transwarp Conduit';
export const PRACTICE_TRANSWARP_TSV = `${PRACTICE_DECK_TSV.replace('1\tBilana System Evaluate Soliton Wave', '1\tGrid 986 Destroy Transwarp Hub')}
1\t${PRACTICE_TRANSWARP_HAND}`;

// `?fixture=playable` (#1856): the `?fixture=piles` deck with Earth Cradle of the Federation, a headquarters,
// in slot 2 (`FIXTURE_SHIP_SLOT`), so the crewed U.S.S. Relativity stands on its ship row. Robert Tomlinson,
// a [TOS] personnel, joins that crew (`PRACTICE_PLAYABLE_CREW`), so U.S.S. Reliant's "While you command a
// [TOS] personnel" holds; Haakona, a [Rom] ship, stands on the ship row of slot 3 (`PRACTICE_PLAYABLE_SHIP`);
// and Deanna Troi Ship's Counselor, a [Fed][TNG] personnel Earth takes, Tomek Displaced Alien, who plays
// aboard a [Rom] ship, U.S.S. Reliant Searching for Lifeless Planets and Shuttlepod One Reliable Transport,
// which plays with an Enterprise and so has no place here, join the end of the hand (`PRACTICE_PLAYABLE_HAND`).
// Two ships are damaged (#2188, `PRACTICE_PLAYABLE_DAMAGE_TSV`): at the end of the turn U.S.S. Galaxy, at Earth where
// a [Fed] ship may be played, offers the "Damage" chip of the removal of damage at a headquarters, and Haakona, at
// Metron Arena, no headquarters, does not. Tosk Noble Prey joins the Relativity's crew after Tomlinson (#2189), so at
// the end of the turn his mandatory "lose 5 points" stands at Earth, with no Skip, and the next-turn button warns.
export const PRACTICE_PLAYABLE_TSV = `${PRACTICE_DECK_TSV.split('\n').slice(0, -5).join('\n')}
1\tRobert Tomlinson
1\tHaakona
1\tDeanna Troi Ship's Counselor
1\tTomek Displaced Alien
1\tU.S.S. Reliant Searching for Lifeless Planets
1\tShuttlepod One Reliable Transport
1\tMoab IV Avert Danger
1\tAngel I Track Survivors
1\tEarth Cradle of the Federation
1\tMetron Arena Resolve Standing Conflict
1\tCurnab Sector Prevent Historical Disruption (MAH)`;
// The cards `?fixture=playable` adds for damage (#2188), joined to its deck and kept out of its piles by the deal:
// U.S.S. Galaxy, a [Fed] ship with no game text, on the ship row of Earth after the Relativity, with Crippling Attack, a
// dilemma, and Pierce Their Defenses, an event, placed on it; and Precise Attack, an event, placed on Haakona. A
// removal from the Akira sends the dilemma face up to the bottom of the dilemma pile and the event to the discard pile.
// Tosk Noble Prey's row (#2189) is here too, not in `PRACTICE_PLAYABLE_TSV`, so the cost fixture tables keep their digests.
export const PRACTICE_PLAYABLE_DAMAGE_TSV = `1\tU.S.S. Galaxy
1\tCrippling Attack
1\tPierce Their Defenses
1\tPrecise Attack
1\tTosk Noble Prey`;
export const PRACTICE_PLAYABLE_DAMAGED_SHIP = 'U.S.S. Galaxy';
export const PRACTICE_PLAYABLE_ON_DAMAGED_SHIP = ['Crippling Attack', 'Pierce Their Defenses'];
export const PRACTICE_PLAYABLE_ON_SHIP = ['Precise Attack'];
export const PRACTICE_PLAYABLE_CREW = ['Robert Tomlinson', 'Tosk Noble Prey'];
export const PRACTICE_PLAYABLE_SHIP = 'Haakona';
export const PRACTICE_PLAYABLE_SHIP_SLOT = 3;
export const PRACTICE_PLAYABLE_HAND = [
  "Deanna Troi Ship's Counselor",
  'Tomek Displaced Alien',
  'U.S.S. Reliant Searching for Lifeless Planets',
  'Shuttlepod One Reliable Transport',
];
