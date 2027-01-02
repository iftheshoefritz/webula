# Practice table fixtures

A fixture is a fixed deal of the practice table, opened with `/decks/practice?fixture=<name>`. Each
fixture deals the same table every load. Its deal is in the comment beside it: its entry in
`practiceFixtureOf` (`practiceFixtures.ts`), its TSV constant in `src/lib/practiceDeck.ts`, its entry
of `BOT_REVEAL_FIXTURES` (`attempt.ts`), and, for the piles deal, `resetWithPiles` and the
`FIXTURE_*` constants in `tableReducer.ts`.

Add `reset=1&menu=0` to deal the fixture again and skip the game menu splash; `docs/browser-checks.md`
explains both. When you add a fixture, add its line here: its name and when to use it.

- `?fixture=1`: a plain new game with no hand ("Draw 7"). Use it for a fresh game, the draw deck or the dilemma pile.
- `?fixture=piles`: a hand of 7, an away team at Moab IV (mission 0), a crewed ship at Bilana System (mission 2), the brig and the core. Use it for most checks of the table.
- `?fixture=costs`: the piles table and cards with cost changes in the hand. Use it for the cost of a play, a counted choice or a Download.
- `?fixture=resolving`: the costs table with an event already resolving. Use it for the resolve prompt.
- `?fixture=recall`: the costs table with Recall events in the discard pile. Use it for a play from the discard pile.
- `?fixture=attributes`: the piles table with attribute changes in the core. Use it for the arrows of the attribute bands.
- `?fixture=completion`: the piles table with the missions whose completion acts on your cards, Respect in Diversity in the core and Homeward Bound in the hand. Use it for completion effects.
- `?fixture=voyager`: a Voyager table with no headquarters, Finding Our Way on Caretaker's Array, U.S.S. Voyager on its row and Starbase 718. Use it for a place at your headquarters mission aboard a [Voy] ship.
- `?fixture=set67`: the piles table with the missions of set 67. Use it for Cheron's species count.
- `?fixture=missions`: the piles table with Earth and Nimbus III. Use it for a mission's spend of counters and download.
- `?fixture=transwarp`: the piles table with Grid 986 in place of Bilana System, under the crewed ship, and Transwarp Conduit at the end of the hand. Use it for a ship moved by a card's effect.
- `?fixture=turnstart`: an unshuffled new game with Forge Settlement and Boreth. Use it for the ability marks (the amber border and icon) of the start of the turn.
- `?fixture=playable`: the piles table with a headquarters, damaged ships, Tosk aboard and play places in hand. Use it for those or a mandatory clause.
- `?fixture=kmtar`: the piles table with Diplomacy missions and K'mtar in the hand. Use it for his download of events.
- `?fixture=tain`: the piles table with Intelligence missions and "when you play" personnel in the hand. Use it for play effects that examine or score.
- `?fixture=downloads`: the piles table with personnel that download in the hand. Use it for a download into hand or to a place.
- `?fixture=60s`: the piles table with cards of set 60S. Use it for Blue Skies' cap and their downloads.
- `?fixture=dissident`: the piles table with The New Resistance and Dissidents. Use it for the reveal and the reduced cost.
- `?fixture=orders`: the piles table with order cards in the core and crew, and interrupts with an order at the end of the hand, such as Quantum Slipstream Drive's Range +4, then If Wishes Were Horses and Quick Trip, the last. Use it for the orders step.
- `?fixture=permissions`: the piles table with a play requirement and a draw ban. Use it for the rule warnings of a play or a draw.
- `?fixture=watch-dog`: the piles table with no hand and Lustful Distraction on Watch Dog in the core. Use it for a play from on a core card.
- `?fixture=borg-owners`: the piles table with three [Bor] personnel in the crew and One With the Borg, Acclimation Drone and The Perfect Tool in the hand. Use it for the cards that count personnel you command but do not own.
- `?fixture=triggers`: the piles table with cards that trigger on a play or a completion. Use it for trigger offers.
- `?fixture=replacements`: the piles table with Cardassian Protectorate and Emanations in the core. Use it for a replaced counter draw or a prevented take from the discard pile.
- `?fixture=unique`: the piles table with second copies of unique and limited cards. Use it for the uniqueness and limit warnings.
- `?fixture=combat`: the piles table with Just Like Old Times and Brutal Struggle (#2676) in the core, a Bajoran Resistance personnel aboard the ship at Bilana System, The Warrior's Anthem and Vision of Violence (#2655) at the end of the hand, and an Assault event (#2651) and a [Baj] personnel in the discard pile. Use it for combat begun by a card, in the orders step, and for "When you win combat": a win of Just Like Old Times offers The Warrior's Anthem. Before the result, Vision of Violence adds to the total.
- `?fixture=engagement`: the piles table with BaH!, We Will Not Surrender, All-Out War, Born for Conquest (#2652), Precise Attack (#2653) and The Killers Are Here (#2737) in the core, Render Assistance, Ja'chuq (#2734) and Silent Strike (#2738) at the end of the hand, and at Bilana System, beside the crewed ship, I.K.S. Lukara staffed by four Klingons (Dokar a [Kli] Officer, Kahmis a Leadership personnel), I.K.S. Pagh with no crew (#2650), U.S.S. Constitution staffed by three [TOS] Assassins (Patrick West with [Cmd], Burke, Samno) (#2737), and, after Organ Harvesting, Culling Raid and The Will of the Collective in the core, Vidiian Interceptor staffed by three [Vid] personnel and Borg Sphere staffed by four [Bor] drones (#2654); Ferocity (#2735) and Engage Cloak (#2738) end the core. Use it for an engagement, or a combat of a ship's crew, begun by a card, in the orders step, and for Ja'chuq: a won engagement of the Lukara, with Kahmis aboard, offers it, and Ferocity after any win of its crew. For Silent Strike, drop the Lukara on Engage Cloak and end the turn first.
- `?fixture=vorta-discipline`: the piles table with Gelnon (a Treachery Vorta) and Ixtana'Rax (a Jem'Hadar of cost 2) aboard the ship at Bilana System, Brutal Struggle (cost 2) and Tapestry (cost 4) in the core, and Vorta Discipline at the end of the hand. Use it for the Order of Vorta Discipline (#2646), in the orders step.
- `?fixture=self-change-orders`: the piles table with Kilana Dissembling Envoy, Founder Architect (a Changeling), Four of Twelve Standardization Drone and Engineering Kit aboard the ship at Bilana System. Use it for the orders of #3051 in the orders step: Kilana's examine of one card, Four of Twelve's destroy of the equipment for attributes +2.
- `?fixture=beam-orders`: the piles table with Robin Lefler Mission Specialist and Joaquin Superhuman Lieutenant aboard the ship at Bilana System and U.S.S. Centaur Patrolling Ship in the discard pile. Use it for the orders of #3056 in the orders step: Joaquin places the Centaur at Bilana System, Non-Aligned; Robin stops and beams stopped personnel there.
- `?fixture=kept-choice-orders`: the piles table with Benjamin Sisko Outlaw and Marouk Placing Orders aboard the ship at Bilana System. Use it for the orders of #3054 in the orders step: Sisko's choice of Honor or Treachery personnel present for Cunning +1, Marouk's pick of a unique personnel present, each kept until the order is executed again.
- `?fixture=bar-brawl`: the piles table with three [Pa] Klingons of cost 3 (Ro'suv, Khod, Kras) aboard the ship at Bilana System and Bar Brawl at the end of the hand. Use it for the Order of Bar Brawl (#2736), a combat of total cost the opponent may prevent, in the orders step.
- `?fixture=state-effect`: the piles table with Kes Curious Ocampa at the end of the crew at Bilana System. Use it for a state effect (#3099): marking Moab IV, a planet mission, complete places her in the discard pile in a log entry of its own, and one Undo puts her back.
- `?fixture=attempt`: the piles table with an attempt at Bilana System in facing, a dilemma stack and placed cards. Use it for an attempt.
- `?fixture=attempt-choose`: the same attempt in the dilemma choice. Use it for the dilemma choice.
- `?fixture=attempt-trial`: the attempt with The Trial Never Ended in the core. Use it for "about to be overcome".
- `?fixture=about-to-fail`: Five of Twelve in an attempt at Archer IV. Use it for "about to fail".
- `?fixture=bot`: the piles table as a bot game with the Chula pile. Use it for a bot game.
- `?fixture=bot-costs`: the bot table with Ptol in the hand. Use it for a cost that reveals the bot's dilemma pile.
- `?fixture=bot-orders`: the bot table with Krim and Joachim in the crew and Moab IV completed. Use it for the orders on the bot's dilemma pile.
- `?fixture=bot-roadblock`: the bot table with Self-Replicating Roadblock, Ohhhh! Nothing Happened!, The Manheim Effect, Quick Trip and Relative Dimensions at the end of the hand, and Callaghan, a [SF] Engineer, at the end of the crew at Bilana System. Use it for an event that names a dilemma, or for Ohhhh! on the play of a Temporal interrupt (#2520).
- `?fixture=bot-label`: a bot attempt with a revealed dilemma on top of the stack. Use it for the bot's label.
- `?fixture=bot-resolve-noeffect`: a bot attempt whose revealed dilemma has no effect.
- `?fixture=bot-resolve-choice`: a bot attempt where the player chooses whom to stop. Use it for a Resolve that waits for a selection. Weyoun Hologram Inquisitor's Tool, a unique [DS9] personnel, ends the crew and Delegated Assignment the hand: choosing him for the stop offers the interrupt (#2636).
- `?fixture=bot-resolve-pattern`: a bot attempt with a random selection kept by the reveal. Winn Adami Religious Opportunist, a Vedek of cost 3 (A Pattern of Lies costs 2), ends the crew and Leap of Faith the hand: when the roll takes that Vedek, the interrupt is offered, and after its use that Vedek cannot be the one the player chooses to be stopped (#2685). The roll is random, so open with `reset=1` until it takes that Vedek.
- `?fixture=bot-tricorder`: `bot-resolve-noeffect` with Vulcan Tricorder and Jonathan Archer Headstrong Captain, a [SF] Leadership personnel, at the end of the crew. Use it for an ability of an equipment present while facing a dilemma.
- `?fixture=bot-androids`: `bot-resolve-noeffect` with Soong-type Android and Lal Beloved at the end of the crew, and Data Commanding Officer, Data Pinocchio and B-4 Dangerous Simpleton, three Androids, at the end of the hand. Use it for a cost that reveals cards from the hand: Soong-type Android's "attributes +4" while it faces the dilemma, Lal's while she attempts the mission (#2962).
- `?fixture=bot-counted`: `bot-resolve-noeffect` with Stol Wealthy Cousin at the end of the crew. Use it for a counted gain to the personnel itself: his "attributes +1 for each non-Ferengi personnel present (limit +3)" in the attempt's totals (#2965).
- `?fixture=bot-gains`: `bot-resolve-noeffect` with Joe Carey Next In Line and Kasidy Yates Freighter Captain at the end of the crew. Use it for an own gain with a condition of the attempted mission: three or less dilemmas beneath Bilana System and a staffed ship there, so Joe is attributes +1 and Kasidy attributes +2 with Honor and Navigation in the attempt's totals (#2964). Its crewed ship is U.S.S. Centaur Patrolling Ship, not U.S.S. Relativity: each [DS9] personnel aboard is attributes +1 more in the attempt, Kasidy +3 in all (#2967). The attempt applies card text, so the bot counts that gain.
- `?fixture=bot-group-gains`: `bot-resolve-noeffect` with Three of Twelve Specialty Drone and Leonard H. McCoy Remarkable Man at the end of the crew. Use it for a gain to the others present: with no mission completed, every personnel of the crew is attributes +2 and every unique one +1 more in the attempt's totals (#2966).
- `?fixture=bot-required-skill`: a bot attempt facing Bynars' Password (2 Engineer or 2 Programming), as `bot-drills`, with Silik Chameleon at the end of the crew. Use it for a gain of a skill the faced dilemma requires: his ability discards a random card of the hand (#2983).
- `?fixture=bot-mission-skills`: as `bot-required-skill`, with Melora Pazlar Independent Personality and Richard Galen Legendary Archaeologist at the end of the crew instead. Raise the score above 0 first: each ability loses 5 points. Use it for a gain of two different skills or an attribute of a personnel present, or of every skill of the attempted mission's requirements (#2985).
- `?fixture=bot-rite`: `bot-resolve-noeffect` with The Rite of Emergence at the end of the hand and Jadzia Dax, a Host, at the end of the crew. Use it for an attempt interrupt whose cost is random.
- `?fixture=bot-resolve-becalmed`: a bot attempt with a kept roll and an attribute check.
- `?fixture=bot-resolve-modifier`: a bot attempt whose dilemma changes the skills for the attempt.
- `?fixture=bot-resolve-overcome`: a bot attempt where the mission raises a cost past the spend.
- `?fixture=bot-resolve-prevent`: a bot attempt where the mission prevents the dilemma.
- `?fixture=bot-resolve-60s`: a bot attempt with a dual dilemma of set 60S. Use it for a label that names an attribute.
- `?fixture=bot-resolve-jailbreak`: a bot attempt whose Resolve puts personnel on the draw deck.
- `?fixture=bot-alice`: Alice in Wonderland revealed at Moab IV's away team, with Bilana System's crewed ship moved to Moab IV. Use it for an optional choice of the player's in a Resolve, the exchange of the selected personnel with personnel aboard a ship.
- `?fixture=bot-kobayashi`: Kobayashi Maru Scenario revealed, with Alvera Tree Ritual (a Ritual event) and two other events at the end of the core. Use it for a dilemma's own reveal offer, the destroy of events of the core.
- `?fixture=bot-resolve-return`: a bot attempt whose dilemma returns to the pile, with Playing by the Rules, and Essential Regrets in the hand with Tasha Yar (Integrity 7) in the crew, then Sybok Fanatical Missionary, who may remove the returning dilemma from the game (#2961).
- `?fixture=bot-consume`: a Consume dilemma at the mission of Debate Over Dinner. Use it for a Consume count a card changes.
- `?fixture=bot-overrun`: `bot-resolve-becalmed` with Overrun in the core and ten [Bor] personnel in the crew, and The First of Many and Data Laughing at the end of the hand. Use it for a random selection made the player's choice, or for a stop of a Borg during an attempt and the end of an attempt that began with six or more personnel.
- `?fixture=bot-rousing`: a bot attempt where the bot chooses two to stop, with Rousing Reminiscence in the core and three Dissidents in the crew. Use it for the bot's choice made random.
- `?fixture=bot-ambassadors`: Financial Pitfall revealed at Bilana System, five Diplomacy personnel the only ones unstopped, and Team of Ambassadors in the hand. Use it for an attribute requirement met with another attribute.
- `?fixture=bot-select-again`: a bot attempt at Moab IV with cards that reroll a kept roll.
- `?fixture=bot-change-of-heart`: `bot-select-again` with Change of Heart in the hand and three [Rom] personnel in the crew, in place of the two cards. Use it for Change of Heart's select again.
- `?fixture=bot-drills`: a bot attempt with Security Drills in the core and [Fed] cards in the hand, He Speaks in Shale (#2599) the last, for Cunningham at the end of the crew, and Goval Follower of the One (#2963) after him. Use it for an ability used while facing a dilemma, or one with a discard from hand while attempting.
- `?fixture=bot-responses`: a bot attempt with Relam in the crew and Watch Dog at the end of the core. Williams Starfleet Commander (#2846), then Dukat Prefect of Bajor (#2847), end the crew: Command Decisions choosing Cunningham offers Williams's prevent, and choosing Dukat or Rusot offers Dukat's.
- `?fixture=bot-damar`: the bot table with Damar in the crew. Use it for a 2.a offer.
- `?fixture=bot-tragic-turn`: a bot attempt with Tragic Turn on the mission.
- `?fixture=bot-about-to-face`: a bot attempt at Empok Nor Deadly Salvage. Use it for step 3.g, "about to face".
- `?fixture=bot-compulsion`: a bot attempt with Programmed Compulsion, for the turn's end.
- `?fixture=bot-space-seed`: Space Seed revealed at Moab IV. Use it for a take of command.
- `?fixture=bot-space-seed-nanoprobes`: `bot-space-seed` with Borg Nanoprobes in Moab IV's away team. Use it for a prevented take of command.
- `?fixture=bot-space-seed-drone`: `bot-space-seed` with Annexation Drone in Moab IV's away team, and only Jessel unstopped beside it, so Space Seed takes command of the Drone. Use it for a card removed from the game when you lose command of it.
- `?fixture=bot-bio-neural`: Bio-neural Computer Core revealed at Bilana System. Use it for a take of two personnel.
- `?fixture=captive-orders`: the piles table with Yelgrun Blunt Negotiator and Markus Forbes Extraction Specialist aboard the ship at Bilana System. Use it for the orders of #3055 in the orders step: Yelgrun's kill of a [Dom] non-Changeling present (himself) to exchange the hand for the bottom of the draw deck.
- `?fixture=chaotic-space`: the piles table with Chaotic Space placed on the crewed ship at Bilana System. Use it for a spend of counters of a card placed on a ship.
