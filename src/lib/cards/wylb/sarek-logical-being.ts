import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Sarek Logical Being', [
  // (#2912) The player's half: one dilemma beneath the player's missions with the keyword Consume ("Consume: 2.") or
  // Persistent, returned "face up to the bottom of its owner's dilemma pile" (Other Important Rules › Damage, p. 14; "place
  // such cards face up on the bottom of that pile", Facing Dilemmas, p. 11), the table's one pile. No "may": with one
  // there the player must pick it, and with none the effect has none (Glossary › actions › Effects, p. 15). The
  // opponent's half is not reachable on the solo table (#2242, #1758).
  whenPlayed(
    'When you play this personnel, each player takes a Consume or Persistent dilemma he or she owns from beneath a mission and returns it to his or her dilemma pile.',
    {
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'beneathYourMissions' },
            upTo: 1,
            exactly: true,
            test: [{ types: ['dilemma'], keywords: ['consume', 'persistent'] }],
            testText: 'a Consume or Persistent dilemma',
          },
          to: { kind: 'dilemmaPileBottom' },
        },
      ],
      text: 'Take a Consume or Persistent dilemma from beneath your missions and return it to the bottom of your dilemma pile.',
    },
  ),
]);
