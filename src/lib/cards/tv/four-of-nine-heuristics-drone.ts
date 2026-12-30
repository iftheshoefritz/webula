import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Four of Nine Heuristics Drone', [
  // "Order - Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel."
  ordered({
    text: "Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel.",
    cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
    steps: [download(2, 'two unique [Bor] personnel', [{ types: ['personnel'], affiliations: ['borg'], unique: true }]), shuffle()],
  }),
]);
