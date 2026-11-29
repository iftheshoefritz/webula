// The card definitions of TM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { download, nameCard, revealRemoveDilemmas, shuffle, unstop } from '../effectSteps';
import { rowAt, toPlay } from '../modifiers/builders';
import { commandsCardTitled } from '../tableView';
import { ONCE_EACH_TURN } from '../useLimit';
import { COMPLETED, COST_RELATED, missionAbility, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, PLAYED } from './modifierAbilities';
import { discardACard } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';

const ORDER = 'Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may do this only once each turn.';

const POPULATION_9_BILLION = 'Population 9 Billion - All Borg';

export const TM: CardDefinition[] = [
  defineCard("They're Still Coming Through!", [
    modifier(
      'To play this event, you must command {To Rule in Hell}.',
      PLAYED,
      toPlay(commandsCardTitled('To Rule in Hell', { text: 'you must command {To Rule in Hell}' }))
    ),
    // A core event sets the fewest personnel an attempt may begin with (#1917).
    modifier(
      'You cannot begin a mission attempt with fewer than six personnel.',
      ALWAYS,
      rowAt('core', 'attempting', { attempt: 'forbid' }, { minAttempting: 6, words: 'you cannot begin a mission attempt with fewer than six personnel' })
    ),
    // Its order (#2020): "Order - Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may
    // do this only once each turn." Any away team or crew of the player.
    {
      clause: `Order - ${ORDER}`,
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: ORDER,
          cost: { kind: 'losePoints', count: 5 },
          limit: ONCE_EACH_TURN,
          steps: [unstop(4, 'of your Genetically Enhanced personnel', [{ types: ['personnel'], keywords: ['genetically enhanced'] }])],
        },
      },
    },
  ]),
  // "Order  Name a unique personnel you command (except a Hologram). While that personnel is present, their species
  // becomes Android. This effect lasts until this order is executed again." (#2024) The card data has no dash after
  // "Order". The order keeps the card title of the named personnel on Korby, shown on the card and in the log, and he
  // may name himself; the "While …" clause, the species change, is not enforced: it follows the kept affiliation of
  // #2025.
  defineCard('Roger Korby A Shadow of His Former Self', [
    {
      clause: 'Order  Name a unique personnel you command (except a Hologram).',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Name a unique personnel you command (except a Hologram).',
          cost: { kind: 'none' },
          steps: [
            nameCard({
              kind: 'commandedPersonnel',
              test: [{ types: ['personnel'], unique: true }],
              notSpecies: ['hologram'],
              text: 'a unique personnel you command (except a Hologram)',
            }),
          ],
        },
      },
    },
  ]),
  defineCard('Saturn Continue Invasion', [
    missionAbility('Saturn', 'When you complete this mission, you may download {Population 9 Billion - All Borg}.', COMPLETED, {
      trigger: 'onComplete',
      completion: { kind: 'download', steps: [download(1, POPULATION_9_BILLION, [{ titles: [POPULATION_9_BILLION] }]), shuffle()] },
    }),
    standingCost('Saturn', 'When you play Population 9 Billion - All Borg, if this mission is complete, it is cost 1.', COST_RELATED),
  ]),
  defineCard('Exo III Seek Lost Scientist', [standingCost('Exo III', 'While this mission is complete, the first Android played each turn is cost 1.', WHILE_COST)]),
  defineCard('Cardassia Prime Bastion of Resistance', [
    standingCost('Cardassia Prime', 'You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.', ALWAYS),
  ]),
  defineCard('Borven', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Rekelen', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  // Joachim (#2026): in a bot game only, on the bot's dilemma pile. The card data's text has no dash after "Order",
  // as Korby's.
  defineCard('Joachim Sensible Challenger', [
    ordered(
      {
        text: "Lose 5 points to reveal cards from the top of an opponent's dilemma pile equal to the number of your completed planet missions. Remove each revealed dilemma that has a copy beneath your planet mission from the game. That opponent shuffles their dilemma pile.",
        cost: { kind: 'losePoints', count: 5 },
        steps: [revealRemoveDilemmas()],
        needsOpponentDilemmaPile: true,
      },
      "Order  Lose 5 points to reveal cards from the top of an opponent's dilemma pile equal to the number of your completed planet missions. Remove each revealed dilemma that has a copy beneath your planet mission from the game. That opponent shuffles their dilemma pile."
    ),
  ]),
];
