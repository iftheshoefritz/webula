// The fixture deals of the practice table: `?fixture=<name>` deals the same table on every load (#802), for
// the browser checks and the tests. `docs/practice-fixtures.md` lists the fixtures, and the comment of each
// one below says what it deals: its cards, their places and ids, and what a check sees.
//
// `practiceFixtureOf` takes the name and returns the fixture: the flags the deal reads, the deck (`deck`), and
// the cards a piles deal adds to its places (`extras`). Both take the card data. `PracticeDrawContent` deals it.

import { type AttemptPhase, FIXTURE_SHIP_SLOT } from './tableReducer';
import {
  BOT_DAMAR_CREW,
  BOT_DRILLS_CREW,
  BOT_ROADBLOCK_CREW,
  BOT_INTERRUPT_PREVENTS_CREW,
  BOT_INTERRUPTS_CREW,
  BOT_REPLACE_CREW,
  BOT_REPLACE_DISCARD,
  BOT_RESPONSES_CREW,
  BOT_STOP_PREVENTS_CORE,
  BOT_WATCH_DOG_CORE,
  BOT_STOP_PREVENTS_CREW,
  BOT_SHIPPED_PREVENTS_CREW,
  PRACTICE_60S_CORE,
  PRACTICE_60S_DRAW_TOP,
  PRACTICE_60S_HAND,
  PRACTICE_60S_TSV,
  PRACTICE_REPLACEMENTS_CORE,
  PRACTICE_REPLACEMENTS_CREW,
  PRACTICE_REPLACEMENTS_DISCARD,
  PRACTICE_REPLACEMENTS_TSV,
  PRACTICE_ABOUT_TO_FAIL_CREW,
  PRACTICE_ABOUT_TO_FAIL_DECK_TSV,
  PRACTICE_ABOUT_TO_FAIL_TSV,
  PRACTICE_ATTEMPT_TRIAL_CORE,
  PRACTICE_ATTEMPT_TRIAL_TSV,
  PRACTICE_ATTRIBUTES_CORE,
  PRACTICE_ATTRIBUTES_STORIL_TSV,
  PRACTICE_ATTRIBUTES_TSV,
  PRACTICE_BOT_COSTS_TSV,
  PRACTICE_BOT_DAMAR_TSV,
  PRACTICE_BOT_RETURN_TSV,
  PRACTICE_BOT_DELEGATED_TSV,
  BOT_DELEGATED_CREW,
  BOT_LEAP_OF_FAITH_CREW,
  BOT_RETURN_CREW,
  PRACTICE_BOT_CONSUME_TSV,
  PRACTICE_BOT_NANOPROBES_TSV,
  PRACTICE_BOT_DRONE_TSV,
  PLAYING_BY_THE_RULES_TITLE,
  PRACTICE_BOT_OVERRUN_TSV,
  OVERRUN_TITLE,
  BOT_OVERRUN_CREW,
  PRACTICE_BOT_AMBASSADORS_TSV,
  BOT_AMBASSADORS_CREW,
  PRACTICE_BOT_RITE_TSV,
  BOT_RITE_CREW,
  PRACTICE_BOT_TRICORDER_TSV,
  BOT_TRICORDER_CREW,
  PRACTICE_BOT_ANDROIDS_TSV,
  BOT_ANDROIDS_CREW,
  PRACTICE_BOT_COUNTED_TSV,
  BOT_COUNTED_CREW,
  PRACTICE_BOT_GAINS_TSV,
  BOT_GAINS_CREW,
  BOT_GAINS_SHIP,
  PRACTICE_BOT_GROUP_GAINS_TSV,
  BOT_GROUP_GAINS_CREW,
  PRACTICE_BOT_REQUIRED_SKILL_TSV,
  BOT_REQUIRED_SKILL_CREW,
  PRACTICE_BOT_MISSION_SKILLS_TSV,
  BOT_MISSION_SKILLS_CREW,
  PRACTICE_BOT_KOBAYASHI_TSV,
  BOT_KOBAYASHI_CORE,
  PRACTICE_BOT_ROUSING_TSV,
  PRACTICE_BOT_CHANGE_OF_HEART_TSV,
  PRACTICE_BOT_LEAP_OF_FAITH_TSV,
  ROUSING_REMINISCENCE_TITLE,
  BOT_ROUSING_CREW,
  BOT_CHANGE_OF_HEART_CREW,
  PRACTICE_BOT_DRILLS_TSV,
  PRACTICE_BOT_DRILLS_HAND_TSV,
  PRACTICE_BOT_REQUIREMENTS_TSV,
  PRACTICE_BOT_FACING_BONUS_TSV,
  PRACTICE_BOT_COSTS_CHANGE_TSV,
  PRACTICE_BOT_INTERRUPT_PREVENTS_TSV,
  PRACTICE_BOT_INTERRUPTS_TSV,
  PRACTICE_BOT_ORDERS_TSV,
  PRACTICE_BOT_REPLACE_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  PRACTICE_BOT_ROADBLOCK_TSV,
  PRACTICE_BOT_SELECT_AGAIN_TSV,
  PRACTICE_BOT_STOP_PREVENTS_TSV,
  PRACTICE_BOT_WATCH_DOG_TSV,
  PRACTICE_BOT_SHIPPED_PREVENTS_TSV,
  PRACTICE_COMPLETION_CORE,
  PRACTICE_COMPLETION_CREW_TSV,
  PRACTICE_COMPLETION_EXTRAS_TSV,
  PRACTICE_COMPLETION_HAND,
  PRACTICE_COMPLETION_TSV,
  PRACTICE_COSTS_CORE,
  PRACTICE_COSTS_CREW,
  PRACTICE_COSTS_LATE_HAND,
  PRACTICE_COSTS_TSV,
  PRACTICE_DECK_TSV,
  PRACTICE_DISSIDENT_CORE,
  PRACTICE_DISSIDENT_DRAW_TOP,
  PRACTICE_DISSIDENT_HAND,
  PRACTICE_DISSIDENT_TSV,
  PRACTICE_DOWNLOADS_DRAW_TOP,
  PRACTICE_DOWNLOADS_HAND,
  PRACTICE_DOWNLOADS_TSV,
  PRACTICE_KMTAR_HAND,
  PRACTICE_KMTAR_TSV,
  PRACTICE_MISSIONS_HAND,
  PRACTICE_MISSIONS_TSV,
  PRACTICE_TRANSWARP_HAND,
  PRACTICE_TRANSWARP_TSV,
  PRACTICE_ORDERS_CORE,
  PRACTICE_ORDERS_CORE_DILEMMA,
  PRACTICE_ORDERS_CREW,
  PRACTICE_ORDERS_CREW_LATE,
  PRACTICE_ORDERS_DISCARD,
  PRACTICE_ORDERS_DRAW_TOP,
  PRACTICE_ORDERS_HAND,
  PRACTICE_ORDERS_ON_SHIP_TSV,
  PRACTICE_ORDERS_TSV,
  PRACTICE_PERMISSIONS_CORE,
  PRACTICE_PERMISSIONS_HAND,
  PRACTICE_PERMISSIONS_TSV,
  PRACTICE_WATCH_DOG_CORE,
  PRACTICE_BORG_OWNERS_CREW,
  PRACTICE_BORG_OWNERS_HAND,
  PRACTICE_BORG_OWNERS_TSV,
  PRACTICE_COMBAT_TSV,
  PRACTICE_COMBAT_CORE,
  PRACTICE_COMBAT_CREW,
  PRACTICE_COMBAT_HAND,
  PRACTICE_COMBAT_DISCARD,
  PRACTICE_ENGAGEMENT_CORE,
  PRACTICE_ENGAGEMENT_HAND,
  PRACTICE_ENGAGEMENT_SHIPS,
  PRACTICE_ENGAGEMENT_TSV,
  PRACTICE_VORTA_DISCIPLINE_TSV,
  PRACTICE_VORTA_DISCIPLINE_CORE,
  PRACTICE_VORTA_DISCIPLINE_CREW,
  PRACTICE_VORTA_DISCIPLINE_HAND,
  PRACTICE_BAR_BRAWL_TSV,
  PRACTICE_BAR_BRAWL_CREW,
  PRACTICE_BAR_BRAWL_HAND,
  PRACTICE_SELF_CHANGE_ORDERS_TSV,
  PRACTICE_SELF_CHANGE_ORDERS_CREW,
  PRACTICE_BEAM_ORDERS_TSV,
  PRACTICE_BEAM_ORDERS_CREW,
  PRACTICE_BEAM_ORDERS_DISCARD,
  PRACTICE_KEPT_CHOICE_ORDERS_TSV,
  PRACTICE_KEPT_CHOICE_ORDERS_CREW,
  PRACTICE_CAPTIVE_ORDERS_TSV,
  PRACTICE_CAPTIVE_ORDERS_CREW,
  PRACTICE_CHAOTIC_SPACE_TSV,
  PRACTICE_STATE_EFFECT_TSV,
  PRACTICE_STATE_EFFECT_CREW,
  PRACTICE_WATCH_DOG_CREW,
  PRACTICE_WATCH_DOG_ON_CORE,
  PRACTICE_WATCH_DOG_TSV,
  PRACTICE_PLAYABLE_CREW,
  PRACTICE_PLAYABLE_DAMAGED_SHIP,
  PRACTICE_PLAYABLE_DAMAGE_TSV,
  PRACTICE_PLAYABLE_HAND,
  PRACTICE_PLAYABLE_ON_DAMAGED_SHIP,
  PRACTICE_PLAYABLE_ON_SHIP,
  PRACTICE_PLAYABLE_SHIP,
  PRACTICE_PLAYABLE_SHIP_SLOT,
  PRACTICE_PLAYABLE_TSV,
  PRACTICE_RECALL_TSV,
  PRACTICE_SET67_TSV,
  PRACTICE_TAIN_HAND,
  PRACTICE_TAIN_TSV,
  PRACTICE_TRIGGERS_CORE,
  PRACTICE_TRIGGERS_CREW,
  PRACTICE_TRIGGERS_HAND,
  PRACTICE_TRIGGERS_SHIP,
  PRACTICE_TRIGGERS_SHIP_SLOT,
  PRACTICE_TRIGGERS_TSV,
  PRACTICE_TURNSTART_TSV,
  PRACTICE_UNIQUE_DISCARDED,
  PRACTICE_UNIQUE_HAND,
  PRACTICE_UNIQUE_IN_PLAY,
  PRACTICE_UNIQUE_TSV,
  PRACTICE_VOYAGER_DISCARD,
  PRACTICE_VOYAGER_ON_MISSION,
  PRACTICE_VOYAGER_SHIP,
  PRACTICE_VOYAGER_SHIP_SLOT,
  PRACTICE_VOYAGER_TSV,
  SECURITY_DRILLS_TITLE,
  SELECT_AGAIN_FIXTURE_TITLE,
} from '../../../lib/practiceDeck';
import { BOT_REVEAL_FIXTURES, type BotRevealFixture } from './attempt';
import type { DeckList } from '../../../types';
import { cardPileFor, deckFromTsv, extractDilemmas, extractDrawDeck, mergeDeckPiles } from '../deckBuilderUtils';
import { chulaPileDeck } from '../../../lib/dilemmaBot/chulaPile';
import { collectorsKey } from '../../../lib/dilemmaBot/opponentPile';

// The cards a piles fixture adds to the deal of `resetWithPiles`, by place, as rows of the card data.
export interface FixtureExtras {
  hand: any[];
  crew: any[];
  core: any[];
  lateHand: any[];
  drawTop?: any[];
  discard?: any[];
  // `crew` (#2650): the personnel aboard the ship, face up.
  ships?: { slot: number; row: any; placedOn?: any[]; crew?: any[] }[];
  placedOnShip?: any[];
  placedOnMission?: { slot: number; rows: any[] }[];
  // The cards placed on the last card of `core` (#2518), face up.
  placedOnCore?: any[];
  // The deal's hand of 7 goes to the draw deck (#2518), so the hand holds only `hand` and `lateHand`.
  noHand?: boolean;
  // The deal's 4 core events go to the draw deck (#3309), so the core holds only `core`.
  noCore?: boolean;
}

export interface PracticeFixture {
  // A piles deal (`resetWithPiles`), with the fixture's extras.
  piles: boolean;
  // The phase of the attempt the deal starts, or null for none.
  attemptPhase: AttemptPhase | null;
  // A bot game, and the dilemma a revealing bot fixture reveals.
  bot: boolean;
  botReveal: BotRevealFixture | null;
  // A plain new game dealt unshuffled.
  turnStart: boolean;
  // The fixtures whose deal does more after the deal: an event resolving, Five of Twelve at Archer IV, the bot's orders.
  resolving: boolean;
  aboutToFail: boolean;
  botOrders: boolean;
  // The fixture's deck, which the deal and the restore share.
  deck: (data: any[]) => DeckList;
  // The cards the piles deal adds, or null.
  extras: (data: any[]) => FixtureExtras | null;
}

// The fixture of `?fixture=<name>`, or null when the name is none of them.
export function practiceFixtureOf(fixture: string | null): PracticeFixture | null {
  // Each fixture deals the same table on every load and keeps its game under
  // `practiceGame:fixture=<value>` (`practiceGameKey`); `?reset=1` deals it again.
  // `?fixture=1` deals a plain new game: the missions, no hand (#1115), and the rest of the deck in
  // the draw deck and the dilemma pile; the brig, the core, the dilemma stack and the ship rows are
  // empty, and the turn column shows "Draw 7" (`draw-opening-hand`).
  // `?fixture=piles` (#802) deals the same fixture deck as `?fixture=1`, then places a big
  // away team and a crewed ship, for the card list panel checks (`resetWithPiles`). In deck order, with
  // no shuffle: mission 0, Moab IV, a planet mission, holds the away team of 20; mission 1, Angel I, a
  // planet mission, has an empty ship row (`practice_drag.sh card-39 ship-row-1` puts a ship there);
  // mission 2, Bilana System, a space mission, holds the ship with a crew of 12, one event placed on it
  // and 3 dilemmas under it, shown as slivers. The brig holds 2 personnel, the core 4 events, and the
  // dilemma stack is empty. The hand of 7 (`FIXTURE_HAND`): the Tricorder (`card-1`), two events
  // (`card-7`, `card-8`), two interrupts (`card-9`, `card-10`) and two ships (`card-39`, `card-40`).
  const isPilesFixture = fixture === 'piles';
  // `?fixture=costs` (#1654) deals the piles table with the cards of the cost models added: Borg
  // Nanoprobes, Goran and the cards of the later models in the hand, and a Borg in the ship's crew
  // (`PRACTICE_COSTS_TSV`, `PRACTICE_COSTS_LATE_HAND`). The cards of the piles deal keep their ids.
  // `?fixture=resolving` (#1728) deals the costs table with These Are The Voyages already resolving:
  // moved from the hand into the resolving zone, charged 1 and logged "Played These Are The Voyages
  // (cost 1)", so the page opens on its resolve prompt.
  const isResolvingFixture = fixture === 'resolving';
  // `?fixture=recall` (#1764) deals the costs table with Miracle Working and Vidiian Organ Bank in the
  // discard pile, with the last ids (`PRACTICE_RECALL_TSV`, `extraDiscard`). Open the discard pile's panel
  // and drag one up to the Play target: Miracle Working plays at cost 2; Vidiian Organ Bank is refused
  // until two missions are complete (`mission-toggle-<i>`), then plays at cost 1.
  const isRecallFixture = fixture === 'recall';
  const isCostsFixture = fixture === 'costs' || isResolvingFixture || isRecallFixture;
  // `?fixture=attributes` (#1666) deals the piles table with a [TN] personnel in the ship's crew and
  // Dark Dissension in the core, for the arrows of the attribute bands (`PRACTICE_ATTRIBUTES_TSV`, and
  // Storil after Kira, `PRACTICE_ATTRIBUTES_STORIL_TSV`). Kira's
  // band in the crew panel shows Integrity with a red down arrow and Cunning with a green up arrow, and the
  // ship's band its Range +1 (Soliton Wave) with a green up arrow.
  const isAttributesFixture = fixture === 'attributes';
  // `?fixture=completion` (#1757) deals the piles table with the five missions whose completion acts on the
  // player's cards, and Population 9 Billion - All Borg in the draw deck (`PRACTICE_COMPLETION_TSV`). It has
  // no headquarters. Weyoun Loyal Subject of the Dominion and Heyath Yar end the crew at Bassen Rift (#2269,
  // `PRACTICE_COMPLETION_CREW_TSV`): a completion there after an attempt asks for its cover first. Respect in Diversity
  // is in the core and Homeward Bound ends the hand (#2507, `PRACTICE_COMPLETION_EXTRAS_TSV`).
  const isCompletionFixture = fixture === 'completion';
  // `?fixture=voyager` (#2488) deals the piles table of a Voyager deck with no headquarters (`PRACTICE_VOYAGER_TSV`):
  // Aldea, Starbase 718, Bassen Rift, Caretaker's Array and Gateway, Finding Our Way placed on Caretaker's Array (slot 3),
  // U.S.S. Voyager Home Away From Home with no crew on its ship row, and Kes Curious Ocampa and Joe Carey Next In Line in
  // the discard pile. Complete Starbase 718 (`mission-toggle-1`): its panel offers the two, and as their destination U.S.S.
  // Voyager and the crewed U.S.S. Relativity, a [Voy] ship too; a pick of Voyager places them aboard it (`crew-<its id>`).
  const isVoyagerFixture = fixture === 'voyager';
  // `?fixture=set67` (#1828) deals the piles table with Cheron, Caldos IV and Crescent Nebula, the missions of set 67.
  const isSet67Fixture = fixture === 'set67';
  // `?fixture=missions` (#1754) deals the piles table with the two missions whose text spends counters in slots 0
  // and 1, a [TOS] personnel at the end of the hand, and two personnel the slot-1 mission downloads
  // (`PRACTICE_MISSIONS_TSV`, which names them): Bilana System stays in slot 2, with Metron Arena and Curnab Sector
  // after it, and a play of Robert Tomlinson into the slot-0 away team offers that mission's spend.
  const isMissionsFixture = fixture === 'missions';
  // `?fixture=transwarp` (#2612) deals the piles table with Grid 986 in slot 2, where the crewed ship is, and Transwarp
  // Conduit at the end of the hand (`PRACTICE_TRANSWARP_TSV`): its order moves that ship to any other mission.
  const isTranswarpFixture = fixture === 'transwarp';
  // `?fixture=turnstart` (#2162) deals a plain new game, as `?fixture=1` does, of `PRACTICE_TURNSTART_TSV` and in its
  // order, with no shuffle of the draw deck or the dilemma pile, so Draw 7 deals the same hand every time. Its
  // missions are Ceti Alpha V Forge Settlement, Boreth Place of Questions and Qo'noS Heart of the Empire, then
  // Ferenginar Financial Hub and Kreetassa Perform Intricate Ritual (#2175); To Rule in Hell and Kahless are the last
  // two cards of the draw deck, Felicium above them, the Rituals Alvera Tree Ritual and Klingon Tea Ceremony above
  // Felicium, and Levin (#2148) the top card. Draw 7 deals Levin into the hand, and Forge Settlement, Boreth,
  // Kreetassa and Levin show the ability mark on their cards (#3115, #3258); Use on Forge Settlement asks for a discard and puts To Rule in Hell in the hand; Use on
  // Levin discards him and downloads Felicium; Use on Kreetassa downloads up to both Rituals, the first picked into the
  // core and the other to the discard pile; after Next turn the Forge Settlement mark shows again and Boreth's,
  // Kreetassa's and Levin's, of the first turn only, do not.
  const isTurnStartFixture = fixture === 'turnstart';
  // `?fixture=playable` (#1856) deals the piles table with Earth Cradle of the Federation on the crewed ship's
  // slot, a [Rom] ship on another, and four cards at the end of the hand, for the play-place highlight
  // (`PRACTICE_PLAYABLE_TSV`). A drag of Deanna Troi glows on `mission-on-2` and the Relativity's crew, Tomek
  // on Haakona's crew, the Reliant on `ship-row-2`; Shuttlepod One, with no Enterprise, shows the plain highlight.
  // Two ships are damaged (#2188, `PRACTICE_PLAYABLE_DAMAGE_TSV`): in the discard segment the "Damage" chip shows for
  // U.S.S. Galaxy at Earth, a headquarters, and not for Haakona at Metron Arena. Tosk Noble Prey in the Relativity's
  // crew (#2189) offers his mandatory "lose 5 points" there too, with no Skip.
  const isPlayableFixture = fixture === 'playable';
  // `?fixture=kmtar` (#1762) deals the piles table with five missions whose non-headquarters ones require
  // Diplomacy, and K'mtar at the end of the hand, so a play of him offers the download (`PRACTICE_KMTAR_TSV`).
  // The three events it adds to the draw deck shift the ids after them.
  const isKmtarFixture = fixture === 'kmtar';
  // `?fixture=tain` (#1800) deals the piles table with five missions whose non-headquarters ones require
  // Intelligence, and Enabran Tain "Retired" Spymaster at the end of the hand, for his "when you play" effect,
  // with its condition met, and after him the cards of `PRACTICE_TAIN_HAND`. The piles cards keep their ids.
  const isTainFixture = fixture === 'tain';
  // `?fixture=dissident` (#1763) deals the piles table with The New Resistance in the core, a Dissident at the
  // end of the hand and another on top of the draw deck (`PRACTICE_DISSIDENT_TSV`, `extraDrawTop`): a play of
  // Leeta, of cost 0, offers the reveal, and Damar then plays at cost 1. Her play also opens her "when you
  // play" discard step (#1808).
  const isDissidentFixture = fixture === 'dissident';
  // `?fixture=orders` (#1866) deals the piles table with three events with an order in the core, Damar and a [Fer]
  // personnel in the crew at Bilana System, and a [Car] ship at the end of the hand, and Renewal Scroll in the
  // core with Kira Nerys The Intendant in the discard pile, Foresight in the core with Seven of Nine Efficient
  // Analyst and a [Bor] personnel in the crew (#2017), Borg Nanoprobes in the crew with Limited Welcome, a dilemma,
  // at the end of the core (#2013), and Three of Nine Tactician Drone (#2015) in that crew (`PRACTICE_ORDERS_TSV`).
  // After "Go to orders" the core cards, and Damar, Seven, Borg Nanoprobes, Three of Nine and Two of Nine in the crew
  // panel, show the "Order" badge. For #2020, Furel Resistance Scout, two Bajoran Resistance personnel and a
  // Genetically Enhanced one follow in the crew, and They're Still Coming Through! ends the core: their orders lose 5
  // points, so they show no "Order" badge until the score is above 0. B'Elanna Torres Straightforward Engineer (#2019)
  // follows them, and the ship holds, after the piles deal's placed event, Crippling Attack and Pierce Their Defenses
  // (`PRACTICE_ORDERS_ON_SHIP_TSV`): her order offers those two Damage cards. Dukat (#2016) follows her, and Two of
  // Nine Transtator Drone follows, before Sulan (#2022): his order chooses one of three effects (#2018).
  // Seven's second order (#2023) exchanges a card of the hand with the top card of the draw deck.
  // For #2024, Data From the City of Rateg and Roger Korby follow Two of Nine in the crew; their orders name a card,
  // which shows "Named: …" on the card in the crew panel.
  // For #2021, Geordi La Forge Battleship Engineer and Brunt FCA Liquidator follow Korby in the crew: their orders return
  // them to hand, Geordi's to place the ship at another mission, Brunt's to destroy an event.
  const isOrdersFixture = fixture === 'orders';
  // `?fixture=triggers` (#1904) deals the piles table with VIP Welcome and Noble Intentions in the core, Enrique Muniz
  // in the crew at Bilana System, U.S.S. Enterprise-E Federation Envoy on the ship row of Moab IV, and a [DS9]
  // Cardassian and a [SF] Vulcan in hand (`PRACTICE_TRIGGERS_TSV`). A double-tap on Moab IV offers the Envoy's score
  // (`trigger-offer`); a play of Garak offers VIP Welcome's draw and Enrique's, a play of T'Pol Noble Intentions.
  const isTriggersFixture = fixture === 'triggers';
  // `?fixture=unique` (#1821) deals the piles table with a second copy of a unique personnel in play, of one in
  // the discard pile, and two copies each of a "(limit one per mission)" and a "(limit one per ship)" event
  // (`PRACTICE_UNIQUE_TSV`). With "Check uniqueness and limits" on, a play of the second Yarka warns, the second
  // Vina does not, the second Roadblock or Leader warns on the mission card or ship that holds the first, and
  // Julian Bashir Medical Staffer warns, since Julian Bashir Nostalgic Doctor of the same card title is in play (#1944).
  const isUniqueFixture = fixture === 'unique';
  // `?fixture=downloads` (#1810) deals the piles table with Opaka Kai of Bajor and Jean-Luc Picard Vintner at the
  // end of the hand, whose plays download into hand, and two [Baj] personnel on top of the draw deck, then the
  // rest of `PRACTICE_DOWNLOADS_TSV`; the draw deck holds [TNG] personnel for Picard. Play Jem'Hadar Attack Ship
  // before Gelnon. The piles cards keep their ids.
  const isDownloadsFixture = fixture === 'downloads';
  // `?fixture=60s` (#1826) deals the piles table with Blue Skies in the core, and Tavana, Qartum, The Crossing and a
  // Federation personnel at the end of the hand, and their downloads on top of the draw deck (`PRACTICE_60S_TSV`).
  // The counters read "capped at 7 (Blue Skies)".
  const is60sFixture = fixture === '60s';
  // `?fixture=replacements` (#2439) deals the piles table with Cardassian Protectorate and Emanations at the end of the
  // core, T'Pol Non-believer at the end of the crew at Bilana System and Common Cause in the discard pile
  // (`PRACTICE_REPLACEMENTS_TSV`). A tap of the draw deck in the play and draw segment spends a counter and holds
  // the draw for Cardassian Protectorate's offer. An attempt at Bilana System, completed with T'Pol picked for its
  // Leadership in the cover step, offers her take: a take of Common Cause puts it on the bottom of the draw deck instead,
  // and the log names Emanations.
  const isReplacementsFixture = fixture === 'replacements';
  // `?fixture=permissions` (#1916) deals the piles table with Particle 010 at the end of the hand and Rule of
  // Acquisition #6 in the core, for the warnings of a play requirement and of a spend of counters to draw
  // (`PRACTICE_PERMISSIONS_TSV`). With "Check uniqueness and limits" on, a play of Particle 010 into the core
  // shows a `charge-warning` with `data-rule="playRequirement"`, and a draw from the draw deck one with
  // `data-rule="spendToDraw"`. With no Ba'ku Planet in play, a drag of Anij makes no slot glow, and her play
  // warns with `data-rule="playPlace"`.
  const isPermissionsFixture = fixture === 'permissions';
  // `?fixture=watch-dog` (#2518) deals the piles table with an empty hand, Watch Dog at the end of the core with
  // Lustful Distraction placed on it, and two [AU][SF] personnel at the end of the crew (`PRACTICE_WATCH_DOG_TSV`). In
  // the orders segment Lustful Distraction offers its order from on Watch Dog; a card drawn into the hand closes it.
  const isWatchDogFixture = fixture === 'watch-dog';
  // `?fixture=borg-owners` (#2461) deals the piles table with three [Bor] personnel at the end of the crew, and One With
  // the Borg, Acclimation Drone and The Perfect Tool at the end of the hand (`PRACTICE_BORG_OWNERS_TSV`).
  const isBorgOwnersFixture = fixture === 'borg-owners';
  // `?fixture=combat` (#2649) deals the piles table with Just Like Old Times and Brutal Struggle (#2676) at the end of
  // the core, Lupaza Resistance Fighter at the end of the crew at Bilana System, The Warrior's Anthem at the end of the
  // hand and Let Honor Guide You in the discard pile (`PRACTICE_COMBAT_TSV`). In the orders segment each event's order
  // begins combat with that crew; Enter takes the opponent's total; a win of Just Like Old Times offers the interrupt.
  const isCombatFixture = fixture === 'combat';
  // `?fixture=engagement` (#2650) deals the piles table with BaH! and We Will Not Surrender at the end of the core, Render
  // Assistance at the end of the hand, and at Bilana System I.K.S. Lukara, staffed by four Klingons, and I.K.S. Pagh,
  // with no crew (`PRACTICE_ENGAGEMENT_TSV`). In the orders segment each event's order begins an engagement with
  // I.K.S. Lukara; Enter takes the opponent's Shields. All-Out War and Born for Conquest (#2652) follow them in the core,
  // for combat or an engagement with the Lukara and its crew, and Precise Attack (#2653), for the Lukara with Kahmis's
  // Leadership aboard. The Killers Are Here (#2737) follows, for U.S.S. Constitution and its three [TOS] Assassins.
  // Organ Harvesting, Culling Raid and The Will of the Collective (#2654) end the core, for Vidiian Interceptor and its
  // three [Vid] personnel and Borg Sphere and its four [Bor] drones.
  // Ja'chuq (#2734) ends the hand: a won engagement of the Lukara, with Kahmis's [Kli] Leadership aboard, offers it.
  const isEngagementFixture = fixture === 'engagement';
  // `?fixture=vorta-discipline` (#2646) deals the piles table with a Treachery Vorta and a Jem'Hadar at the end of the
  // crew at Bilana System, two events in the core and Vorta Discipline at the end of the hand
  // (`PRACTICE_VORTA_DISCIPLINE_TSV`), for its Order in the orders segment.
  const isVortaDisciplineFixture = fixture === 'vorta-discipline';
  // `?fixture=bar-brawl` (#2736) deals the piles table with three [Pa] Klingons at the end of the crew at Bilana System and
  // Bar Brawl at the end of the hand (`PRACTICE_BAR_BRAWL_TSV`), for its Order in the orders segment.
  const isBarBrawlFixture = fixture === 'bar-brawl';
  // `?fixture=self-change-orders` (#3051) deals the piles table with Kilana Dissembling Envoy, a Changeling, Four of
  // Twelve Standardization Drone and an equipment at the end of the crew at Bilana System
  // (`PRACTICE_SELF_CHANGE_ORDERS_TSV`), for their Orders in the orders segment.
  const isSelfChangeOrdersFixture = fixture === 'self-change-orders';
  // `?fixture=beam-orders` (#3056) deals the piles table with Robin Lefler Mission Specialist and Joaquin Superhuman
  // Lieutenant at the end of the crew at Bilana System and a ship in the discard pile (`PRACTICE_BEAM_ORDERS_TSV`), for
  // their Orders in the orders segment.
  const isBeamOrdersFixture = fixture === 'beam-orders';
  // `?fixture=kept-choice-orders` (#3054) deals the piles table with Benjamin Sisko Outlaw and Marouk Placing Orders at
  // the end of the crew at Bilana System (`PRACTICE_KEPT_CHOICE_ORDERS_TSV`), for their Orders in the orders segment.
  const isKeptChoiceOrdersFixture = fixture === 'kept-choice-orders';
  // `?fixture=captive-orders` (#3055) deals the piles table with Yelgrun Blunt Negotiator and Markus Forbes Extraction
  // Specialist at the end of the crew at Bilana System (`PRACTICE_CAPTIVE_ORDERS_TSV`), for their Orders in the orders
  // segment.
  const isCaptiveOrdersFixture = fixture === 'captive-orders';
  // `?fixture=chaotic-space` (#3284) deals the piles table with Chaotic Space placed on the crewed ship at Bilana System
  // (`PRACTICE_CHAOTIC_SPACE_TSV`), for its spend of four counters in the play and draw segment.
  const isChaoticSpaceFixture = fixture === 'chaotic-space';
  // `?fixture=state-effect` (#3099) deals the piles table with Kes Curious Ocampa at the end of the crew at Bilana System
  // (`PRACTICE_STATE_EFFECT_TSV`). Moab IV, mission 0, is an uncompleted planet mission: marking it complete places her
  // in the discard pile, a state effect.
  const isStateEffectFixture = fixture === 'state-effect';
  // `?fixture=attempt` (#1169) deals the piles table, the same cards and ids, then starts an attempt at
  // Bilana System with the crewed ship and the popup's defaults: the 12 unstopped crew less the 3
  // dilemmas under the mission, so the strip reads "draw/spend 9". Before that it places 4 cards on
  // Bilana System, face up (`fixtureAttemptPlacedOn`): 2 dilemmas of the pile, then 2 events of the
  // core. It then switches to the facing phase, one phase entry in the log, and moves the top 4
  // dilemmas of the pile into the stack, face down (`fixtureAttemptStack`).
  // `?fixture=attempt-choose` (#1189) places the same cards and starts the same attempt, and stops in
  // the dilemma choice: phase `'choose'`, `drawn` 0, an empty stack and an empty dilemma hand.
  // `?fixture=attempt-trial` (#2170) deals the `?fixture=attempt` table with The Trial Never Ended at the end of the
  // core (`PRACTICE_ATTEMPT_TRIAL_TSV`), for the "about to be overcome" offer of a solo attempt.
  // `?fixture=about-to-fail` (#2196) deals the piles table with Archer IV in place of Moab IV and Five of Twelve in its
  // away team (`PRACTICE_ABOUT_TO_FAIL_TSV`), and starts that away team's attempt there in the facing phase, with the
  // same stack and no placed cards, for the pending fail of Attempt done and its offers.
  const isAttemptTrialFixture = fixture === 'attempt-trial';
  const isAboutToFailFixture = fixture === 'about-to-fail';
  const attemptFixturePhase: AttemptPhase | null =
    fixture === 'attempt' || isAttemptTrialFixture || isAboutToFailFixture ? 'face' : fixture === 'attempt-choose' ? 'choose' : null;
  const isAttemptFixture = attemptFixturePhase !== null;
  // `?fixture=bot` (#1289) deals the piles table as a bot game (`opponent: 'bot'`), with the Chula pile
  // (`chulaPileDeck`) in place of the deck's dilemmas, in pile order, so the 3 dilemmas under Bilana
  // System are Chula dilemmas. It has no `botPile`, so it plays the Chula pile. The game menu shows
  // "<deck> vs the bot (<pile>)" (`game-menu-bot-game`), and Reset deals a bot game again.
  // `?fixture=bot-label` (#1519) deals the same bot table with a Well-Prepared Defenses in the dilemma
  // pile, and starts a bot attempt whose facing stack has it on top, revealed, for the bot's label.
  // `?fixture=bot-resolve-noeffect` (#1589) does the same with a Conflict of Interests, for "No effect",
  // and `?fixture=bot-resolve-choice` (#1593) with a Covert Extraction, for the player's choice, and
  // `?fixture=bot-resolve-pattern` (#1594) with A Pattern of Lies, whose roll the reveal keeps, and
  // `?fixture=bot-resolve-becalmed` (#1628) with Becalmed, whose roll and check the preview names.
  const botRevealFixture = fixture && Object.hasOwn(BOT_REVEAL_FIXTURES, fixture) ? BOT_REVEAL_FIXTURES[fixture] : null;
  // `?fixture=bot-costs` (#1738) deals the `?fixture=bot` table with Ptol at the end of the hand. His play
  // reveals the top four of the bot's dilemma pile, costs 5 less the dual dilemmas among them, and puts the
  // four on the bottom in one `batch`; the page opens the dilemma pile's reveal panel at the bottom on them.
  // `?fixture=bot-roadblock` (#1789) deals it with Self-Replicating Roadblock at the end of the hand instead, then (#2513)
  // Ohhhh! Nothing Happened! and The Manheim Effect, then (#2520) the Temporal interrupts Quick Trip and Relative Dimensions, and Callaghan at the end of the crew.
  // `?fixture=bot-orders` (#2026) deals it with Krim and Joachim in the crew, Moab IV completed, a Chula dilemma beneath
  // it and its copy on top of the bot's pile, and a score of 5 (`PRACTICE_BOT_ORDERS_TSV` says why).
  const botExtraTsv =
    fixture === 'bot-costs'
      ? PRACTICE_BOT_COSTS_TSV
      : fixture === 'bot-orders'
        ? PRACTICE_BOT_ORDERS_TSV
        : fixture === 'bot-roadblock'
          ? PRACTICE_BOT_ROADBLOCK_TSV
          : fixture === 'bot-select-again'
            ? PRACTICE_BOT_SELECT_AGAIN_TSV
            : fixture === 'bot-drills'
              ? `${PRACTICE_BOT_DRILLS_TSV}\n${PRACTICE_BOT_DRILLS_HAND_TSV}\n${PRACTICE_BOT_REQUIREMENTS_TSV}\n${PRACTICE_BOT_FACING_BONUS_TSV}\n${PRACTICE_BOT_COSTS_CHANGE_TSV}`
              : fixture === 'bot-responses'
                ? `${PRACTICE_BOT_RESPONSES_TSV}\n${PRACTICE_BOT_INTERRUPTS_TSV}\n${PRACTICE_BOT_REPLACE_TSV}\n${PRACTICE_BOT_INTERRUPT_PREVENTS_TSV}\n${PRACTICE_BOT_STOP_PREVENTS_TSV}\n${PRACTICE_BOT_WATCH_DOG_TSV}\n${PRACTICE_BOT_SHIPPED_PREVENTS_TSV}`
                : fixture === 'bot-damar'
                  ? PRACTICE_BOT_DAMAR_TSV
                  : fixture === 'bot-resolve-return'
                    ? PRACTICE_BOT_RETURN_TSV
                    : fixture === 'bot-consume'
                      ? PRACTICE_BOT_CONSUME_TSV
                      : fixture === 'bot-space-seed-nanoprobes'
                        ? PRACTICE_BOT_NANOPROBES_TSV
                        : fixture === 'bot-space-seed-drone'
                          ? PRACTICE_BOT_DRONE_TSV
                          : fixture === 'bot-overrun'
                            ? PRACTICE_BOT_OVERRUN_TSV
                            : fixture === 'bot-rousing'
                              ? PRACTICE_BOT_ROUSING_TSV
                              : fixture === 'bot-ambassadors'
                                ? PRACTICE_BOT_AMBASSADORS_TSV
                                : fixture === 'bot-change-of-heart'
                                  ? PRACTICE_BOT_CHANGE_OF_HEART_TSV
                                  : fixture === 'bot-resolve-choice'
                                    ? PRACTICE_BOT_DELEGATED_TSV
                                    : fixture === 'bot-resolve-pattern'
                                      ? PRACTICE_BOT_LEAP_OF_FAITH_TSV
                                      : fixture === 'bot-rite'
                                        ? PRACTICE_BOT_RITE_TSV
                                        : fixture === 'bot-tricorder'
                                          ? PRACTICE_BOT_TRICORDER_TSV
                                          : fixture === 'bot-androids'
                                            ? PRACTICE_BOT_ANDROIDS_TSV
                                            : fixture === 'bot-counted'
                                              ? PRACTICE_BOT_COUNTED_TSV
                                              : fixture === 'bot-gains'
                                                ? PRACTICE_BOT_GAINS_TSV
                                                : fixture === 'bot-group-gains'
                                                  ? PRACTICE_BOT_GROUP_GAINS_TSV
                                                  : fixture === 'bot-required-skill'
                                                    ? PRACTICE_BOT_REQUIRED_SKILL_TSV
                                                    : fixture === 'bot-mission-skills'
                                                      ? PRACTICE_BOT_MISSION_SKILLS_TSV
                                                      : fixture === 'bot-kobayashi'
                                                        ? PRACTICE_BOT_KOBAYASHI_TSV
                                                        : null;
  const isBotCostsFixture = botExtraTsv !== null;
  const isBotFixture = fixture === 'bot' || isBotCostsFixture || botRevealFixture !== null;
  const isFixture =
    fixture === '1' ||
    isPilesFixture ||
    isCostsFixture ||
    isAttributesFixture ||
    isCompletionFixture ||
    isVoyagerFixture ||
    isSet67Fixture ||
    isMissionsFixture ||
    isTranswarpFixture ||
    isTurnStartFixture ||
    isPlayableFixture ||
    isKmtarFixture ||
    isTainFixture ||
    isDissidentFixture ||
    isOrdersFixture ||
    isTriggersFixture ||
    isUniqueFixture ||
    isDownloadsFixture ||
    is60sFixture ||
    isReplacementsFixture ||
    isPermissionsFixture ||
    isWatchDogFixture ||
    isBorgOwnersFixture ||
    isCombatFixture ||
    isEngagementFixture ||
    isVortaDisciplineFixture ||
    isBarBrawlFixture ||
    isSelfChangeOrdersFixture ||
    isBeamOrdersFixture ||
    isKeptChoiceOrdersFixture ||
    isCaptiveOrdersFixture ||
    isChaoticSpaceFixture ||
    isStateEffectFixture ||
    isAttemptFixture ||
    isBotFixture;
  if (!isFixture) return null;
  const piles =
    isPilesFixture ||
    isCostsFixture ||
    isAttributesFixture ||
    isCompletionFixture ||
    isVoyagerFixture ||
    isSet67Fixture ||
    isMissionsFixture ||
    isTranswarpFixture ||
    isPlayableFixture ||
    isKmtarFixture ||
    isTainFixture ||
    isDissidentFixture ||
    isOrdersFixture ||
    isTriggersFixture ||
    isUniqueFixture ||
    isDownloadsFixture ||
    is60sFixture ||
    isReplacementsFixture ||
    isPermissionsFixture ||
    isWatchDogFixture ||
    isBorgOwnersFixture ||
    isCombatFixture ||
    isEngagementFixture ||
    isVortaDisciplineFixture ||
    isBarBrawlFixture ||
    isSelfChangeOrdersFixture ||
    isBeamOrdersFixture ||
    isKeptChoiceOrdersFixture ||
    isCaptiveOrdersFixture ||
    isChaoticSpaceFixture ||
    isStateEffectFixture ||
    isAttemptFixture ||
    isBotFixture;
  const withData = (data: any[]) => {
    // The deck of the fixture route, which the deal and the restore share. The bot fixture's holds the
    // Chula pile in place of the fixture deck's dilemmas (#1289).
    // The cards `?fixture=costs` adds (#1654), split into the hand's, the crew's and the core's (#1713).
    const costsFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_COSTS_TSV, data));
      const crew = (row: any) => row.originalName === PRACTICE_COSTS_CREW;
      const core = (row: any) => row.originalName === PRACTICE_COSTS_CORE;
      const late = (row: any) => PRACTICE_COSTS_LATE_HAND.includes(row.originalName);
      return {
        hand: rows.filter((r) => !crew(r) && !core(r) && !late(r)),
        crew: rows.filter(crew),
        core: rows.filter(core),
        // The hand's last cards (#1727), in the order of `PRACTICE_COSTS_LATE_HAND`.
        lateHand: PRACTICE_COSTS_LATE_HAND.flatMap((name) => rows.filter((r) => r.originalName === name)),
        ...(isRecallFixture ? { discard: extractDrawDeck(deckFromTsv(PRACTICE_RECALL_TSV, data)) } : {}),
      };
    };
    // The cards `?fixture=attributes` adds (#1666), split into the crew's and the core's.
    const attributesFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(`${PRACTICE_ATTRIBUTES_TSV}\n${PRACTICE_ATTRIBUTES_STORIL_TSV}`, data));
      const core = (row: any) => PRACTICE_ATTRIBUTES_CORE.includes(row.originalName);
      return {
        hand: [] as any[],
        crew: rows.filter((r) => !core(r)),
        core: PRACTICE_ATTRIBUTES_CORE.flatMap((name) => rows.filter((r) => r.originalName === name)),
        lateHand: [] as any[],
      };
    };
    // The card `?fixture=missions` adds to the end of the hand (#1754): Robert Tomlinson, a [TOS] personnel.
    const missionsFixtureExtras = () => ({
      hand: [] as any[],
      crew: [] as any[],
      core: [] as any[],
      lateHand: extractDrawDeck(deckFromTsv(PRACTICE_MISSIONS_TSV, data)).filter((r: any) => r.originalName === PRACTICE_MISSIONS_HAND),
    });
    // The card `?fixture=transwarp` adds to the end of the hand (#2612): Transwarp Conduit.
    const transwarpFixtureExtras = () => ({
      hand: [] as any[],
      crew: [] as any[],
      core: [] as any[],
      lateHand: extractDrawDeck(deckFromTsv(PRACTICE_TRANSWARP_TSV, data)).filter((r: any) => r.originalName === PRACTICE_TRANSWARP_HAND),
    });
    // The cards `?fixture=playable` adds (#1856): a [TOS] personnel and Tosk (#2189) to the crew, a [Rom] ship on a ship row, and
    // four cards at the end of the hand; and for damage (#2188) a [Fed] ship on Earth's ship row, and Damage cards on it
    // and on the [Rom] ship.
    const playableFixtureExtras = () => {
      const deck = { ...deckFromTsv(PRACTICE_PLAYABLE_TSV, data), ...deckFromTsv(PRACTICE_PLAYABLE_DAMAGE_TSV, data) };
      const rows = [...extractDrawDeck(deck), ...extractDilemmas(deck)];
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_PLAYABLE_CREW),
        core: [] as any[],
        lateHand: named(PRACTICE_PLAYABLE_HAND),
        ships: [
          ...named([PRACTICE_PLAYABLE_SHIP]).map((row) => ({
            slot: PRACTICE_PLAYABLE_SHIP_SLOT,
            row,
            placedOn: named(PRACTICE_PLAYABLE_ON_SHIP),
          })),
          ...named([PRACTICE_PLAYABLE_DAMAGED_SHIP]).map((row) => ({
            slot: FIXTURE_SHIP_SLOT,
            row,
            placedOn: named(PRACTICE_PLAYABLE_ON_DAMAGED_SHIP),
          })),
        ],
      };
    };
    // The card `?fixture=kmtar` adds to the end of the hand (#1762): K'mtar.
    const kmtarFixtureExtras = () => ({
      hand: [] as any[],
      crew: [] as any[],
      core: [] as any[],
      lateHand: extractDrawDeck(deckFromTsv(PRACTICE_KMTAR_TSV, data)).filter((r: any) => r.originalName === PRACTICE_KMTAR_HAND),
    });
    // The cards `?fixture=tain` adds to the end of the hand (#1800): Enabran Tain "Retired" Spymaster, then the
    // three personnel that examine the top of the draw deck (#1809).
    const tainFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_TAIN_TSV, data));
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: [] as any[],
        lateHand: PRACTICE_TAIN_HAND.flatMap((name) => rows.filter((r: any) => r.originalName === name)),
      };
    };
    // The cards `?fixture=dissident` adds (#1763): The New Resistance to the core, Leeta to the end of the hand,
    // and Damar on top of the draw deck.
    const dissidentFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_DISSIDENT_TSV, data));
      const named = (name: string) => rows.filter((r: any) => r.originalName === name);
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: named(PRACTICE_DISSIDENT_CORE),
        lateHand: named(PRACTICE_DISSIDENT_HAND),
        drawTop: named(PRACTICE_DISSIDENT_DRAW_TOP),
      };
    };
    // The cards `?fixture=permissions` adds (#1916): Rule of Acquisition #6 to the core, Particle 010 to the end of the hand.
    const permissionsFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_PERMISSIONS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return { hand: [] as any[], crew: [] as any[], core: named(PRACTICE_PERMISSIONS_CORE), lateHand: named(PRACTICE_PERMISSIONS_HAND) };
    };
    // The cards `?fixture=borg-owners` adds (#2461): three [Bor] personnel to the crew, the three cards to the end of the hand.
    const borgOwnersFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_BORG_OWNERS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return { hand: [] as any[], crew: named(PRACTICE_BORG_OWNERS_CREW), core: [] as any[], lateHand: named(PRACTICE_BORG_OWNERS_HAND) };
    };
    // The cards `?fixture=combat` adds (#2649): Just Like Old Times and Brutal Struggle (#2676) to the core, a Bajoran
    // Resistance personnel to the crew, The Warrior's Anthem to the end of the hand and an Assault event to the discard
    // pile (#2651).
    const combatFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_COMBAT_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_COMBAT_CREW),
        core: named(PRACTICE_COMBAT_CORE),
        lateHand: named(PRACTICE_COMBAT_HAND),
        discard: named(PRACTICE_COMBAT_DISCARD),
      };
    };
    // The cards `?fixture=engagement` adds (#2650, #2652): the four events to the core, Render Assistance and Ja'chuq (#2734) to the end of the hand,
    // and the two Klingon ships, one with its crew, to Bilana System.
    const engagementFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_ENGAGEMENT_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: named(PRACTICE_ENGAGEMENT_CORE),
        lateHand: named(PRACTICE_ENGAGEMENT_HAND),
        ships: PRACTICE_ENGAGEMENT_SHIPS.flatMap(({ ship, crew }) =>
          named([ship]).map((row) => ({ slot: FIXTURE_SHIP_SLOT, row, crew: named(crew) })),
        ),
      };
    };
    // The cards `?fixture=bar-brawl` adds (#2736): three [Pa] Klingons to the crew, Bar Brawl to the end of the hand.
    const barBrawlFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_BAR_BRAWL_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_BAR_BRAWL_CREW),
        core: [] as any[],
        lateHand: named(PRACTICE_BAR_BRAWL_HAND),
      };
    };
    // The cards `?fixture=self-change-orders` adds (#3051): Kilana, a Changeling, Four of Twelve and an equipment to the crew.
    const selfChangeOrdersFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_SELF_CHANGE_ORDERS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return { hand: [] as any[], crew: named(PRACTICE_SELF_CHANGE_ORDERS_CREW), core: [] as any[], lateHand: [] as any[] };
    };
    // The cards `?fixture=beam-orders` adds (#3056): Robin Lefler and Joaquin to the crew, a ship to the discard pile.
    const beamOrdersFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_BEAM_ORDERS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_BEAM_ORDERS_CREW),
        core: [] as any[],
        lateHand: [] as any[],
        discard: named(PRACTICE_BEAM_ORDERS_DISCARD),
      };
    };
    // The cards `?fixture=kept-choice-orders` adds (#3054): Benjamin Sisko Outlaw and Marouk Placing Orders to the crew.
    const keptChoiceOrdersFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_KEPT_CHOICE_ORDERS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return { hand: [] as any[], crew: named(PRACTICE_KEPT_CHOICE_ORDERS_CREW), core: [] as any[], lateHand: [] as any[] };
    };
    // The cards `?fixture=captive-orders` adds (#3055): Yelgrun and Markus Forbes to the crew.
    const captiveOrdersFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_CAPTIVE_ORDERS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return { hand: [] as any[], crew: named(PRACTICE_CAPTIVE_ORDERS_CREW), core: [] as any[], lateHand: [] as any[] };
    };
    // The card `?fixture=chaotic-space` adds (#3284): Chaotic Space on the crewed ship.
    const chaoticSpaceFixtureExtras = (): FixtureExtras => ({
      hand: [],
      crew: [],
      core: [],
      lateHand: [],
      placedOnShip: extractDilemmas(deckFromTsv(PRACTICE_CHAOTIC_SPACE_TSV, data)),
    });
    // The cards `?fixture=state-effect` adds (#3099): Kes Curious Ocampa to the crew.
    const stateEffectFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_STATE_EFFECT_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return { hand: [] as any[], crew: named(PRACTICE_STATE_EFFECT_CREW), core: [] as any[], lateHand: [] as any[] };
    };
    // The cards `?fixture=vorta-discipline` adds (#2646): a Treachery Vorta and a Jem'Hadar to the crew, two events to
    // the core, Vorta Discipline to the end of the hand.
    const vortaDisciplineFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_VORTA_DISCIPLINE_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_VORTA_DISCIPLINE_CREW),
        core: named(PRACTICE_VORTA_DISCIPLINE_CORE),
        lateHand: named(PRACTICE_VORTA_DISCIPLINE_HAND),
      };
    };
    // The cards `?fixture=watch-dog` adds (#2518): Watch Dog to the core with Lustful Distraction on it, two [AU][SF]
    // personnel to the crew, and no hand.
    const watchDogFixtureExtras = (): FixtureExtras => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_WATCH_DOG_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_WATCH_DOG_CREW),
        core: named(PRACTICE_WATCH_DOG_CORE),
        lateHand: [] as any[],
        placedOnCore: named(PRACTICE_WATCH_DOG_ON_CORE),
        noHand: true,
      };
    };
    // The cards `?fixture=orders` adds (#1866): the order events and a dilemma (#2013) to the core, twelve personnel
    // and an equipment to the crew, two Damage cards on its ship (#2019), two ships and a personnel to the end of the
    // hand (#2016). Geordi La Forge and Brunt (#2021) follow in the crew. Sulan (#2022) ends the crew, and a Capture and
    // a Punishment interrupt go on top of the draw deck.
    const ordersFixtureExtras = () => {
      const deck = deckFromTsv(PRACTICE_ORDERS_TSV, data);
      const rows = extractDrawDeck(deck);
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named([...PRACTICE_ORDERS_CREW, ...PRACTICE_ORDERS_CREW_LATE]),
        core: [
          ...named(PRACTICE_ORDERS_CORE),
          ...extractDilemmas(deck).filter((r: any) => r.originalName === PRACTICE_ORDERS_CORE_DILEMMA),
        ],
        lateHand: named(PRACTICE_ORDERS_HAND),
        discard: named(PRACTICE_ORDERS_DISCARD),
        drawTop: named(PRACTICE_ORDERS_DRAW_TOP),
        // Part of the dealt deck (#2019), so a save names them, but kept out of its piles by the deal.
        placedOnShip: [
          ...extractDilemmas(deckFromTsv(PRACTICE_ORDERS_ON_SHIP_TSV, data)),
          ...extractDrawDeck(deckFromTsv(PRACTICE_ORDERS_ON_SHIP_TSV, data)),
        ],
      };
    };
    // The cards `?fixture=triggers` adds (#1904): an event to the core, a personnel to the crew, a ship to the ship row
    // of Moab IV, a personnel to the end of the hand.
    // The card `?fixture=attempt-trial` adds (#2170): The Trial Never Ended at the end of the core.
    const attemptTrialFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_ATTEMPT_TRIAL_TSV, data));
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: rows.filter((r: any) => PRACTICE_ATTEMPT_TRIAL_CORE.includes(r.originalName)),
        lateHand: [] as any[],
      };
    };
    // The card `?fixture=about-to-fail` adds (#2196): Five of Twelve at the end of the crew; the deal moves him to the away team.
    const aboutToFailFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_ABOUT_TO_FAIL_TSV, data));
      return {
        hand: [] as any[],
        crew: rows.filter((r: any) => PRACTICE_ABOUT_TO_FAIL_CREW.includes(r.originalName)),
        core: [] as any[],
        lateHand: [] as any[],
      };
    };
    const triggersFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_TRIGGERS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_TRIGGERS_CREW),
        core: named(PRACTICE_TRIGGERS_CORE),
        lateHand: named(PRACTICE_TRIGGERS_HAND),
        ships: named([PRACTICE_TRIGGERS_SHIP]).map((row) => ({ slot: PRACTICE_TRIGGERS_SHIP_SLOT, row })),
      };
    };
    // The personnel `?fixture=completion` adds to the crew at Bassen Rift (#2269): Weyoun and Heyath Yar; and (#2507)
    // Respect in Diversity in the core and Homeward Bound at the end of the hand.
    const completionFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_COMPLETION_EXTRAS_TSV, data));
      return {
        hand: [] as any[],
        crew: extractDrawDeck(deckFromTsv(PRACTICE_COMPLETION_CREW_TSV, data)),
        core: rows.filter((r: any) => r.originalName === PRACTICE_COMPLETION_CORE),
        lateHand: rows.filter((r: any) => r.originalName === PRACTICE_COMPLETION_HAND),
      };
    };
    // The cards `?fixture=voyager` adds (#2488): U.S.S. Voyager on the ship row of Caretaker's Array, Finding Our Way on
    // that mission card, and two unique personnel in the discard pile.
    const voyagerFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_VOYAGER_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: [] as any[],
        lateHand: [] as any[],
        discard: named(PRACTICE_VOYAGER_DISCARD),
        ships: named([PRACTICE_VOYAGER_SHIP]).map((row) => ({ slot: PRACTICE_VOYAGER_SHIP_SLOT, row })),
        placedOnMission: [{ slot: PRACTICE_VOYAGER_SHIP_SLOT, rows: named(PRACTICE_VOYAGER_ON_MISSION) }],
      };
    };
    // The cards `?fixture=unique` adds (#1821): one Yarka to the crew at Bilana System, one Vina to the discard
    // pile, and the other copies to the end of the hand.
    const uniqueFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_UNIQUE_TSV, data));
      const first = (name: string) => rows.filter((r: any) => r.originalName === name).slice(0, 1);
      const crew = first(PRACTICE_UNIQUE_IN_PLAY);
      const discard = first(PRACTICE_UNIQUE_DISCARDED);
      return {
        hand: [] as any[],
        crew,
        core: [] as any[],
        lateHand: PRACTICE_UNIQUE_HAND.flatMap((name) =>
          rows.filter((r: any) => r.originalName === name && !crew.includes(r) && !discard.includes(r)),
        ),
        discard,
      };
    };
    // The cards `?fixture=downloads` adds (#1810): Opaka and Picard to the end of the hand, and two [Baj] personnel
    // on top of the draw deck.
    const downloadsFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_DOWNLOADS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: [] as any[],
        lateHand: named(PRACTICE_DOWNLOADS_HAND),
        drawTop: named(PRACTICE_DOWNLOADS_DRAW_TOP),
      };
    };
    // The cards `?fixture=60s` adds (#1826): Blue Skies to the core, four cards to the end of the hand, and two on
    // top of the draw deck.
    const sixtySFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_60S_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: [] as any[],
        core: named(PRACTICE_60S_CORE),
        lateHand: named(PRACTICE_60S_HAND),
        drawTop: named(PRACTICE_60S_DRAW_TOP),
      };
    };
    // The cards `?fixture=replacements` adds (#2439): two events at the end of the core, T'Pol at the end of the crew
    // and an event in the discard pile.
    const replacementsFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(PRACTICE_REPLACEMENTS_TSV, data));
      const named = (names: string[]) => names.flatMap((name) => rows.filter((r: any) => r.originalName === name));
      return {
        hand: [] as any[],
        crew: named(PRACTICE_REPLACEMENTS_CREW),
        core: named(PRACTICE_REPLACEMENTS_CORE),
        lateHand: [] as any[],
        discard: named(PRACTICE_REPLACEMENTS_DISCARD),
      };
    };
    // The card `?fixture=bot-costs` adds (#1738): Ptol, at the end of the hand.
    // `?fixture=bot-select-again` (#1847): Let's Try That Again at the end of the core, Dessert Disaster at
    // the end of the hand. `?fixture=bot-drills` (#1959): Security Drills at the end of the core, and I Need A Little
    // Counseling (#2401), Fitting In (#2398), Common Enemy (#2399) and Shady Resources (#2598) at the end of the hand; and (#2400) a Drone and Ishka Moogie at the end of
    // the crew, Ascertain and Rule of Acquisition #33 at the end of the hand (`PRACTICE_BOT_REQUIREMENTS_TSV`); and (#2599)
    // Cunningham at the end of the crew, He Speaks in Shale at the end of the hand (`PRACTICE_BOT_FACING_BONUS_TSV`); and
    // (#2963) Goval at the end of the crew (`PRACTICE_BOT_COSTS_CHANGE_TSV`).
    // `?fixture=bot-responses` (#2093): Relam, Revised Chakotay, Shran (#2166) and Lore (#2167) at the end of the crew too, then Rusot (#2083),
    // then Mardel, the Borg Queen and a Drone (#2085), and a Drone in the discard pile, then Martok and the interrupts of #2397, then
    // Cunningham in the crew, Accumulated Knowledge and Unyielding in the core, Requisitions Drone in the hand (#2499), then
    // Watch Dog at the end of the core (#2517).
    // `?fixture=bot-damar` (#2152): Damar Useful Adjutant at the end of the crew, for a 2.a offer of a bot attempt.
    // `?fixture=bot-resolve-return` (#2492): Playing by the Rules at the end of the core, Altman at the end of the hand;
    // Essential Regrets after him, and Tasha Yar at the end of the crew (#2621), then Sybok after her (#2961).
    // `?fixture=bot-consume` (#2485): Debate Over Dinner at the end of the hand, which the attempt places on Moab IV.
    // `?fixture=bot-space-seed-nanoprobes` (#2458): Borg Nanoprobes at the end of the hand, which joins Moab IV's away team.
    // `?fixture=bot-space-seed-drone` (#2457): Annexation Drone at the end of the hand, which joins Moab IV's away team.
    // `?fixture=bot-overrun` (#2529): Overrun at the end of the core, ten [Bor] Drones at the end of the crew, and (#2643)
    // The First of Many and Data Laughing at the end of the hand.
    // `?fixture=bot-rousing` (#2524): Rousing Reminiscence at the end of the core, three Dissidents at the end of the crew.
    // `?fixture=bot-change-of-heart` (#2611): Change of Heart at the end of the hand, three [Rom] personnel at the end of the crew.
    // `?fixture=bot-ambassadors` (#2609): Team of Ambassadors at the end of the hand, five Diplomacy personnel at the end of the crew.
    // `?fixture=bot-resolve-choice` (#2636): Delegated Assignment at the end of the hand, a unique [DS9] personnel at the end of the crew.
    // `?fixture=bot-resolve-pattern` (#2685): Leap of Faith at the end of the hand, a Vedek of cost 3 at the end of the crew.
    // `?fixture=bot-rite` (#2641): The Rite of Emergence at the end of the hand, a Host at the end of the crew.
    // `?fixture=bot-tricorder` (#2788): Vulcan Tricorder and a [SF] Leadership personnel at the end of the crew.
    // `?fixture=bot-androids` (#2962): Soong-type Android and Lal Beloved at the end of the crew, three Androids at the end of the hand.
    // `?fixture=bot-counted` (#2965): Stol Wealthy Cousin at the end of the crew.
    // `?fixture=bot-gains` (#2964): Joe Carey and Kasidy Yates Freighter Captain at the end of the crew, and (#2967) U.S.S.
    // Centaur the crewed ship.
    // `?fixture=bot-group-gains` (#2966): Three of Twelve and Leonard H. McCoy Remarkable Man at the end of the crew.
    // `?fixture=bot-required-skill` (#2983): Silik Chameleon at the end of the crew, facing Bynars' Password.
    // `?fixture=bot-mission-skills` (#2985): Melora Pazlar and Richard Galen at the end of the crew, facing Bynars' Password.
    // `?fixture=bot-kobayashi` (#3309): a Ritual event and two other events at the end of the core, facing Kobayashi Maru Scenario.
    const botCostsFixtureExtras = () => {
      const rows = extractDrawDeck(deckFromTsv(botExtraTsv ?? '', data));
      const inCore = (r: any) =>
        r.originalName === SELECT_AGAIN_FIXTURE_TITLE ||
        r.originalName === SECURITY_DRILLS_TITLE ||
        r.originalName === PLAYING_BY_THE_RULES_TITLE ||
        r.originalName === OVERRUN_TITLE ||
        r.originalName === ROUSING_REMINISCENCE_TITLE ||
        (fixture === 'bot-kobayashi' && BOT_KOBAYASHI_CORE.includes(r.originalName)) ||
        (fixture === 'bot-responses' && [...BOT_STOP_PREVENTS_CORE, ...BOT_WATCH_DOG_CORE].includes(r.originalName));
      if (fixture === 'bot-orders') return { hand: [] as any[], crew: rows, core: [] as any[], lateHand: [] as any[] };
      const inCrew = (r: any) =>
        (fixture === 'bot-responses' &&
          [
            ...BOT_RESPONSES_CREW,
            ...BOT_INTERRUPTS_CREW,
            ...BOT_REPLACE_CREW,
            ...BOT_INTERRUPT_PREVENTS_CREW,
            ...BOT_STOP_PREVENTS_CREW,
            ...BOT_SHIPPED_PREVENTS_CREW,
          ].includes(r.originalName)) ||
        (fixture === 'bot-damar' && BOT_DAMAR_CREW.includes(r.originalName)) ||
        (fixture === 'bot-resolve-return' && BOT_RETURN_CREW.includes(r.originalName)) ||
        (fixture === 'bot-drills' && BOT_DRILLS_CREW.includes(r.originalName)) ||
        (fixture === 'bot-roadblock' && BOT_ROADBLOCK_CREW.includes(r.originalName)) ||
        (fixture === 'bot-overrun' && BOT_OVERRUN_CREW.includes(r.originalName)) ||
        (fixture === 'bot-rousing' && BOT_ROUSING_CREW.includes(r.originalName)) ||
        (fixture === 'bot-change-of-heart' && BOT_CHANGE_OF_HEART_CREW.includes(r.originalName)) ||
        (fixture === 'bot-resolve-choice' && BOT_DELEGATED_CREW.includes(r.originalName)) ||
        (fixture === 'bot-resolve-pattern' && BOT_LEAP_OF_FAITH_CREW.includes(r.originalName)) ||
        (fixture === 'bot-ambassadors' && BOT_AMBASSADORS_CREW.includes(r.originalName)) ||
        (fixture === 'bot-rite' && BOT_RITE_CREW.includes(r.originalName)) ||
        (fixture === 'bot-tricorder' && BOT_TRICORDER_CREW.includes(r.originalName)) ||
        (fixture === 'bot-androids' && BOT_ANDROIDS_CREW.includes(r.originalName)) ||
        (fixture === 'bot-counted' && BOT_COUNTED_CREW.includes(r.originalName)) ||
        (fixture === 'bot-gains' && BOT_GAINS_CREW.includes(r.originalName)) ||
        (fixture === 'bot-group-gains' && BOT_GROUP_GAINS_CREW.includes(r.originalName)) ||
        (fixture === 'bot-required-skill' && BOT_REQUIRED_SKILL_CREW.includes(r.originalName)) ||
        (fixture === 'bot-mission-skills' && BOT_MISSION_SKILLS_CREW.includes(r.originalName));
      const inDiscard = (r: any) => fixture === 'bot-responses' && BOT_REPLACE_DISCARD.includes(r.originalName);
      return {
        hand: [] as any[],
        crew: rows.filter(inCrew),
        core: rows.filter(inCore),
        // The deck's ship of `?fixture=bot-gains` (#2967) is dealt to the ship row, never to the hand.
        lateHand: rows.filter(
          (r: any) => !inCore(r) && !inCrew(r) && !inDiscard(r) && !(fixture === 'bot-gains' && r.originalName === BOT_GAINS_SHIP),
        ),
        discard: rows.filter(inDiscard),
        // The core holds only the three events of `?fixture=bot-kobayashi` (#3309), so the Resolve counts two.
        ...(fixture === 'bot-kobayashi' ? { noCore: true } : {}),
      };
    };
    const fixtureDeck = (): DeckList => {
      if (isCompletionFixture)
        return {
          ...deckFromTsv(PRACTICE_COMPLETION_TSV, data),
          ...deckFromTsv(PRACTICE_COMPLETION_CREW_TSV, data),
          ...deckFromTsv(PRACTICE_COMPLETION_EXTRAS_TSV, data),
        };
      if (isVoyagerFixture) return deckFromTsv(PRACTICE_VOYAGER_TSV, data);
      if (isSet67Fixture) return deckFromTsv(PRACTICE_SET67_TSV, data);
      if (isMissionsFixture) return deckFromTsv(PRACTICE_MISSIONS_TSV, data);
      if (isTranswarpFixture) return deckFromTsv(PRACTICE_TRANSWARP_TSV, data);
      if (isTurnStartFixture) return deckFromTsv(PRACTICE_TURNSTART_TSV, data);
      if (isPlayableFixture) return { ...deckFromTsv(PRACTICE_PLAYABLE_TSV, data), ...deckFromTsv(PRACTICE_PLAYABLE_DAMAGE_TSV, data) };
      if (isKmtarFixture) return deckFromTsv(PRACTICE_KMTAR_TSV, data);
      if (isTainFixture) return deckFromTsv(PRACTICE_TAIN_TSV, data);
      if (isAboutToFailFixture)
        return { ...deckFromTsv(PRACTICE_ABOUT_TO_FAIL_DECK_TSV, data), ...deckFromTsv(PRACTICE_ABOUT_TO_FAIL_TSV, data) };
      const deck = deckFromTsv(PRACTICE_DECK_TSV, data);
      if (isRecallFixture) return { ...deck, ...deckFromTsv(PRACTICE_COSTS_TSV, data), ...deckFromTsv('1\tMiracle Working', data) };
      if (isCostsFixture) return { ...deck, ...deckFromTsv(PRACTICE_COSTS_TSV, data) };
      if (isAttributesFixture) return { ...deck, ...deckFromTsv(`${PRACTICE_ATTRIBUTES_TSV}\n${PRACTICE_ATTRIBUTES_STORIL_TSV}`, data) };
      if (isDissidentFixture) return { ...deck, ...deckFromTsv(PRACTICE_DISSIDENT_TSV, data) };
      if (isOrdersFixture) return { ...deck, ...deckFromTsv(PRACTICE_ORDERS_TSV, data), ...deckFromTsv(PRACTICE_ORDERS_ON_SHIP_TSV, data) };
      if (isTriggersFixture) return { ...deck, ...deckFromTsv(PRACTICE_TRIGGERS_TSV, data) };
      if (isAttemptTrialFixture) return { ...deck, ...deckFromTsv(PRACTICE_ATTEMPT_TRIAL_TSV, data) };
      if (isUniqueFixture) return { ...deck, ...deckFromTsv(PRACTICE_UNIQUE_TSV, data) };
      if (isDownloadsFixture) return { ...deck, ...deckFromTsv(PRACTICE_DOWNLOADS_TSV, data) };
      if (is60sFixture) return { ...deck, ...deckFromTsv(PRACTICE_60S_TSV, data) };
      if (isReplacementsFixture) return { ...deck, ...deckFromTsv(PRACTICE_REPLACEMENTS_TSV, data) };
      if (isPermissionsFixture) return { ...deck, ...deckFromTsv(PRACTICE_PERMISSIONS_TSV, data) };
      if (isWatchDogFixture) return { ...deck, ...deckFromTsv(PRACTICE_WATCH_DOG_TSV, data) };
      if (isBorgOwnersFixture) return { ...deck, ...deckFromTsv(PRACTICE_BORG_OWNERS_TSV, data) };
      if (isCombatFixture) return { ...deck, ...deckFromTsv(PRACTICE_COMBAT_TSV, data) };
      if (isEngagementFixture) return { ...deck, ...deckFromTsv(PRACTICE_ENGAGEMENT_TSV, data) };
      if (isVortaDisciplineFixture) return { ...deck, ...deckFromTsv(PRACTICE_VORTA_DISCIPLINE_TSV, data) };
      if (isBarBrawlFixture) return { ...deck, ...deckFromTsv(PRACTICE_BAR_BRAWL_TSV, data) };
      if (isSelfChangeOrdersFixture) return { ...deck, ...deckFromTsv(PRACTICE_SELF_CHANGE_ORDERS_TSV, data) };
      if (isBeamOrdersFixture) return { ...deck, ...deckFromTsv(PRACTICE_BEAM_ORDERS_TSV, data) };
      if (isKeptChoiceOrdersFixture) return { ...deck, ...deckFromTsv(PRACTICE_KEPT_CHOICE_ORDERS_TSV, data) };
      if (isCaptiveOrdersFixture) return { ...deck, ...deckFromTsv(PRACTICE_CAPTIVE_ORDERS_TSV, data) };
      if (isChaoticSpaceFixture) return { ...deck, ...deckFromTsv(PRACTICE_CHAOTIC_SPACE_TSV, data) };
      if (isStateEffectFixture) return { ...deck, ...deckFromTsv(PRACTICE_STATE_EFFECT_TSV, data) };
      if (!isBotFixture) return deck;
      const botDeck: DeckList = {
        ...mergeDeckPiles(deck, chulaPileDeck(data), ['dilemmaPile']),
        ...(botExtraTsv ? deckFromTsv(botExtraTsv, data) : {}),
      };
      // The dilemma a revealing bot fixture adds, by its collector's info as `parseCardData` stores it.
      const labelled = botRevealFixture
        ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.collectorsInfo))
        : undefined;
      // The fixture's second dilemma (#1598), when it has one.
      const next = botRevealFixture?.next
        ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.next!.collectorsInfo))
        : undefined;
      // The fixture's dilemma on the attempted mission (#2169), when it has one.
      const placed = botRevealFixture?.placed
        ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.placed!.collectorsInfo))
        : undefined;
      // `?fixture=bot-gains` (#2967): U.S.S. Centaur first, so the deal makes it the crewed ship at Bilana System.
      const shipFirst = Object.fromEntries(
        Object.entries(botDeck).filter(([, entry]) => fixture === 'bot-gains' && entry.row.originalName === BOT_GAINS_SHIP),
      );
      const dealt: DeckList = {
        ...shipFirst,
        ...botDeck,
        // Two copies for a fixture with one beneath the attempted mission (#2397).
        ...(labelled
          ? {
              [labelled.collectorsinfo]: {
                count: botRevealFixture?.beneath ? 2 : 1,
                row: { ...labelled, count: botRevealFixture?.beneath ? 2 : 1, pile: 'dilemmaPile' },
              },
            }
          : {}),
        ...(next ? { [next.collectorsinfo]: { count: 1, row: { ...next, count: 1, pile: 'dilemmaPile' } } } : {}),
        ...(placed ? { [placed.collectorsinfo]: { count: 1, row: { ...placed, count: 1, pile: 'dilemmaPile' } } } : {}),
      };
      // The fixture's mission (#1760) takes the place of the attempted slot's, in deck order.
      const mission = botRevealFixture?.mission
        ? data.find((row: any) => row.collectorsinfo === collectorsKey(botRevealFixture.mission!))
        : undefined;
      if (!mission) return dealt;
      let slot = 0;
      return Object.fromEntries(
        Object.entries(dealt).map(([key, entry]) =>
          cardPileFor(entry.row) === 'mission' && slot++ === (botRevealFixture?.awayTeamSlot ?? FIXTURE_SHIP_SLOT)
            ? [mission.collectorsinfo, { count: 1, row: { ...mission, count: 1, pile: 'mission' } }]
            : [key, entry],
        ),
      );
    };
    const extras = (): FixtureExtras | null =>
      piles
        ? isCostsFixture
          ? costsFixtureExtras()
          : isCompletionFixture
            ? completionFixtureExtras()
            : isVoyagerFixture
              ? voyagerFixtureExtras()
              : isAttributesFixture
                ? attributesFixtureExtras()
                : isBotCostsFixture
                  ? botCostsFixtureExtras()
                  : isMissionsFixture
                    ? missionsFixtureExtras()
                    : isTranswarpFixture
                      ? transwarpFixtureExtras()
                      : isPlayableFixture
                        ? playableFixtureExtras()
                        : isKmtarFixture
                          ? kmtarFixtureExtras()
                          : isTainFixture
                            ? tainFixtureExtras()
                            : isDissidentFixture
                              ? dissidentFixtureExtras()
                              : isOrdersFixture
                                ? ordersFixtureExtras()
                                : isTriggersFixture
                                  ? triggersFixtureExtras()
                                  : isUniqueFixture
                                    ? uniqueFixtureExtras()
                                    : isDownloadsFixture
                                      ? downloadsFixtureExtras()
                                      : is60sFixture
                                        ? sixtySFixtureExtras()
                                        : isReplacementsFixture
                                          ? replacementsFixtureExtras()
                                          : isPermissionsFixture
                                            ? permissionsFixtureExtras()
                                            : isWatchDogFixture
                                              ? watchDogFixtureExtras()
                                              : isBorgOwnersFixture
                                                ? borgOwnersFixtureExtras()
                                                : isCombatFixture
                                                  ? combatFixtureExtras()
                                                  : isEngagementFixture
                                                    ? engagementFixtureExtras()
                                                    : isVortaDisciplineFixture
                                                      ? vortaDisciplineFixtureExtras()
                                                      : isBarBrawlFixture
                                                        ? barBrawlFixtureExtras()
                                                        : isSelfChangeOrdersFixture
                                                          ? selfChangeOrdersFixtureExtras()
                                                          : isBeamOrdersFixture
                                                            ? beamOrdersFixtureExtras()
                                                            : isKeptChoiceOrdersFixture
                                                              ? keptChoiceOrdersFixtureExtras()
                                                              : isCaptiveOrdersFixture
                                                                ? captiveOrdersFixtureExtras()
                                                                : isChaoticSpaceFixture
                                                                  ? chaoticSpaceFixtureExtras()
                                                                  : isStateEffectFixture
                                                                    ? stateEffectFixtureExtras()
                                                                    : isAttemptTrialFixture
                                                                      ? attemptTrialFixtureExtras()
                                                                      : isAboutToFailFixture
                                                                        ? aboutToFailFixtureExtras()
                                                                        : null
        : null;
    return { fixtureDeck, extras };
  };
  return {
    piles,
    attemptPhase: attemptFixturePhase,
    bot: isBotFixture,
    botReveal: botRevealFixture,
    turnStart: isTurnStartFixture,
    resolving: isResolvingFixture,
    aboutToFail: isAboutToFailFixture,
    botOrders: fixture === 'bot-orders',
    deck: (data) => withData(data).fixtureDeck(),
    extras: (data) => withData(data).extras(),
  };
}
