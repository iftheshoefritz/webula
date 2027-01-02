import { download, shuffle } from '../../effectSteps';
import { onThisCompleted } from '../../triggers/events/missionCompleted';
import { defineCard } from '../model';

export default defineCard('The Celestial Temple Seek Prophetic Guidance', [
  // (#2822) Two cards of different card titles: "Two cards represent the same thing if they have the same card title"
  // (Other Important Rules › Uniqueness, p. 13).
  onThisCompleted(
    'When you complete this mission, you may download two different cards. Those cards must be Orb or Prophet cards.',
    [
      {
        ...download(2, 'two different Orb or Prophet cards', [{ keywords: ['orb'] }, { keywords: ['prophet'] }]),
        pick: { differentTitles: true },
      },
      shuffle(),
    ],
    { may: true },
  ),
]);
