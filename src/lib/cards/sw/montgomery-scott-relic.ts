import { defineCard } from '../model';
import { sourceFacesRequiring } from '../../triggers/events/dilemmaRevealed';
import { preventRevealed, isEquipped } from '../../triggers/titles/aboutTo';

export default defineCard('Montgomery Scott Relic', [
  // (#2827) Mandatory, with no "may" (Glossary › actions › Response actions, p. 15): the bot's Resolve takes it. "If your
  // unstopped personnel is present with your equipment, he or she is "equipped with" that equipment." (Glossary ›
  // equipped with, p. 17)
  preventRevealed(
    'While this personnel is equipped with an equipment, each dilemma he faces that requires Programming or Transporters is prevented and overcome.',
    'self',
    (event, context) =>
      isEquipped(context.view, context.source?.id) && sourceFacesRequiring(['programming', 'transporters'])(event, context),
  ),
]);
