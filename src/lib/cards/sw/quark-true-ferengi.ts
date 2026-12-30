import { download, shuffle } from '../../effectSteps';
import { rowAt } from '../../modifiers/builders';
import { hasKeyword } from '../../modifiers/words';
import { distinctTitleCount } from '../../tableView';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Quark True Ferengi', [
  // The Rule events in the core, by distinct title.
  modifier(
    'This personnel is Cunning +1 for each Rule you command that has a different card title.',
    ALWAYS,
    rowAt('self', 'self', { cunning: ({ view }) => distinctTitleCount(view.core.filter((c) => hasKeyword(c, 'rule'))) }),
  ),
  // (#2849) Any card of the draw deck. The download names its place, so it goes beneath Ferenginar, not into the hand
  // (Play and Draw Cards › Important Game Terms › Download, p. 9). With no Ferenginar the card is not downloaded.
  whenPlayed('When you play this personnel, you may download a card and place that card beneath your {Ferenginar}.', {
    steps: [{ ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } }, shuffle()],
    text: 'You may download a card and place that card beneath your Ferenginar.',
  }),
]);
