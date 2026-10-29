import { Trash, Unlock, X } from 'lucide-react';
import { RARITIES, normaliseRarity } from '../../../utils/encounters';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Tag } from '../../atoms/Tag';
import { displayName } from '../../../utils/slug';
import { updateCampaignBlacklist, updateCampaignSpawnRarity, updateCampaignItemEconomics, updateCampaignMoveRestraint } from '../../../firebase/db';
import type { BanKind } from '../../../utils/policy';
import { SectionHeader } from '../../molecules/PageHeader';
import { HomebrewVisibilitySelect } from '../HomebrewVisibilitySelect';

/** One restricted entry in the campaign (a ban, a spawn rarity, an item economics or move restraint override). */
export interface BannedEntry { name: string; category: string; slug: string; kind?: BanKind; teamBlocked: boolean; wildBlocked: boolean; rarityOverride?: string; type?: string }

interface CompendiumModerationPanelProps {
  bannedList: BannedEntry[];
  campaignId: string;
  onClose: () => void;
  /** Every homebrew entry of the campaign, for its player-visibility select (TARGET Decision 3) */
  homebrew?: { id: string; name: string; kind: string }[];
  /** The campaign's homebrew_visibility map */
  visibility?: Record<string, string>;
}

/** The DM's moderation drawer: every restriction in the campaign, each with a button that lifts it. */
export function CompendiumModerationPanel({ bannedList, campaignId, onClose, homebrew = [], visibility = {} }: CompendiumModerationPanelProps) {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end" role="dialog" aria-modal="true" aria-label="Moderation Summary">
      <div className="absolute inset-0 bg-black/60" onClick={() => onClose()} />

      <div className="relative w-full max-w-lg bg-[var(--bg-panel)] h-full shadow-overlay flex flex-col border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">
        <header className="flex items-start justify-between gap-3 px-4 sm:px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <Typography component="h2" className="text-section text-[var(--text-core)]">Moderation summary</Typography>
            <Typography component="p" className="text-meta text-[var(--text-subtle)]">Every ban and override in this campaign. Lift one to undo it.</Typography>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onClose()} aria-label="Close moderation summary" className="w-11 min-w-11 h-11 p-0 shrink-0">
            <X size={18} />
          </Button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-2">
          {bannedList.length === 0 ? (
            <div className="flex items-center gap-3 py-2">
              <Unlock size={24} className="text-[var(--text-subtle)] shrink-0" />
              <Typography component="p" className="text-body text-[var(--text-subtle)]">Nothing is restricted in this campaign.</Typography>
            </div>
          ) : (
            bannedList.map(item => (
              <div key={item.slug} className="flex items-center justify-between gap-3 p-card-sm rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <Typography component="span" className="text-card text-[var(--text-core)] truncate">{item.name}</Typography>
                    <Typography component="span" className="text-meta text-[var(--text-subtle)]">{displayName(item.category)}</Typography>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {item.teamBlocked && <Tag className="text-[var(--color-danger)]">Banned from teams</Tag>}
                    {item.wildBlocked && <Tag className="text-[var(--color-warning)]">Banned in the wild</Tag>}
                    {item.rarityOverride && <Tag>{`Spawn rarity: ${RARITIES.find(r => r.id === normaliseRarity(item.rarityOverride))?.label ?? item.rarityOverride}`}</Tag>}
                    {item.type === 'itemEconomics' && <Tag>Economics override</Tag>}
                    {item.type === 'moveRestraint' && <Tag>Move restraint</Tag>}
                  </div>
                </div>

                <Button
                  variant="danger"
                  size="sm"
                  className="w-11 min-w-11 px-0 shrink-0"
                  onClick={async () => {
                    try {
                      if (item.type === 'rarity') {
                        await updateCampaignSpawnRarity(campaignId, item.slug, '');
                      } else if (item.type === 'itemEconomics') {
                        await updateCampaignItemEconomics(campaignId, item.slug, 0, '');
                      } else if (item.type === 'moveRestraint') {
                        await updateCampaignMoveRestraint(campaignId, item.slug, false, false);
                      } else {
                        if (item.kind) await updateCampaignBlacklist(campaignId, item.kind, item.slug, { teamBlocked: false, wildBlocked: false });
                      }
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  aria-label={`Lift the restriction on ${item.name}`}
                  title="Lift restriction"
                >
                  <Trash size={16} />
                </Button>
              </div>
            ))
          )}

          {homebrew.length > 0 && (
            <section className="mt-4 flex flex-col gap-2">
              <SectionHeader title="Player visibility" count={homebrew.length} />
              <Typography component="p" className="text-meta text-[var(--text-subtle)]">Players see a homebrew entry once they have met it (their Pokémon or bag has it, or it was in their battle). Always list it or hide it here.</Typography>
              {homebrew.map(entry => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 p-card-sm rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <div className="min-w-0 flex items-baseline gap-2">
                    <Typography component="span" className="text-card text-[var(--text-core)] truncate">{entry.name}</Typography>
                    <Typography component="span" className="text-meta text-[var(--text-subtle)]">{entry.kind}</Typography>
                  </div>
                  <HomebrewVisibilitySelect campaignId={campaignId} id={entry.id} value={visibility[entry.id]} labelled={false} name={entry.name} />
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
