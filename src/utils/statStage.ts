import { normalizeStatKey } from '../engine/rules/ruleHelpers';

/** Stat-stage keys -> the short labels the battle cards show (PS style; 'spe' used to read as both Sp. Atk and Speed). */
const STAGE_LABELS: Record<string, string> = {
  attack: 'Atk', defense: 'Def', 'special-attack': 'SpA', 'special-defense': 'SpD', speed: 'Spe', accuracy: 'Acc', evasion: 'Eva'
};

export const statStageLabel = (stat: string): string => STAGE_LABELS[normalizeStatKey(stat)] ?? stat;
