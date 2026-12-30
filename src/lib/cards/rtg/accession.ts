import { mustCommand } from '../modifierAbilities';
import { mustCommandPersonnel } from '../../modifiers/builders';
import { personnel } from '../../tableView';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Accession', [
  mustCommand('interrupt', 6, '[Baj]'),
  // An interrupt of the hand (#2401) at step 1.b of the attempt, "When … begins a mission attempt" (`attemptStarted`,
  // Glossary › attempting missions, p. 16), while an unstopped Anthropology personnel is among the attempting
  // personnel and the player commands six [Baj] personnel (its play requirement). The place puts the pick into the
  // attempting group, present with that personnel, so "that personnel joins the mission attempt"; the player commands
  // it. Its use removes the interrupt from the game instead of placing it in the discard pile.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When your Anthropology personnel begins a mission attempt, take a [Baj] personnel you do not command from your discard pile and place him or her present with that Anthropology personnel. (You now command him or her.) That personnel joins the mission attempt. Remove this interrupt from the game.',
      'hand',
      {
        kind: 'attemptStarted',
        where: (event, { view }) =>
          personnel(view, { unstopped: true, skill: 'anthropology', where: (p) => p.id !== undefined && event.personnel.includes(p.id) })
            .length > 0,
      },
      [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 1,
            test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
            testText: 'a [Baj] personnel you do not command',
            notCommanded: true,
          },
          to: { kind: 'joinsAttempt' },
        },
      ],
      { may: true, removeFromGame: true, condition: mustCommandPersonnel(6, '[Baj]') },
    ),
  ),
]);
