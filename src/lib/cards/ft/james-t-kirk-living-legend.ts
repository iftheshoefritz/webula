import { defineCard } from '../model';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { sourceFacesUnmetRevealed } from '../../triggers/events/dilemmaRevealed';

export default defineCard('James T. Kirk Living Legend', [
  // (#3024) Donatra Honorable Commander's prevent of the whole revealed dilemma (#2978), a "may" (Glossary › actions ›
  // Response actions, p. 15), for a dilemma he faces that "has requirements you cannot meet"
  // (`sourceFacesUnmetRevealed`): a check of the group's requirements of the bot's model that the attempting
  // personnel do not meet. "A dilemma's requirements are any skills, attributes, or characteristics that appear in
  // boldface in its game text" (Glossary › dilemmas, p. 17). His kill is the cost (`useCost`). Only in a bot attempt,
  // and only for a dilemma of a bot model; the promo's older words mean the same.
  preventRevealed(
    'While this personnel is facing a dilemma that has requirements you cannot meet, you may kill this personnel to prevent and overcome that dilemma.',
    'self',
    sourceFacesUnmetRevealed,
    { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
  ),
]);
