# Loaded keywords

A loaded keyword is a keyword that has rules text of its own. The card prints that text in italics and in brackets after
the keyword, as in "**Decay: 3.** *(When there are three cards on this event, destroy it.)*". The card data keeps the
keyword in the column `Keywords` and drops the reminder, so a model made from the `gametext` column misses it, and the
coverage tool (`src/lib/modelCoverage.ts`) does not count it as missing. Read this file before you model a card with one
of these keywords.

There are ten. Every other keyword of the card data, such as Maneuver, Song, Nebula, Cloaking Device or Commander, prints
no reminder: it has a meaning only when a card names it, or in the rulebook.

The text comes from the card images, read in January 2027. Each card of the ten keywords prints the reminder. Newer cards
say "their" where older ones say "his or her".

## The text

| Keyword | Cards | Titles | Reminder text |
|---|---|---|---|
| Artifact | 25 | 18 | "(To play this card, you must have completed a mission requiring Acquisition, Anthropology, or Archaeology.)" |
| Commodity | 9 | 8 | "(When a player plays or takes command of this event, it is placed in that player's core.)" |
| Consume: N | 61 | 45 | "(Your opponent places the top N cards of his or her dilemma pile face up beneath this mission.)" |
| Decay: N | 41 | 32 | "(When there are N cards on this event, destroy it.)" |
| Harbinger | 5 | 5 | "(Your opponent places this dilemma on your incomplete non-headquarters mission. At the end of your next turn, this dilemma is placed beneath this mission.)" |
| Interlink: SKILL | 11 | 11 | "(While this personnel is attempting a mission, you may discard the top card of your deck to make each of your Borg gain SKILL until the end of that mission attempt.)" |
| Persistent | 18 | 14 | "(When your personnel complete this mission, this dilemma's owner may discard a non-personnel card from hand to return this dilemma to his or her dilemma pile.)" |
| Recall: N | 4 | 4 | "(While this event is in your discard pile, you may play it from your discard pile at cost +N, then remove it from the game.)" |
| Replicate - COST | 15 | 14 | "(You may COST when you play this event. If you do, put this event in your hand instead of destroying it.)" |
| Ritual | 6 | 6 | "(When you play this event, if you do not command a Ritual, draw a card. Cards you own cannot destroy this event.)" |

Cards counts every printing in the card data, a reprint and an alternate art too.

Three more cards give one of these keywords in their game text, so a search of the column `Keywords` does not find them:
Ghost Stories (Persistent, to copies of a named dilemma), Vidiian Organ Bank (Recall: 1, to itself) and Orum Awoken From
the Nightmare (Interlink: Telepathy, to himself). For Orum the card data drops the reminder too.

## Artifact

In the code: not modelled. A play of an Artifact gives no warning.

Titles: 1962 Roger Maris; Earring of Li Nalas; Horga'hn; Katric Ark; Kir'Shara; Orb of Contemplation; Orb of Prophecy and Change; Orb of Time; Orb of the Emissary; Purple Data's Head; Ressikan Flute; The Stone of Gol; The Sword of Kahless; Thought Maker; Tox Uthat; U.S.S. Stargazer; Varon-T Disruptor; Zefram Cochrane's Shotgun.

## Commodity

In the code: not modelled. The card data of a Commodity event has no "Plays in your core", so `resolvesOnPlay` (`src/lib/playCost.ts`) takes it for an event that resolves at once.

Titles: 1962 Roger Maris; Denevan Crystals; Felicium; Intoxicating Spirits; Karemman Fleece; Things to Make Us Go; Tulaberry Wine; Vacuum-Desiccated Remains.

## Consume

`Consume: X` reads: "(Your opponent chooses a number of cards to take from the top of his or her dilemma pile and places them face up beneath this mission.)"

In the code: `Consume: N` is modelled (#2485). `Consume: X` is in Outmatched's own model only; Temporal Misalignment has no model.

Titles: A Royal Hunt (2); Anachronistic Deviation (1); Artificial Ability (1); Artistic License (2); Biochemical Hyperacceleration (2); Bold Plan (3); Casualties (1); Cave-In (1); Charged-Particle Precipitation (1); Coordinated Effort (1); Crew Advancement (2); Edo Probe (1); Entanglement (1); Face Your Fate (1); Final Adventure (2); Financial Pitfall (1); Frozen in Place (2); Heart to Heart (1); Historical Pursuit (1); In Training (2); Interphasic Effects (1); Ki-ty-ha (1); Molecular Mishap (3); No Kill I (3); Outmatched (X); Overburdened (1); Predictable Response (1); Profitable Venture (1); Renegade Ambush (1); Repressed Message (2); Stupefy (1); Talosian Trial (1); Temporal Misalignment (X); The Clown: Celebration (1); The Clown: Guillotine (3); The Clown: On His Throne (2); The Oracle's Punishment (1); Toe to Toe (2); Tragic Turn (2); Under Pressure (1); Unsavory Customers (2); Unwinnable Duel (1); Up the Ante (2); Urgency (1); Zero Hour (1).

## Decay

In the code: not modelled: #3327.

Titles: Black Operation (3); Cardassian Protectorate (3); Deal With the Count Man (3); Distant Control (3); Energize (4); Firestorm (2); Five Year Mission (5); Gatherers' Raid (3); Good Shepherd (3); Hall of Warriors (3); Holding Cell (3); Humanity's Worst Enemy (2); Improvised Modifications (3); Learning Curve (4); Medical Teams (3); Noble Cause (2); Out of Options (3); Pressing On (4); Quarantine (5); Reclaim Terok Nor (3); Rule of Acquisition #102 (3); Security Drills (5); Security Precautions (2); Spreading Fear (3); Straight and Steady (5); The New Occupation (5); The Play's the Thing (3); The Reckoning (5); This Side of Paradise (4); Undaunted (3); Unyielding (3); Walk the Line (3).

## Harbinger

In the code: not modelled.

Titles: Anachronistic Meddlers; Divisive Patron; Forewarned; Proclamation of Doom; Spoiler Warning.

## Interlink

Information Drone has "a skill on your non-[Bor] personnel present" in place of SKILL.

In the code: not modelled for the drones.

Titles: Allocation Drone (Geology); Appraisal Drone (Archaeology); Archival Drone (Anthropology); Cartography Drone (Astrometrics); Continuity Drone (Programming); Evaluation Drone (Exobiology); Guidance Drone (Navigation); Information Drone (a skill on your non-[Bor] personnel present); Preservation Drone (Biology); Research Drone (Physics); Teleportation Drone (Transporters).

## Persistent

In the code: not modelled: #3328.

Titles: Breaking the Ice; If Shoe Fits, Wear It!; Neurogenic Field; Night Terrors; Pillage and Plunder; Porthos; Prisoner of the Exile; Rude Awakening; Spatial Distortions; Spot; Staffing Shortage; The First Duty; The Phage; We'll Never Know.

## Recall

In the code: modelled (#1764): `recallOf` in `src/lib/playCost.ts`.

Titles: Miracle Working (1); Planned Provocation (1); Profound Discovery (2); Second Edition (1).

## Replicate

The card names the cost after the keyword: "Replicate - Discard two cards from hand." For "Spend two counters" the reminder says "You may spend two additional counters". Seal the Temple's Door omits "You may".

In the code: not modelled.

Titles: Aggressive Solutions (Spend two counters); Assimilation Techniques (Discard a [Bor] card from hand); Bound by Addiction (Kill your Jem'Hadar); Cellular Peptide Cake (Discard an event from your hand); Continuing Committee Hearing (Discard the top card of your deck); Coordinated Larceny (Discard a Thief personnel from hand); Defend Our People (Discard a [Maq] personnel from hand); Destined To Be (Spend two counters); Holodeck Arch (Discard two cards from hand); Making It Work (Discard a card from hand); Seal the Temple's Door (Place the top card of your dilemma pile face up beneath an opponent's incomplete non-headquarters mission); Target Practice (Discard the top card of your deck); Temporal Transporters (Discard two cards from hand); Transporter Buffer (Discard two cards from hand).

## Ritual

In the code: the draw is modelled: `ritualDraw` in `src/lib/cards/effectAbilities.ts` (#3111). "Cards you own cannot destroy this event" is not.

Titles: Alvera Tree Ritual; Code of the Ushaan; Emanations; Klingon Tea Ceremony; Playing by the Rules; Shadows of the Night.
