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
import { slugify, titleCase, displayName } from '../../utils/slug';
import { ItemMechanics } from '../../engine/data/items';
import { getPsItem } from '../../engine/psMoves';
import { NumberInput } from '../../components/atoms/NumberInput';
import { Checkbox } from '../../components/atoms/Checkbox';
import { ITEM_GROUPS, itemGroupOf, itemCategoryLabel } from '../../utils/itemGroups';


const STAT_TARGETS = [
  { value: 'none', label: 'None' },
  { value: 'attack', label: 'Attack' },
  { value: 'defense', label: 'Defense' },
  { value: 'special-attack', label: 'Special Attack' },
  { value: 'special-defense', label: 'Special Defense' },
  { value: 'speed', label: 'Speed' }
];

const BLANK_ITEM = {
  id: '',
  name: 'New Custom Item',
  category: ITEM_GROUPS[0].categories[0],
  sprite_url: '',
  effect_text: '',
  modifiers: { stat_target: 'none', multiplier: 1 },
  // Battle data (PS item fields, read through getPsItem): Fling's power (0 = Fling fails) and effect, berry, take lock
  fling_power: 0,
  fling_effect: '',
  is_berry: false,
  cannot_be_removed: false,
  evolution_item: false,
  triggers: [] as any[]
};
type ItemDraft = typeof BLANK_ITEM;

const BASE_IDS = Object.keys(ItemMechanics);

const normalizeItem = (raw: any): ItemDraft => ({
  id: raw.id || '',
  name: raw.name || '',
  category: raw.category || ITEM_GROUPS[0].categories[0],
  sprite_url: raw.sprite_url || '',
  effect_text: raw.effect_text || '',
  modifiers: raw.modifiers || { stat_target: 'none', multiplier: 1 },
  fling_power: Number(raw.fling_power) || 0,
  fling_effect: raw.fling_effect || '',
  is_berry: raw.is_berry === true,
  cannot_be_removed: raw.cannot_be_removed === true,
  evolution_item: raw.evolution_item === true,
  triggers: raw.triggers || []
});

/** An official item's PS battle data as editor fields, so a copy starts from the official values. */
const officialBattleData = (slug: string) => {
  const ps = getPsItem(slug);
  return {
    fling_power: ps?.fling?.basePower || 0,
    fling_effect: ps?.fling?.status || (ps?.fling?.volatileStatus === 'flinch' ? 'flinch' : ''),
    is_berry: !!ps?.isBerry,
    cannot_be_removed: ps?.takeLocked === 'always'
  };
};

const FLING_EFFECTS = [
  { value: '', label: 'None' },
  { value: 'brn', label: 'Burns (Flame Orb)' },
  { value: 'par', label: 'Paralyzes (Light Ball)' },
  { value: 'psn', label: 'Poisons (Poison Barb)' },
  { value: 'tox', label: 'Badly poisons (Toxic Orb)' },
  { value: 'flinch', label: "Flinches (King's Rock)" }
];
const FLAGS: { key: 'is_berry' | 'cannot_be_removed' | 'evolution_item'; label: string }[] = [
  { key: 'is_berry', label: 'Berry (eaten when flung, Bug Bite / Pluck take it, Harvest, Belch)' },
  { key: 'cannot_be_removed', label: "Can't be removed (Knock Off, Trick and Thief fail, as with a Mega Stone)" },
  { key: 'evolution_item', label: "Evolution item (using it counts for a species' Use Item evolution)" }
];

const itemFromApi = (data: any, slug: string) => ({
  id: data.name,
  name: titleCase(data.name),
  category: data.category?.name || ITEM_GROUPS[0].categories[0],
  sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${data.name}.png`,
  effect_text: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || "",
  ...officialBattleData(data.name),
  triggers: ItemMechanics[slug] || ItemMechanics[data.name] || []
});

const itemOffline = (slug: string) => ({
  id: slugify(slug),
  name: titleCase(slug),
  effect_text: 'Base item loaded offline from predefined database.',
  ...officialBattleData(slug),
  triggers: ItemMechanics[slug] || []
});

export default function ItemEditor({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<ItemDraft>({
    campaignId, kind: 'items', noun: 'item', apiEndpoint: 'item',
    blank: BLANK_ITEM, normalize: normalizeItem, fromApi: itemFromApi, offline: itemOffline,
  });
  const { draft, setDraft } = ws;

  return (
    <HomebrewWorkspace
      title="Item editor"
      subtitle="Design custom items, consumables and their battle triggers."
      noun="item"
      ws={ws}
      blankId={BLANK_ITEM.id}
      baseIds={BASE_IDS}
      customSubtitle={(i) => itemCategoryLabel(i.category)}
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
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="font-semibold"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <Typography variant="label" className="mb-1 block">Category / Bag Pocket</Typography>
                {/* A group keeps the item's own category (Choice Band stays 'choice'); picking a group saves its first */}
                <Select
                  value={itemGroupOf(draft.category)?.id ?? draft.category}
                  onChange={(e) => {
                    const group = ITEM_GROUPS.find(g => g.id === e.target.value);
                    setDraft({ ...draft, category: group ? group.categories[0] : e.target.value });
                  }}
                >
                  {ITEM_GROUPS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                  {!itemGroupOf(draft.category) && <option value={draft.category}>{displayName(draft.category)}</option>}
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
      {(itemGroupOf(draft.category)?.id === 'ball' || draft.triggers.some((r: any) => r.event?.id === 'on_catch_attempt')) && (
        <FormSection title="Poké Ball catch data">
          <BallCatchFields triggers={draft.triggers} onChange={(triggers) => setDraft({ ...draft, triggers })} />
        </FormSection>
      )}

      <FormSection title="Battle data" description="What Fling does with it, and how moves that take or eat items treat it.">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1">
            <Typography variant="label">Fling power (0 = Fling fails)</Typography>
            <NumberInput value={draft.fling_power} min={0} max={250} onChange={(fling_power) => setDraft({ ...draft, fling_power })} aria-label="Fling power" className="w-24" />
          </label>
          <label className="flex flex-col gap-1">
            <Typography variant="label">Fling effect on the target</Typography>
            <Select value={draft.fling_effect} onChange={(e) => setDraft({ ...draft, fling_effect: e.target.value })} aria-label="Fling effect" fullWidth={false}>
              {FLING_EFFECTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </label>
        </div>
        {FLAGS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-1 min-h-[44px]">
            <Checkbox checked={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })} inputProps={{ 'aria-label': label }} />
            <Typography component="span" className="text-sm">{label}</Typography>
          </label>
        ))}
      </FormSection>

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
