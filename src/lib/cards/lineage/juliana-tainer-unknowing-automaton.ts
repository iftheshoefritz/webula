import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Juliana Tainer Unknowing Automaton', [
  // An attempt ability of the card itself (#2945), offered at the moments of the facing (Execute Orders › Facing
  // Dilemmas, p. 11: "use applicable game text ("When/While . . . facing a dilemma") only before or …"). The cost, what
  // comes before "to" (Glossary › actions, p. 15), reveals three Android personnel of the hand, which stay there: "If you
  // are not told where to place the card afterward, return it to where it came from." (Glossary › reveal, p. 19). The
  // value is a species of the card data, the player's pick, kept on the change (`TimedChange.species`): it replaces her
  // species until the end of that dilemma, so the dilemma bot's species tests read that species alone.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may reveal three Androids from hand to make this personnel become a species of your choice until the end of that dilemma.',
    label: 'Become a species',
    window: 'facingDilemma',
    cost: [
      {
        kind: 'reveal',
        of: { kind: 'fromHand', count: 3, test: [{ types: ['personnel'], species: ['android'] }], text: 'three Androids' },
      },
    ],
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'species' }, until: 'dilemma' }],
  }),
]);
