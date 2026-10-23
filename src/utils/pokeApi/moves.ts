// Moves from PokéAPI (with Showdown's data laid over) or the campaign's custom moves.

import { fetchCached } from './cache';
import { getCustomList } from '../../firebase/db';
import { withShowdownData } from '../../engine/psMoves';
import { customMoveData } from './customMoves';
import { displayName } from '../slug';

export const fetchMoveList = async (limit = 1000, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/move?limit=${limit}`);
    const officialMoves = data.results.map((m: { name: string, url: string }) => m.name);

    let list = officialMoves;
    if (campaignId) {
      const customMoves = await getCustomList(campaignId, 'moves');
      const customIds = customMoves.map((m: any) => m.id);
      list = [...new Set([...customIds, ...officialMoves])];
    }
    // Ids (official slug, homebrew 'hb-…'); show them with displayName
    return list.sort((a: string, b: string) => displayName(a).localeCompare(displayName(b)));
  } catch (error) {
    console.error("Failed to fetch move list", error);
    return [];
  }
};

export const fetchMoveData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customMoves = await getCustomList(campaignId, 'moves');
      const customMove = customMoveData(customMoves, name);
      if (customMove) return customMove;
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/move/${cleanName.replace(/\s/g, '-')}`);

    let effectText = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || "";

    if (effectText && data.effect_chance) {
      effectText = effectText.replace(/\$effect_chance%?/g, `${data.effect_chance}%`);
    }

    // PokéAPI gives names, text, type, power, accuracy, PP (max_pp keeps it once pp counts down) and priority;
    // Showdown fills what PokéAPI lacks (flags, crit ratio, self/secondary effects, recoil, drain): src/engine/psMoves.ts
    return withShowdownData({
      id: data.name,
      name: data.name.replace(/-/g, ' '),
      type: data.type.name,
      category: data.damage_class.name,
      power: data.power,
      accuracy: data.accuracy,
      pp: data.pp,
      max_pp: data.pp,
      priority: data.priority || 0,
      effect_text: effectText,
      target: data.target?.name || 'selected-pokemon'
    });
  } catch (error) {
    console.error("Error fetching move data:", error);
    throw error;
  }
};
