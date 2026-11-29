// The card definitions of NE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, others, rowAt, shipAttributes, when } from '../modifiers/builders';
import { counted, type AmountContext } from '../modifiers/model';
import { commanded, crewPersonnel, hasAffiliation, hasKeyword, hasSkill, isPersonnel } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, WHILE } from './modifierAbilities';
import { shipWithCommanderAt } from '../tableView';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { drawOnPlay, playedPersonnel } from '../triggers/titles/play';

export const NE: CardDefinition[] = [
  defineCard('Jadzia Dax Sworn Ally', [
    // The skill is not modelled here.
    modifier(
      'While this personnel is present with an Honor Klingon, she is attributes +1 and gains Honor.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasSkill(p, 'honor') && hasTrait(p, 'klingon')) > 0, 1)))
    ),
  ]),
  defineCard('The Sword of Kahless', [
    // An equipment's group row: a Klingon with Honor gets it once.
    modifier(
      'Each of your Klingons and Honor personnel present is Integrity -2, Cunning +1, and Strength +2.',
      ALWAYS,
      rowAt('group', 'group', (() => {
        const klingonOrHonor = ({ target }: AmountContext) => isPersonnel(target) && (hasTrait(target, 'klingon') || hasSkill(target, 'honor'));
        return { integrity: when(klingonOrHonor, -2), cunning: when(klingonOrHonor, 1), strength: when(klingonOrHonor, 2) };
      })())
    ),
  ]),
  defineCard('Biological Distinctiveness', [
    // The personnel placed on it in the core; its Order, which places them, is not modelled (#1887).
    modifier(
      'Each of your [Bor] personnel is attributes +1 for each personnel on this event.',
      ALWAYS,
      rowAt(
        'core',
        'any',
        attributes(({ view, source, target }) =>
          isPersonnel(target) && hasAffiliation(target, 'borg') && commanded(view, target) ? source.placedOn.filter(isPersonnel).length : 0
        )
      )
    ),
  ]),
  defineCard('U.S.S. Valiant Red Squad Training Ship', [
    // Cadet is a keyword.
    modifier(
      'This ship is attributes +1 for each of your Cadets aboard (limit +4).',
      ALWAYS,
      rowAt('self', 'self', shipAttributes(counted(({ source }) => crewPersonnel(source).filter((p) => hasKeyword(p, 'cadet')).length, 1, 4)))
    ),
  ]),
  defineCard('VIP Welcome', [
    mustCommand('event', 3, '[TNG]'),
    // "Plays in your core." The player's own plays only (#1904).
    drawOnPlay(
      'When a player plays a personnel who costs 3 or more, he or she may draw a card.',
      'core',
      (event, { view }) => (playedPersonnel(event, view)?.cost ?? 0) >= 3
    ),
  ]),
  defineCard('Getting Under Your Skin', [mustCommand('event', 3, '[Rom]')]),
  defineCard('Power Shift', [mustCommand('event', 3, '[Rom]')]),
  defineCard('Mission Accomplished', [
    // "Plays in your core."
    scoreOnCompletion(
      'When you complete a mission, if you command a staffed ship at that mission with its Commander aboard, score 5 points.',
      'core',
      {},
      5,
      { condition: shipWithCommanderAt() }
    ),
  ]),
];
