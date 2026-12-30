import { hasWholeIcon, hasSkill, speciesOf } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Immoral Choice', [
  // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped [E]
  // Treachery personnel or Son'a (the species read whole, `speciesOf`). The cost kills one of the player's [NA] Honor
  // personnel in an away team at a planet mission, not aboard a ship (`onPlanet`), stopped or not. The use prevents that
  // one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`). "Only the word "prevent" will prevent a
  // dilemma effect from occurring in the first place" (Glossary › instead, p. 17).
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    "When one of your [E] Treachery personnel or Son'a is about to be killed by a dilemma, kill one of your [NA] Honor personnel on a planet to stop them instead.",
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && ((hasWholeIcon(p, '[e]') && hasSkill(p, 'treachery')) || speciesOf(p) === "son'a");
      }),
    [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }],
          text: 'one of your [NA] Honor personnel on a planet',
          onPlanet: true,
        },
      },
    ],
    { preventsOne: true, instead: 'stop' },
  ),
]);
