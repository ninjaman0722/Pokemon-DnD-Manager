import { http, HttpResponse } from 'msw';

export const mswHandlers = {
  default: [
    http.get('https://pokeapi.co/api/v2/move/tackle', () =>
      HttpResponse.json({
        id: 'tackle',
        name: 'Tackle',
        type: { name: 'normal' },
        damage_class: { name: 'physical' },
        power: 40,
        accuracy: 100,
        pp: 35,
        effect_entries: [{ language: { name: 'en' }, short_effect: 'Inflicts regular damage.' }],
      })
    ),
    http.get('https://pokeapi.co/api/v2/move/ember', () =>
      HttpResponse.json({
        id: 'ember',
        name: 'Ember',
        type: { name: 'fire' },
        damage_class: { name: 'special' },
        power: 40,
        accuracy: 100,
        pp: 25,
        effect_entries: [{ language: { name: 'en' }, short_effect: 'May burn the target.' }],
      })
    ),
  ],
};
