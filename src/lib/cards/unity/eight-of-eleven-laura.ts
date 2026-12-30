import { defineCard } from '../model';
import { borgSkillLoss } from '../modifierAbilities';
import { hasKeyword } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource, stoppableFacingDilemma } from '../../triggers/titles/aboutTo';
import { nextAbilityHolds } from './shared';

export default defineCard('Eight of Eleven Laura', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
  // Her next ability (#2850), a prevent of the table, offered on a dilemma's pending kill of an unstopped Dissident
  // (the keyword) present with her (`presentWithSource`), she too, at a [DQ] mission, the event's, for that one
  // personnel (`preventsOne`). "Discard a card from hand and stop that personnel" is the cost: the discard, then the
  // stop of that personnel (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes'); one who cannot be stopped
  // cannot pay it (Glossary › actions › Effects, p. 15). It is lost with her skills while the player commands a [Bor]
  // personnel without Dissident, stopped or not: "When your card is stopped, you do not "lose command" of that card."
  // (Glossary › stopped, p. 19)
  preventAboutTo(
    'When your Dissident present is about to be killed by a dilemma at a [DQ] mission, you may discard a card from hand and stop that personnel to prevent that.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      view.missions[event.missionIndex]?.quadrant === 'd' &&
      nextAbilityHolds(view) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasKeyword(p, 'dissident') && presentWithSource(view, source, p.id) && stoppableFacingDilemma(view, p.id);
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    { preventsOne: true, instead: 'stop', insteadIsCost: true },
  ),
]);
