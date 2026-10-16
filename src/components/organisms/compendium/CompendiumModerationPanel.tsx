import { ShieldAlert, Trash, Unlock, X } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Badge } from '../../atoms/Badge';
import { updateCampaignBlacklist, updateCampaignSpawnRarity, updateCampaignItemEconomics, updateCampaignMoveRestraint } from '../../../firebase/db';

/** One restricted entry in the campaign (a ban, a spawn rarity, an item economics or move restraint override). */
export interface BannedEntry { name: string; category: string; slug: string; teamBlocked: boolean; wildBlocked: boolean; rarityOverride?: string; type?: string }

interface CompendiumModerationPanelProps {
  bannedList: BannedEntry[];
  campaignId: string;
  onClose: () => void;
}

/** The DM's moderation drawer: every restriction in the campaign, each with a button that lifts it. */
export function CompendiumModerationPanel({ bannedList, campaignId, onClose }: CompendiumModerationPanelProps) {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end" role="dialog" aria-modal="true" aria-label="Moderation Summary">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => onClose()} />
      
      <div className="relative w-full max-w-lg bg-[var(--bg-panel)] h-full shadow-overlay flex flex-col justify-between border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">
        
        <div className="p-6 border-b border-[var(--border-subtle)] flex justify-between items-center">
          <div>
            <Typography variant="h2" className="flex items-center gap-2">
              <ShieldAlert size={22} className="text-[var(--color-danger)]" />
              Moderation Summary
            </Typography>
            <Typography variant="caption" color="subtle" className="mt-0.5 block">Manage banned species, items, and spells in this campaign.</Typography>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onClose()} aria-label="Close" className="w-11 h-11 rounded-full p-0 flex items-center justify-center border border-[var(--border-subtle)]">
            <X size={18} />
          </Button>
        </div>

        {/* Scrollable blacklist */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {bannedList.length === 0 ? (
            <div className="text-center py-16 opacity-60 flex flex-col items-center justify-center gap-3">
              <Unlock size={48} className="text-[var(--color-success)]" />
              <Typography variant="body" className="italic">All clear! No elements are restricted in this campaign.</Typography>
            </div>
          ) : (
            bannedList.map(item => (
              <div key={item.slug} className="bg-black/20 p-4 rounded-xl border border-[var(--border-subtle)] flex justify-between items-center gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Typography variant="h4" className="font-extrabold">{item.name}</Typography>
                    <Badge variant="default" className="text-[9px] uppercase tracking-wider py-0 opacity-70">{item.category}</Badge>
                  </div>
                  <div className="flex gap-2">
                    {item.teamBlocked && <Badge variant="status" className="text-[9px] py-0">BANNED ON TEAMS</Badge>}
                    {item.wildBlocked && <Badge variant="secondary" className="text-[9px] py-0">BANNED IN WILD</Badge>}
                    {item.rarityOverride && <Badge variant="primary" className="text-[9px] py-0">{`Spawn Rarity: ${item.rarityOverride}`}</Badge>}
                    {item.type === 'itemEconomics' && <Badge variant="secondary" className="text-[9px] py-0 font-mono">Economics Override</Badge>}
                  </div>
                </div>
                
                <button 
                  onClick={async () => {
                    try {
                      if (item.type === 'rarity') {
                        await updateCampaignSpawnRarity(campaignId, item.slug, '');
                      } else if (item.type === 'itemEconomics') {
                        await updateCampaignItemEconomics(campaignId, item.slug, 0, '');
                      } else if (item.type === 'moveRestraint') {
                        await updateCampaignMoveRestraint(campaignId, item.slug, false, false);
                      } else {
                        await updateCampaignBlacklist(campaignId, item.slug, { teamBlocked: false, wildBlocked: false });
                      }
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  aria-label={`Lift the restriction on ${item.name}`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 bg-[var(--color-danger)]/10 text-[var(--color-danger)] hover:bg-[var(--color-danger)] hover:text-white rounded-lg border border-[var(--color-danger)]/30 transition-all"
                >
                  <Trash size={16} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="p-6 border-t border-[var(--border-subtle)]">
          <Button variant="primary" onClick={() => onClose()} className="w-full">
            Close Moderation Summary
          </Button>
        </div>

      </div>
    </div>
  );
}
