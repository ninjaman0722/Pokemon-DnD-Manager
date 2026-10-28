import { useMemo } from 'react';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { showAlert } from '../store/zustand/useDialogStore';
import { commitBagChange, type BagActor } from '../firebase/bagLog';
import {
  bagSettingsOf, bagStateOf, diffBag, isEmptyDelta, playerRoute, BLOCKED_MESSAGE,
  type BagLogKind, type BagSettings, type BagState, type PlayerAction, type WriteRoute,
} from '../utils/bagMoney';

type TrainerLike = { id: string; money?: unknown; inventory?: unknown };

/** `useBagWriter().write`: the one way a page changes a trainer's money or bag (logged; see firebase/bagLog.ts). */
export type BagWrite = (trainer: TrainerLike, next: Partial<BagState>, kind?: BagLogKind, action?: PlayerAction) => Promise<boolean>;

/** Why a player can't do this right now (null = they can, directly or as a request). */
export const blockedReason = (settings: BagSettings, action: PlayerAction): string | null => {
  if (playerRoute(settings, action) !== 'blocked') return null;
  if (action === 'trade' && settings.bag_mode !== 'dm_only' && !settings.player_trading) return 'Your DM has turned off trading between players.';
  return BLOCKED_MESSAGE[settings.bag_mode];
};

/**
 * Every money/bag write from a page goes through `write`: it diffs the trainer's current bag against the new one,
 * then commits the delta with its log entry (firebase/bagLog.ts). The DM writes directly; a player follows the
 * campaign's mode (direct, a pending request in approval mode, or refused).
 */
export function useBagWriter(campaign: { id?: string; dm_id?: string } | null | undefined, campaignId: string) {
  const user = useAuthStore((s) => s.user);
  const isDM = !!user && !!campaign && campaign.dm_id === user.uid;
  const settings = useMemo(() => bagSettingsOf(campaign as Record<string, unknown> | null | undefined), [campaign]);
  const actor: BagActor = { uid: user?.uid || '', role: isDM ? 'dm' : 'player', name: user?.displayName || user?.email?.split('@')[0] || 'Unknown' };

  const routeFor = (action: PlayerAction): WriteRoute => (isDM ? 'direct' : playerRoute(settings, action));

  /** Returns true once written (or sent for approval). */
  const write: BagWrite = async (trainer, next, kind = 'edit', action = 'edit') => {
    const current = bagStateOf(trainer);
    const delta = diffBag(current, { ...current, ...next });
    if (isEmptyDelta(delta)) return true;
    const route = routeFor(action);
    if (route === 'blocked') {
      await showAlert(blockedReason(settings, action) || 'Not allowed.', 'Not allowed');
      return false;
    }
    try {
      await commitBagChange({ campaignId, actor, kind, changes: [{ trainerId: trainer.id, delta }], status: route === 'request' ? 'pending' : 'applied', strict: false });
      if (route === 'request') await showAlert('Sent to your DM. It applies once they approve it.', 'Request sent');
      return true;
    } catch (e) {
      await showAlert(e instanceof Error ? e.message : 'The change was not saved.', 'Not saved');
      return false;
    }
  };

  return { write, settings, actor, isDM, routeFor };
}
