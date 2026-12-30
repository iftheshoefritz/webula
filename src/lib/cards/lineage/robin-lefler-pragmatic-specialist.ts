import { viewCardTitleOf } from '../../tableView';
import { defineCard } from '../model';
import { cardTitleOf } from '../../cardTitle';
import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Robin Lefler Pragmatic Specialist', [
  // A prevent of the table (#2864, part 1 of #2805), offered on a pending stop by a dilemma that does not require a
  // skill (`dilemmaRequiresSkill` of the event) of at least one other unstopped [TNG] personnel present with her
  // (`presentWithSource`), while a dilemma of the card title of that dilemma is beneath one of the player's missions:
  // "a copy of that dilemma is overcome beneath your mission", a copy being a card of the same card title. "If you
  // carry out all instructions on a dilemma …, then you have overcome that dilemma; place it face up beneath the
  // mission you are attempting." (Execute Orders › Facing Dilemmas, p. 11) "Any number … prevent that" is the stop of
  // those personnel alone (`preventsEach`). The cost stops her (`stop` of `thisCard`).
  preventAboutTo(
    'When any number of your [TNG] personnel present are about to be stopped by a dilemma that does not require a skill, if a copy of that dilemma is overcome beneath your mission, you may stop this personnel to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) => {
      const title = cardTitleOf(event.dilemma.name).toLowerCase();
      return (
        event.dilemmaRequiresSkill === false &&
        view.missions.some((m) => m.underMission.some((d) => d.type === 'dilemma' && viewCardTitleOf(d) === title)) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[tng]');
        })
      );
    },
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsEach: true },
  ),
]);
