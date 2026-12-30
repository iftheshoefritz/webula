import { defineCard } from '../model';
import { unstop } from '../../effectSteps';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Lorian Displaced Descendant', [
  // (#2870, part 5b-3 of #2764) An optional response of the table to a dilemma's pending removal of himself from the
  // game (`self`, while he is unstopped: Glossary › stopped, p. 20), not a prevent: the removal then happens. Each
  // stopped [SF] personnel of his away team or crew (Other Important Rules › Present, p. 13), read when the use is
  // taken, is unstopped, and so attempts again (`attemptingCards`). Only a dilemma's pending action is an "about to"
  // moment on the table: a removal by a card's own action (Future Enterprise's "instead", a cost) gives no `aboutTo`
  // event, so the row does not hear it.
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When this personnel is about to be removed from the game, you may unstop each stopped [SF] personnel present. (Those personnel may join the mission attempt.)',
      'table',
      {
        kind: 'aboutTo',
        self: true,
        where: (event, { view, source }) => event.op === 'remove' && !!unstoppedPersonnel(view, source?.id),
      },
      [
        unstop(0, 'each stopped [SF] personnel present', [{ types: ['personnel'], affiliations: ['starfleet'] }], {
          present: true,
          each: true,
        }),
      ],
      { may: true },
    ),
  ),
]);
