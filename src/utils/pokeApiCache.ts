export interface TypeRelation {
  weak_to: string[];
  resistant_to: string[];
  immune_to: string[];
  color_hex?: string;
  strong_against?: string[];
  weak_against?: string[];
  no_effect_against?: string[];
}

export const NATURE_MODIFIERS: Record<string, { up: string, down: string }> = {};
export const TypeEffectiveness: Record<string, TypeRelation> = {};
export const MATCHUPS: Record<string, { double_to: string[], half_to: string[], zero_to: string[] }> = {};
export const TYPE_LIST: string[] = [];

export const TYPE_STATUS_IMMUNITIES: Record<string, string[]> = {};
export const TYPE_FLAG_IMMUNITIES: Record<string, string[]> = {};
export const TYPE_MECHANIC_IMMUNITIES: Record<string, string[]> = {};
