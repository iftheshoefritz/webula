import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { ownModel, hasIcon, plural } from '../../costModels/titles/missionCount';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { hasAffiliation } from '../../modifiers/words';

export default defineCard('Accumulated Knowledge', [
  costAction(
    'When you play this event, it is cost -1 for each dilemma beneath your [SF] missions.',
    ownModel('Accumulated Knowledge', undefined, ({ play, facts }) => {
      const n = (facts.missions ?? []).filter(hasIcon('[sf]')).reduce((sum, m) => sum + m.dilemmasUnder, 0);
      return n > 0 ? { cost: play.printed - n, reason: `${plural(n, 'dilemma', 'dilemmas')} beneath your [SF] missions` } : null;
    }),
  ),
  // A response of the core (#2499, part A of #2474), offered on a dilemma's pending stop that takes at least one
  // unstopped [SF] personnel. "Prevent that" is the stop of the [SF] personnel alone (`preventsEach`): the others of
  // the action are still stopped. The cost destroys the event. "In the case of dilemmas, "prevent" response actions
  // can be taken before or after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When any number of your [SF] personnel are about to be stopped by a dilemma, you may destroy this event to prevent that.',
    'core',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasAffiliation(p, 'starfleet');
      }),
    [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    { preventsEach: true },
  ),
]);
