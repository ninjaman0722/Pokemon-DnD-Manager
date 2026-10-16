// Moves from PokéAPI (with Showdown's data laid over) or the campaign's custom moves.

import { fetchCached } from './cache';
import { getCustomList } from '../../firebase/db';
import { withShowdownData } from '../../engine/psMoves';

export const fetchMoveList = async (limit = 1000, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/move?limit=${limit}`);
    const officialMoves = data.results.map((m: { name: string, url: string }) => m.name);

    let list = officialMoves;
    if (campaignId) {
      const customMoves = await getCustomList(campaignId, 'moves');
      const customNames = customMoves.map((m: any) => m.name);
      list = [...new Set([...customNames, ...officialMoves])];
    }
    return list.sort((a, b) => a.localeCompare(b));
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
      const customMove = customMoves.find((m: any) => m.name.toLowerCase() === cleanName || m.id.toLowerCase() === cleanName);
      if (customMove) {
        // Homebrew moves keep their own mechanics. Moves saved before the flags field existed keep the old
        // behaviour: Protect blocks them and physical ones make contact.
        const legacyFlags = ['protect', ...(String(customMove.category).toLowerCase() === 'physical' ? ['contact'] : [])];
        return {
          id: customMove.id,
          name: customMove.name,
          custom: true,
          type: customMove.type,
          category: customMove.category,
          power: customMove.power ?? customMove.base_power,
          accuracy: customMove.accuracy,
          pp: customMove.pp,
          max_pp: customMove.pp,
          priority: customMove.priority || 0,
          flags: customMove.flags ?? legacyFlags,
          effect_text: customMove.effect_text ?? customMove.description,
          target: customMove.target || 'selected-pokemon',
          // The PS move fields Move Forge sets (critRatio, willCrit, stallingMove, breaksProtect)
          critRatio: customMove.critRatio,
          willCrit: customMove.willCrit,
          stallingMove: customMove.stallingMove,
          breaksProtect: customMove.breaksProtect,
          triggers: customMove.triggers || []
        };
      }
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
