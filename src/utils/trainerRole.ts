import type { Trainer } from '../schema';

/**
 * A player trainer: in the default (party) category, a role that says player, or linked to a player's account.
 * Everyone else is an NPC (Battle Setup's opponent list; NPC teams heal after battle, TARGET Decision 15).
 */
export const isPlayerTrainer = (t: Pick<Trainer, 'categoryId' | 'role'> & { user_id?: string }): boolean =>
  t.categoryId === 'default' || (t.role ?? '').toLowerCase().includes('player') || !!t.user_id;
