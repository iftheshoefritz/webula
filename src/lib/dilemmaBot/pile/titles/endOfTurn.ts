import { handWeapons, req, unless, unlessGroup } from '../families';
import { D, S, dilemmaList } from '../define';

// The dilemmas that act at the end of the player's turn while placed on the player's table (#2191): each one's reveal,
// and its `turn.end` hook, which the practice table offers in a bot game ("At the end of each of your turns, …").

const { models, dilemma } = dilemmaList();

// Placed on the attempting ship when its requirements are not met; the attempt goes on. A Damage dilemma, so the
// removal of damage at a headquarters (#2188) may remove it.
dilemma(
  'Nanite Attack',
  S,
  3,
  'unless',
  unlessGroup(
    (s) => s.has(req('2 Diplomacy and 2 Engineer')) || (handWeapons(s) > 0 && s.has(req('2 Security'))),
    (s) => s.notPlacedUnder('on your ship', 'placedOnShip'),
    '2 Diplomacy and 2 Engineer or 2 Security and a Hand Weapon',
  ),
  {
    placed: {
      'turn.end': {
        text: 'Randomly select a personnel aboard this ship to be killed.',
        may: false,
        act: (t) => {
          if (t.on.kind === 'ship') t.kill(t.select(1, t.on.aboard));
        },
      },
    },
  },
);

// "Your opponent may place this dilemma on one of your missions": the bot places it on the attempted mission, the one
// it knows. "All your personnel are attributes -1" lasts for the rest of the attempt.
dilemma(
  'Programmed Compulsion',
  S,
  2,
  'unless',
  unless('2 Navigation and Programming or Engineer and Cunning>40', (s) => {
    s.attrBonus -= 1;
    s.trace?.('  each personnel is attributes -1');
    s.notPlacedUnder('on the mission', 'placedOn');
  }),
  {
    assumption: 'the bot places it on the attempted mission',
    gap: 'the attributes -1 of the personnel outside the attempt',
    placed: {
      'turn.end': {
        text: 'If you have a staffed ship at this mission, you may remove this dilemma from the game.',
        may: true,
        act: (t) => {
          if (t.on.kind === 'mission' && t.on.staffedShip) t.removeFromGame();
        },
      },
    },
  },
);

// "Unless you command one or less headquarters missions, your opponent places this dilemma on one of your headquarters
// missions": the table places it on the first of them (`resolveMoveOf`).
dilemma(
  'Instigate Dissension',
  D,
  4,
  'random-select',
  (s) => {
    s.stop(s.select(2));
    if (s.attempt.table.headquarters > 1) s.notPlacedUnder('on one of your headquarters missions', 'placedOnHeadquarters');
  },
  {
    assumption: 'the bot places it on your first headquarters mission',
    gap: 'it does not keep personnel from being played at its mission',
    placed: {
      'turn.end': {
        text: 'You may reveal three different non-[NA] personnel from hand who could be played at this headquarters to remove this dilemma from the game.',
        may: true,
        act: (t) => {
          if (t.on.kind !== 'mission') return;
          const titles = new Set<string>();
          const shown = t.hand.filter((c) => !c.nonAligned && c.playableHere && !titles.has(c.title) && titles.add(c.title));
          if (shown.length < 3) return;
          t.reveal(shown.slice(0, 3));
          t.removeFromGame();
        },
      },
    },
  },
);

export const END_OF_TURN_MODELS = models;
