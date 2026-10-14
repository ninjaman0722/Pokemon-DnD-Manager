import { Shield, Sword, Zap } from 'lucide-react';
import DynamicRuleBuilder from '../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../components/organisms/HomebrewWorkspace';
import { Card } from '../../components/atoms/Card';
import { Typography } from '../../components/atoms/Typography';
import { Input } from '../../components/atoms/Input';
import { Select } from '../../components/atoms/Select';
import { Textarea } from '../../components/atoms/Textarea';
import { ItemSprite } from '../../components/atoms/ItemSprite';
import { BallCatchFields } from '../../components/molecules/BallCatchFields';
import { useHomebrewWorkspace } from '../../hooks/useHomebrewWorkspace';
import { slugify, titleCase } from '../../utils/slug';
import { ItemMechanics } from '../../engine/data/items';

const CATEGORIES = [
  { value: 'held_item', label: 'Held Item (Combat)' },
  { value: 'healing', label: 'Medicine (Healing)' },
  { value: 'status-cures', label: 'Medicine (Status Cure)' },
  { value: 'standard-balls', label: 'Pokéball' },
  { value: 'berries', label: 'Berry' },
  { value: 'key-items', label: 'Key Item / Narrative' }
];

const STAT_TARGETS = [
  { value: 'none', label: 'None' },
  { value: 'attack', label: 'Attack' },
  { value: 'defense', label: 'Defense' },
  { value: 'special-attack', label: 'Special Attack' },
  { value: 'special-defense', label: 'Special Defense' },
  { value: 'speed', label: 'Speed' }
];

const BLANK_ITEM = {
  id: 'new-custom-item',
  name: 'New Custom Item',
  category: 'held_item',
  sprite_url: '',
  effect_text: '',
  modifiers: { stat_target: 'none', multiplier: 1 },
  triggers: [] as any[]
};
type ItemDraft = typeof BLANK_ITEM;

const BASE_IDS = Object.keys(ItemMechanics);

const normalizeItem = (raw: any): ItemDraft => ({
  id: raw.id || '',
  name: raw.name || '',
  category: raw.category || 'held_item',
  sprite_url: raw.sprite_url || '',
  effect_text: raw.effect_text || '',
  modifiers: raw.modifiers || { stat_target: 'none', multiplier: 1 },
  triggers: raw.triggers || []
});

const itemFromApi = (data: any, slug: string) => ({
  id: data.name,
  name: titleCase(data.name),
  category: data.category?.name || 'held_item',
  sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${data.name}.png`,
  effect_text: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || "",
  triggers: ItemMechanics[slug] || ItemMechanics[data.name] || []
});

const itemOffline = (slug: string) => ({
  id: slugify(slug),
  name: titleCase(slug),
  effect_text: 'Base item loaded offline from predefined database.',
  triggers: ItemMechanics[slug] || []
});

export default function ItemForge({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<ItemDraft>({
    campaignId, kind: 'items', noun: 'item', apiEndpoint: 'item',
    blank: BLANK_ITEM, normalize: normalizeItem, fromApi: itemFromApi, offline: itemOffline,
  });
  const { draft, setDraft } = ws;

  return (
    <HomebrewWorkspace
      title="⚔️ Armory Lab (Item Forge)"
      subtitle="Design Custom Items, Consumables, and VTT Mechanical Triggers."
      noun="item"
      ws={ws}
      blankId={BLANK_ITEM.id}
      baseIds={BASE_IDS}
      customSubtitle={(i) => i.category}
      sidebarExtra={
        <Card variant="panel" elevation={1}>
          <Typography variant="h3" className="mb-4 text-purple-400 flex items-center gap-2">
            <Shield size={20} />
            Bag Integration
          </Typography>
          <Typography variant="body" color="subtle" className="text-sm">
            Items created here will instantly appear in the <strong>DM's Master Database</strong> and the <strong>Trainer Inventory Search</strong>.
            <br /><br />
            Setting the category properly ensures the item sorts into the correct "Pocket" (e.g., Medicine, Pokéballs) on the player's screen!
          </Typography>
        </Card>
      }
    >
      {/* Top Row: Sprite and Basic Info */}
      <div className="flex flex-col sm:flex-row gap-6 mb-8">
        {/* Sprite Preview */}
        <div className="w-24 h-24 bg-[var(--bg-surface)] border-2 border-dashed border-[var(--border-subtle)] rounded-lg flex items-center justify-center overflow-hidden shrink-0 mx-auto sm:mx-0 p-2">
          {draft.sprite_url ? (
            <ItemSprite url={draft.sprite_url} id={draft.id} name={draft.name} size="lg" className="scale-150 object-contain animate-pulse" />
          ) : (
            <Typography variant="caption" className="opacity-50 text-xs text-center px-1 block">Item Sprite (Drop URL)</Typography>
          )}
        </div>

        {/* Core Identity */}
        <div className="flex-1 space-y-4">
          <div>
            <Typography variant="label" className="mb-1 block">Item Name</Typography>
            <Input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
              className="text-lg font-bold"
            />
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <Typography variant="label" className="mb-1 block">Category / Bag Pocket</Typography>
              <Select
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              >
                {CATEGORIES.map(cat => (
                  <option key={cat.value} value={cat.value}>{cat.label}</option>
                ))}
              </Select>
            </div>
            <div className="flex-1">
              <Typography variant="label" className="mb-1 block">Sprite URL</Typography>
              <Input
                type="text"
                placeholder="https://raw.github..."
                value={draft.sprite_url}
                onChange={(e) => setDraft({ ...draft, sprite_url: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="mb-8">
        <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
        <Textarea
          value={draft.effect_text}
          onChange={(e) => setDraft({ ...draft, effect_text: e.target.value })}
          rows={3}
          placeholder="e.g., An item to be held by a Pokémon. It boosts Attack but only allows the use of one move."
        />
      </div>

      {/* Poké Ball catch data (on_catch_attempt rules; catching stays the d20 roll) */}
      {(draft.category === 'standard-balls' || draft.triggers.some((r: any) => r.event?.id === 'on_catch_attempt')) && (
        <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
          <Typography variant="h3" className="mb-3">Poké Ball Catch Data</Typography>
          <BallCatchFields triggers={draft.triggers} onChange={(triggers) => setDraft({ ...draft, triggers })} />
        </div>
      )}

      {/* VTT Math Modifiers */}
      <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
        <Typography variant="h3" className="mb-1 flex items-center gap-2">
          <Sword size={18} className="text-[var(--color-hp-low)]" />
          Static Math Modifiers
        </Typography>
        <Typography variant="caption" className="mb-4 block">Passively applied by the VTT math engine when held.</Typography>

        <Card variant="surface" padding="md" className="flex gap-4 items-end" elevation={1}>
          <div className="flex-1">
            <Typography variant="label" className="mb-1 block">Stat Target</Typography>
            <Select
              value={draft.modifiers.stat_target}
              onChange={(e) => setDraft({ ...draft, modifiers: { ...draft.modifiers, stat_target: e.target.value } })}
            >
              {STAT_TARGETS.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </Select>
          </div>

          <div className="w-32">
            <Typography variant="label" className="mb-1 block">Multiplier</Typography>
            <Input
              type="number"
              step="0.1"
              value={draft.modifiers.multiplier}
              onChange={(e) => setDraft({ ...draft, modifiers: { ...draft.modifiers, multiplier: parseFloat(e.target.value) || 1 } })}
              disabled={draft.modifiers.stat_target === 'none'}
              className="w-full"
            />
          </div>
        </Card>
      </div>

      {/* Trigger Engine */}
      <div className="border-t border-[var(--border-subtle)] pt-6">
        <Typography variant="h3" className="mb-1 flex items-center gap-2">
          <Zap size={18} className="text-[var(--color-hp-med)]" />
          Event Triggers
        </Typography>
        <Typography variant="caption" className="mb-4 block">Visual Scripting: Tell the VTT when this item activates and what it does.</Typography>

        <DynamicRuleBuilder
          rules={draft.triggers}
          onChange={(newRules: any[]) => setDraft({ ...draft, triggers: newRules })}
          campaignId={campaignId}
        />
      </div>
    </HomebrewWorkspace>
  );
}
