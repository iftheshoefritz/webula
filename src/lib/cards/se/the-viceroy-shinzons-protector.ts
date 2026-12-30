import { examineReplace } from '../../effectSteps';
import { hasTrait } from '../../modifiers/builders';
import { personnel, viewCardTitleOf } from '../../tableView';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard("The Viceroy Shinzon's Protector", [
  // (#2956, 8a-1 of #2767) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event. "At this
  // mission" is the play's mission slot, his own (`sourceSlot`), on the planet or aboard a ship there. "{Shinzon}" is
  // the card title (Glossary › naming cards, p. 18); "another Reman" is a Reman, the species or the keyword, that is
  // not the Viceroy himself. The examine puts the card back on the top or the bottom (Glossary › examine, p. 17).
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play {Shinzon} or another Reman at this mission, you may examine the top card of your deck, then place it on the top or bottom of your deck.',
      'table',
      {
        kind: 'played',
        where: (event, { view, source, sourceSlot }) => {
          const played = personnel(view, { unstopped: false }).find((p) => p.id === event.card.id);
          return (
            !!played &&
            sourceSlot !== undefined &&
            event.missionIndex === sourceSlot.index &&
            played.id !== source?.id &&
            (viewCardTitleOf(played).toLowerCase() === 'shinzon' || hasTrait(played, 'reman'))
          );
        },
      },
      [examineReplace(1, 'topOrBottom')],
      { may: true },
    ),
  ),
]);
