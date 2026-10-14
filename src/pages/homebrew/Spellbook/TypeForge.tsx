import { Shield, Zap, AlertTriangle } from 'lucide-react';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Input } from '../../../components/atoms/Input';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { useHomebrewWorkspace } from '../../../hooks/useHomebrewWorkspace';
import { TypeEffectiveness } from '../../../engine/TypeDictionary';

const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

const STATUSES = ['burn', 'paralysis', 'freeze', 'poison', 'sleep'];

const BLANK_TYPE = {
  id: 'new-type',
  name: 'New Type',
  color_hex: '#ffffff',
  weak_to: [] as string[],
  resistant_to: [] as string[],
  immune_to: [] as string[],
  strong_against: [] as string[],
  weak_against: [] as string[],
  no_effect_against: [] as string[],
  status_immunities: [] as string[]
};
type TypeDraft = typeof BLANK_TYPE;
type TypeList = Exclude<keyof TypeDraft, 'id' | 'name' | 'color_hex'>;

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

/** An official type as a draft: its defensive chart, and the offensive one read from every other type's chart. */
const officialType = (slug: string) => {
  const id = slug.toLowerCase();
  const own = TypeEffectiveness[id] || { weak_to: [], resistant_to: [], immune_to: [] };
  const against = (field: 'weak_to' | 'resistant_to' | 'immune_to') =>
    Object.entries(TypeEffectiveness).filter(([, rel]) => (rel[field] || []).includes(id)).map(([t]) => cap(t));
  return {
    id, name: cap(id), color_hex: BLANK_TYPE.color_hex,
    weak_to: own.weak_to.map(cap), resistant_to: own.resistant_to.map(cap), immune_to: own.immune_to.map(cap),
    strong_against: against('weak_to'), weak_against: against('resistant_to'), no_effect_against: against('immune_to'),
    status_immunities: own.status_immunities || []
  };
};

export default function TypeForge({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<TypeDraft>({
    campaignId, kind: 'types', noun: 'type',
    blank: BLANK_TYPE, normalize: (raw: any) => ({ ...BLANK_TYPE, ...raw }), fromApi: officialType, offline: officialType,
    prepareSave: (d) => (d.name.trim() ? d : 'Type name cannot be empty.')
  });
  const { draft: type, setDraft } = ws;
  const has = (field: TypeList, t: string) => type[field].some(x => x.toLowerCase() === t.toLowerCase());
  const toggle = (field: TypeList, t: string) =>
    setDraft({ ...type, [field]: has(field, t) ? type[field].filter(x => x.toLowerCase() !== t.toLowerCase()) : [...type[field], t] });

  return (
    <HomebrewWorkspace
      title="🔮 Type Forge"
      subtitle="Invent new Pokémon Typings and define their combat matchups, or change an official type for this campaign."
      noun="type"
      ws={ws}
      blankId={BLANK_TYPE.id}
      baseIds={Object.keys(TypeEffectiveness)}
      customSubtitle={(t) => `Weak to ${(t.weak_to || []).length} types`}
      sidebarExtra={<>
            <Card variant="surface" padding="md" elevation={1}>
              <Typography variant="h4" className="mb-4">
                VTT Preview
              </Typography>
              <div className="flex justify-center py-6 bg-black/40 rounded-lg border-2 border-[var(--border-subtle)] shadow-inner">
                <Typography component="span" className="px-6 py-2 rounded-full font-bold uppercase tracking-widest border border-white/20 shadow-[var(--shadow-card)] text-sm bg-[var(--type-color)] text-white drop-shadow-md"
                  style={{ '--type-color': type.color_hex } as React.CSSProperties}>
                  {type.name || 'Type Name'}
                </Typography>
              </div>
              <Typography variant="caption" color="subtle" className="mt-4 text-center block">
                This type will automatically appear in the Bestiary and Move Forge dropdowns once saved.
              </Typography>
            </Card>
            
            <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-hp-med)]" elevation={1}>
               <Typography variant="h4" className="text-[var(--color-hp-med)] flex items-center gap-2 mb-2">
                  <AlertTriangle size={16} />
                  Campaign Scoped
               </Typography>
               <Typography variant="caption" color="subtle" className="block">
                 This custom type is saved exclusively to your current <strong>Campaign Database</strong>. It injects into your local session's math engine, ensuring your homebrew doesn't bleed into other campaigns.
               </Typography>
            </Card>
      </>}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-4">
                Core Identity
              </Typography>
              
              <div className="space-y-4">
                <div>
                  <Typography variant="label" className="mb-1 block">Type Name</Typography>
                  <Input 
                    type="text" 
                    value={type.name}
                    onChange={(e) => setDraft({ ...type, name: e.target.value })}
                    className="capitalize font-bold"
                  />
                </div>
                
                <div>
                  <Typography variant="label" className="mb-1 block">UI Color (Hex)</Typography>
                  <div className="flex gap-2">
                    <input 
                      type="color" 
                      value={type.color_hex}
                      onChange={(e) => setDraft({ ...type, color_hex: e.target.value })}
                      className="w-12 h-12 rounded cursor-pointer bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] p-1 shadow-inner"
                    />
                    <Input 
                      type="text" 
                      value={type.color_hex}
                      onChange={(e) => setDraft({ ...type, color_hex: e.target.value })}
                      className="flex-1 font-mono"
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-1">Status Immunities</Typography>
              <Typography variant="caption" color="subtle" className="mb-3 block">Pokémon of this type can never get these (like Fire can't be burned).</Typography>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map(s => (
                  <Button key={s} variant={has('status_immunities', s) ? 'primary' : 'outline'} aria-pressed={has('status_immunities', s)}
                    onClick={() => toggle('status_immunities', s)} className="capitalize">
                    {s}
                  </Button>
                ))}
              </div>
            </Card>

      </div>
              {/* DEFENSIVE PROFILE */}
              <div className="mb-10">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Shield size={22} className="text-[var(--color-primary)]"/>
                  Defensive Profile
                </Typography>
                <Typography variant="caption" color="subtle" className="mb-6 block text-sm">How does <strong className="text-[var(--text-core)] capitalize">{type.name}</strong> take damage when attacked by other types?</Typography>
                
                <div className="space-y-6">
                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-[var(--color-hp-low)] mb-3 border-b border-[var(--color-hp-low)]/30 pb-2 block">Weak To (Takes 2x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`weak-${t}`} 
                          size="sm"
                          variant={has('weak_to', t) ? 'danger' : 'ghost'} 
                          onClick={() => toggle('weak_to', t)}
                          className={has('weak_to', t) ? '!border-[var(--color-hp-low)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-[var(--color-hp-high)] mb-3 border-b border-[var(--color-hp-high)]/30 pb-2 block">Resists (Takes 0.5x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`resist-${t}`} 
                          size="sm"
                          variant={has('resistant_to', t) ? 'success' : 'ghost'} 
                          onClick={() => toggle('resistant_to', t)}
                          className={has('resistant_to', t) ? '!text-[var(--color-hp-high)] !bg-[var(--color-hp-high)]/20 !border-[var(--color-hp-high)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="mb-3 border-b border-[var(--border-subtle)] pb-2 block">Immune To (Takes 0 Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`immune-${t}`} 
                          size="sm"
                          variant={has('immune_to', t) ? 'action' : 'ghost'} 
                          onClick={() => toggle('immune_to', t)}
                          className={has('immune_to', t) ? '!bg-[var(--text-core)] !text-[var(--bg-surface)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>

              {/* OFFENSIVE PROFILE */}
              <div className="border-t border-[var(--border-subtle)] pt-8">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Zap size={22} className="text-[var(--color-hp-med)]"/>
                  Offensive Profile
                </Typography>
                <Typography variant="caption" color="subtle" className="mb-6 block text-sm">How do <strong className="text-[var(--text-core)] capitalize">{type.name}</strong>-type moves deal damage against other types?</Typography>
                
                <div className="space-y-6">
                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-[var(--color-hp-med)] mb-3 border-b border-[var(--color-hp-med)]/30 pb-2 block">Super Effective Against (Deals 2x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`super-${t}`} 
                          size="sm"
                          variant={has('strong_against', t) ? 'outline' : 'ghost'} 
                          selected={has('strong_against', t)}
                          onClick={() => toggle('strong_against', t)}
                          className={has('strong_against', t) ? '!border-[var(--color-hp-med)] !bg-[var(--color-hp-med)]/20 !text-[var(--color-hp-med)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-orange-400 mb-3 border-b border-orange-900/50 pb-2 block">Not Very Effective Against (Deals 0.5x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`notvery-${t}`} 
                          size="sm"
                          variant={has('weak_against', t) ? 'outline' : 'ghost'} 
                          onClick={() => toggle('weak_against', t)}
                          className={has('weak_against', t) ? '!border-orange-500 !bg-orange-500/20 !text-orange-400' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="mb-3 border-b border-[var(--border-subtle)] pb-2 block">No Effect Against (Deals 0 Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`noeff-${t}`} 
                          size="sm"
                          variant={has('no_effect_against', t) ? 'action' : 'ghost'} 
                          onClick={() => toggle('no_effect_against', t)}
                          className={has('no_effect_against', t) ? '!bg-[var(--text-core)] !text-[var(--bg-surface)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>

    </HomebrewWorkspace>
  );
}
