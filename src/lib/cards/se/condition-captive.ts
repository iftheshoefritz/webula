import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Condition Captive', [
  // An interrupt's order (#2605), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Your
  // captive" is any personnel in the player's brig (Other Important Rules › Brig and Captives, p. 14), as for Ambitious
  // Intellect's place, which this shares. "You now command that personnel" (`takesCommand`): a captive the bot owns
  // is the player's to command once placed. With no captive or no headquarters the place has no effect (Glossary ›
  // actions › Effects, p. 15).
  ordered({
    text: 'Place your captive on your headquarters mission. You now command that personnel.',
    cost: [],
    steps: [
      {
        kind: 'place',
        of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'your captive' },
        to: { kind: 'headquarters' },
        takesCommand: true,
      },
    ],
  }),
]);
