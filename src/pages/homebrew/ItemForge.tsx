import DynamicRuleBuilder from '../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../components/organisms/HomebrewWorkspace';
import { Card } from '../../components/atoms/Card';
import { Typography } from '../../components/atoms/Typography';
import { Input } from '../../components/atoms/Input';
import { Select } from '../../components/atoms/Select';
import { Textarea } from '../../components/atoms/Textarea';
import { ItemSprite } from '../../components/atoms/ItemSprite';
import { FormSection, FieldGroup } from '../../components/molecules/FormSection';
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
      title="Item Forge"
      subtitle="Design custom items, consumables and their battle triggers."
      noun="item"
      ws={ws}
      blankId={BLANK_ITEM.id}
      baseIds={BASE_IDS}
      customSubtitle={(i) => i.category}
      sidebarExtra={
        <FieldGroup title="Bag integration">
          <Typography component="p" className="text-body text-[var(--text-subtle)]">
            Items created here appear in the <strong>DM's Master Database</strong> and the <strong>Trainer Inventory Search</strong>.
            Set the category so the item sorts into the right pocket (Medicine, Poké Balls) on the player's screen.
          </Typography>
        </FieldGroup>
      }
    >
      <FormSection title="Identity">
        <div className="flex flex-col sm:flex-row gap-6 mb-4">
          <div className="size-24 bg-[var(--bg-surface)] border border-dashed border-[var(--border-subtle)] rounded-control flex items-center justify-center overflow-hidden shrink-0 mx-auto sm:mx-0 p-3">
            {draft.sprite_url ? (
              <ItemSprite url={draft.sprite_url} id={draft.id} name={draft.name} size="lg" className="scale-150 object-contain" />
            ) : (
              <Typography component="span" className="text-meta text-[var(--text-subtle)] text-center px-1">No sprite URL</Typography>
            )}
          </div>

          <div className="flex-1 space-y-4">
            <div>
              <Typography variant="label" className="mb-1 block">Item Name</Typography>
              <Input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                className="font-semibold"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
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

        <div>
          <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
          <Textarea
            value={draft.effect_text}
            onChange={(e) => setDraft({ ...draft, effect_text: e.target.value })}
            rows={3}
            placeholder="e.g., An item to be held by a Pokémon. It boosts Attack but only allows the use of one move."
          />
        </div>
      </FormSection>

      {/* Poké Ball catch data (on_catch_attempt rules; catching stays the d20 roll) */}
      {(draft.category === 'standard-balls' || draft.triggers.some((r: any) => r.event?.id === 'on_catch_attempt')) && (
        <FormSection title="Poké Ball catch data">
          <BallCatchFields triggers={draft.triggers} onChange={(triggers) => setDraft({ ...draft, triggers })} />
        </FormSection>
      )}

      <FormSection title="Static math modifiers" description="While held, the stat is multiplied (like Choice Band's 1.5× Attack).">
        <Card variant="well" padding="md" className="flex flex-col sm:flex-row gap-4 sm:items-end">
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

          <div className="sm:w-32">
            <Typography variant="label" className="mb-1 block">Multiplier</Typography>
            <Input
              type="number"
              step="0.1"
              value={draft.modifiers.multiplier}
              onChange={(e) => setDraft({ ...draft, modifiers: { ...draft.modifiers, multiplier: parseFloat(e.target.value) || 1 } })}
              disabled={draft.modifiers.stat_target === 'none'}
              className="w-full tabular-nums"
            />
          </div>
        </Card>
      </FormSection>

      <FormSection title="Event triggers" description="When this item activates and what it does.">
        <DynamicRuleBuilder owner={'item'}
          rules={draft.triggers}
          onChange={(newRules: any[]) => setDraft({ ...draft, triggers: newRules })}
          campaignId={campaignId}
        />
      </FormSection>
    </HomebrewWorkspace>
  );
}
