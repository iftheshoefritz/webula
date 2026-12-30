import { hasAffiliation } from '../../modifiers/words';
import { unstop } from '../../effectSteps';
import { defineCard } from '../model';
import { personnel } from '../../tableView';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('The First of Many', [
  // (#2643) "Borg" is a personnel of the [Bor] affiliation (Glossary › stopped, p. 19: "if Annexation Drone was your
  // only Borg"). An interrupt of the hand, an optional response to the stop (Glossary › actions › Response actions,
  // p. 15), played into the resolving zone by its use; the discard of the top card of the deck is the use's cost. The
  // stop is heard while the attempt is in progress (`attempt` on the event), with the stopped Borg in the attempt's
  // group: a dilemma's stop, a 3.g hook's, or the player's own cost's. The stop of a fail (5.c, Glossary › attempting
  // missions, p. 16) comes after the attempt ended, so it gives no offer. "Present" is the away team or the crew of
  // the stopped Borg (Other Important Rules › Present, p. 13), less the cards the stop named. "The Borg you unstop
  // joins the mission attempt" needs no step: the attempting personnel are the unstopped ones of that group
  // (`attemptingCards`), so once unstopped it attempts again.
  triggered(
    { when: 'stopped' },
    triggerRow(
      'When your Borg is stopped while attempting a mission, discard the top card of your deck to unstop one of your other stopped Borg present. The Borg you unstop joins the mission attempt.',
      'hand',
      {
        kind: 'stopped',
        where: (event, { view }) => {
          const at = event.attempt;
          if (!at) return false;
          const named = new Set(event.cards.map((c) => c.id));
          const group = personnel(view, { unstopped: false }).filter(
            (p) => p.missionIndex === at.missionIndex && p.shipId === at.shipId && hasAffiliation(p, 'borg'),
          );
          return group.some((p) => named.has(p.id)) && group.some((p) => p.stopped && !named.has(p.id));
        },
      },
      [
        unstop(1, 'one of your other stopped Borg present', [{ types: ['personnel'], affiliations: ['borg'] }], {
          at: 'eventSubjectsPresent',
        }),
      ],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }] },
    ),
  ),
]);
