import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Geordi La Forge Conn Officer', [
  // (#2837) "On a planet": in an away team at a planet mission (`here`), attempting it or not, never aboard a ship there.
  selfGain(
    'While this personnel is on a planet, he loses Astrometrics, Navigation and Officer and gains Engineer, Physics and Programming.',
    {
      span: 'attemptingMission',
      skills: ['Engineer', 'Physics', 'Programming'],
      loses: ['Astrometrics', 'Navigation', 'Officer'],
      mission: { missiontype: 'p' },
      here: true,
    },
  ),
]);
