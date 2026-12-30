import { revealCards } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Malcolm Reed Weapons Expert', [
  // (#2841) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
  // opponent's dilemma pile". The revealed dilemma is still the top card of the pile (Glossary › reveal, p. 19). One of a
  // printed cost of 3 or less goes face up beneath the non-headquarters mission the player picks; one that costs more
  // stays on top.
  ordered({
    text: "Place this personnel on the bottom of his owner's deck to reveal the top card of an opponent's dilemma pile. If that dilemma costs 3 or less, place it face up beneath your non-[HQ] mission.",
    cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
    steps: [
      revealCards({ kind: 'dilemmaPileTop', count: 1 }),
      {
        kind: 'place',
        of: { kind: 'revealedThisWay', maxCost: 3 },
        to: { kind: 'beneathMission', atText: 'your non-headquarters mission', notHeadquarters: true },
      },
    ],
    needsOpponentDilemmaPile: true,
  }),
]);
