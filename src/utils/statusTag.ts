import { statusDisplay } from '../engine/rules/ruleHelpers';

/** A status's StatusTag props from the campaign registry: a Condition Clinic condition's abbreviation and colour. */
export const statusTagProps = (status: unknown): { abbreviation?: string; color?: string } => {
  const d = statusDisplay(status);
  return d ? { abbreviation: d.abbreviation, color: d.color_hex } : {};
};
