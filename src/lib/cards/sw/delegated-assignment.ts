import { hasWholeIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { PERSONNEL_PLUS } from '../actionAbilities';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Delegated Assignment', [
  // An interrupt (#2636, batch 13b-1 of #2361), offered from the hand on a dilemma's pending stop of an unstopped unique
  // personnel with the whole icon [DS9], as Precautionary Measures is. The cost stops two of the player's other
  // unstopped personnel in the same away team or crew as that personnel (`presentWithSubject`, `count: 2`), stopped by
  // the card, not the dilemma; with two such [DS9] personnel in the action the player names the one first. "Instead"
  // replaces the stop but does not prevent it in the rulebook's sense: "Only the word "prevent" will prevent a dilemma
  // effect from occurring in the first place." (Glossary › instead, p. 17) As Medical Teams' row, it is kept on a prevent
  // (`preventsOne`), so the Resolve's re-play skips the stop for him, and its step makes him Integrity, Cunning and
  // Strength +2 on `turnTimed`, which the next turn clears (`eventSubject`). "If you meet all the requirements and pay
  // all the costs for taking an action, you may take that action" (Glossary › actions › Effects, p. 15): with fewer
  // than two other personnel present, it is not offered.
  preventAboutTo(
    'When one of your unique [DS9] personnel is about to be stopped by a dilemma, stop two of your personnel present to make that [DS9] personnel present attributes +2 until the end of the turn instead.',
    'hand',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.unique && hasWholeIcon(p, '[ds9]');
      }),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'] }],
          text: 'two of your personnel present',
          count: 2,
          presentWithSubject: true,
        },
      },
    ],
    {
      preventsOne: true,
      steps: [
        {
          kind: 'modify',
          of: { kind: 'eventSubject' },
          changes: PERSONNEL_PLUS(2),
          text: 'make that [DS9] personnel attributes +2 until the end of the turn',
        },
      ],
    },
  ),
]);
