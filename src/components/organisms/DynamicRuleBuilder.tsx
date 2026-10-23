import { Plus, X } from 'lucide-react';
import { EVENTS, CONDITIONS, ACTIONS, TARGETS, VARIABLES, eventsFor, type RuleOwner } from '../../engine/rules/RuleDictionary';
import AutocompleteInput from '../molecules/AutocompleteInput';
import MultiRefPicker from '../molecules/MultiRefPicker';
import { Select } from '../atoms/Select';
import { Input } from '../atoms/Input';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { useDynamicList } from '../../hooks/useDynamicList';
import { displayName } from '../../utils/slug';
import { Checkbox } from '../atoms/Checkbox';
import { Card } from '../atoms/Card';

interface DynamicRuleBuilderProps {
  rules: any[];
  onChange: (rules: any[]) => void;
  campaignId: string;
  /** whose rules these are: only the events the engine reads for that kind are offered (GAPS B4) */
  owner?: RuleOwner;
}

const ID_ONLY_KINDS = new Set(['move', 'ability', 'item', 'type', 'species']);

export default function DynamicRuleBuilder({ rules, onChange, campaignId, owner }: DynamicRuleBuilderProps) {
  const offeredEvents = eventsFor(owner);

  // Picker options per entity kind: ids, labelled by displayName (IDS_PLAN phase 2)
  const lists: Record<string, string[]> = {
    weather: useDynamicList('weather', campaignId),
    terrain: useDynamicList('terrain', campaignId),
    room: useDynamicList('room', campaignId),
    status: useDynamicList('status', campaignId),
    type: useDynamicList('type', campaignId),
    item: useDynamicList('item', campaignId),
    hazard: useDynamicList('hazard', campaignId),
    side_condition: useDynamicList('side_condition', campaignId),
    ability: useDynamicList('ability', campaignId),
    species: useDynamicList('species', campaignId),
    move: useDynamicList('move', campaignId),
    skill: useDynamicList('skill', campaignId),
    move_category: useDynamicList('move_category', campaignId),
  };
  const typeList = lists.type;
  const getDynamicList = (source?: string) => (source && lists[source]) || [];


  const addRule = () => {
    const newRule = {
      event: { id: offeredEvents[0].id, parameters: {} },
      conditions: [],
      actions: [{ id: ACTIONS[0].id, parameters: {} }]
    };
    onChange([...rules, newRule]);
  };

  const removeRule = (index) => {
    onChange(rules.filter((_, i) => i !== index));
  };

  const updateRule = (ruleIndex, field, value) => {
    const newRules = [...rules];
    newRules[ruleIndex][field] = value;
    onChange(newRules);
  };

  // ----- RENDERERS FOR DYNAMIC PARAMETERS ----- //
  
  const renderParameterInput = (paramDef, value, currentValues, onChangeCallback) => {

    
    // Check dependencies (e.g. only show "Specific Status" input if operator is "Specific Status")
    if (paramDef.depends_on) {
      const { field, value: expectedValue } = paramDef.depends_on;
      if (!currentValues || currentValues[field] !== expectedValue) {
        return null;
      }
    }

    switch (paramDef.type) {
      case 'select': {
        const propertyLabels: Record<string, string> = {
          immunity: 'Immunity',
          survive_fatal_hit: 'Survive Fatal Hit (Sturdy)',
          bypass_abilities: 'Bypass Opponent Abilities (Mold Breaker)',
          suppress_weather: 'Suppress Field Weather (Cloud Nine)',
          wonder_guard_shield: 'Wonder Guard Shield',
          shield_dust_effect: 'Block Secondary Effects (Shield Dust)',
          shadow_tag_trap: 'Trap Opponents (Shadow Tag)',
          suction_cups_anchored: 'Suction Cups (Immune to Phasing)',
          priority_immunity: 'Immunity: Priority Moves (Queenly Majesty)',
          type_change_on_move_use: 'Type Change on Move Use (Libero/Protean)',
          skip_every_other_turn: 'Loaf Around Every Other Turn (Truant)',
          comatose_status_treatment: 'Comatose Status Treatment',
          multi_hit_parental_bond: 'Parental Bond (Hit twice)',
          perish_body_contact_trigger: 'Perish Body (Contact triggers Perish Song)',
          illusion_on_entry: 'Illusion Disguise on Entry',
          type_changes_with_terrain: 'Type Changes with Terrain (Mimicry)',
          copy_ability_on_ally_faint: 'Copy Ability on Ally Faint (Receiver)',
          copy_ally_stat_stages: 'Copy Ally Stat Stages (Costar)',
          apply_aura: 'Apply Damage Aura',
          aura_break: 'Aura Break (Invert/Negate/Scale Field Auras)'
        };
        const normalizeStat = (s: string) => {
          const clean = s.toLowerCase().trim().replace(/_/g, ' ').replace(/-/g, ' ');
          if (clean === 'special attack' || clean === 'sp attack' || clean === 'special atk' || clean === 'sp.atk' || clean === 'spatk') {
            return 'sp. atk';
          }
          if (clean === 'special defense' || clean === 'sp defense' || clean === 'special def' || clean === 'sp.def' || clean === 'spdef') {
            return 'sp. def';
          }
          return clean;
        };
        const valStr = String(value || '');
        const matchedOption = (paramDef.options || []).find(o => {
          return normalizeStat(o) === normalizeStat(valStr);
        });
        const selectedValue = matchedOption || value || (paramDef.options && paramDef.options[0]) || '';
        return (
          <Select 
            fullWidth={false}
            value={selectedValue} 
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-auto"
          >
            {(paramDef.options || []).map(o => {
              const label = propertyLabels[o] || o.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
              return <option key={o} value={o}>{label}</option>;
            })}
          </Select>
        );
      }
      
      case 'target_selector':
        return (
          <Select 
            fullWidth={false}
            value={value || TARGETS[0].id} 
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-auto"
          >
            {TARGETS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        );

      case 'number':
        return (
          <Input 
            fullWidth={false}
            type="number"
            value={value !== undefined ? value : (paramDef.default || 0)}
            slotProps={{
              htmlInput: {
                min: paramDef.min,
                max: paramDef.max,
                step: paramDef.step || 'any',
                className: "tabular-nums"
              }
            }}
            onChange={(e) => onChangeCallback(parseFloat(e.target.value) || 0)}
            className="w-24"
          />
        );

      case 'boolean':
        return (
          <Checkbox
            checked={!!value}
            onChange={(e) => onChangeCallback(e.target.checked)}
          />
        );

      case 'string':
        return (
          <Input 
            fullWidth={false}
            type="text"
            value={value || ''}
            placeholder={paramDef.placeholder || "Value..."}
            slotProps={{
              htmlInput: {
                className: "w-full"
              }
            }}
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-full sm:min-w-[6.25rem] flex-1"
          />
        );
        
      case 'dynamic_string':
        return (
          <div className="flex-1 w-full sm:min-w-[9.375rem]">
            <AutocompleteInput 
              value={value || ''}
              onChange={onChangeCallback}
              onSelect={onChangeCallback}
              placeholder={paramDef.placeholder || "Value or [variable]"}
              sourceList={VARIABLES.map(v => `[${v.id}]`)}
              className="w-full"
            />
          </div>
        );

      case 'ref':
      case 'dynamic_list': {
        // the kind can follow another parameter (extend_field_duration: Field = Side Condition)
        const refKind = paramDef.ref_kind_by?.kinds[currentValues?.[paramDef.ref_kind_by.field]] ?? paramDef.ref_kind;
        const listData = getDynamicList(refKind ?? paramDef.list_source);
        // PokéAPI kinds store only a picked id; engine-named kinds (statuses, fields) also take a typed engine name
        const idsOnly = ID_ONLY_KINDS.has(refKind);
        if (paramDef.multiple) return (
          <div className="flex-1 w-full sm:min-w-[9.375rem]">
            <MultiRefPicker value={value} onChange={onChangeCallback} idsOnly={idsOnly} sourceList={paramDef.all_option ? ['all', ...listData] : listData}
              placeholder={`Add ${displayName(refKind)}...`} />
          </div>
        );
        return (
          <div className="flex-1 w-full sm:min-w-[9.375rem]">
            <AutocompleteInput 
              value={value || ''}
              idsOnly={idsOnly}
              onChange={onChangeCallback}
              onSelect={onChangeCallback}
              placeholder={`Search ${displayName(paramDef.ref_kind ?? paramDef.list_source)}...`}
              sourceList={listData}
              className="w-full"
            />
          </div>
        );
      }

      case 'type_selector': {
        let types = typeList.length > 0 ? typeList : ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
        if (paramDef.id === 'target_aura_type' || paramDef.id === 'move_type') {
          types = ['all', ...types];
        }
        const currentValue = value ? (types.find(t => t.toLowerCase() === value.toLowerCase()) || value) : types[0];
        return (
          <Select 
            fullWidth={false}
            value={currentValue} 
            onChange={(e) => onChangeCallback(e.target.value.toLowerCase())}
            className="w-auto"
          >
            {types.map(t => {
              const label = t.toLowerCase() === 'all' ? 'All' : displayName(t);
              return <option key={t} value={t}>{label}</option>;
            })}
          </Select>
        );
      }

      default:
        return <Typography variant="caption" color="danger">Unknown Type</Typography>;
    }
  };

  const renderParameters = (schemaObj, currentValues, onChangeCallback) => {
    if (!schemaObj.parameters || schemaObj.parameters.length === 0) return null;

    return (
      <div className="flex flex-wrap items-end gap-3 p-3 mt-2 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
        {schemaObj.parameters.map(param => {
          let val = currentValues ? currentValues[param.id] : undefined;
          if (val === undefined && currentValues) {
            if (param.id === 'threshold') {
              val = currentValues.value;
            } else if (param.id === 'value') {
              val = currentValues.value ??
                    currentValues.category_value ??
                    currentValues.weather_value ??
                    currentValues.status_value ??
                    currentValues.flag_value ??
                    currentValues.type_value ??
                    currentValues.item_name ??
                    currentValues.hazard_type ??
                    currentValues.terrain_value ??
                    currentValues.threshold ??
                    currentValues.turns;
            } else if (param.id === 'turns') {
              val = currentValues.value || currentValues.threshold;
            }
          }
          if (val === undefined) {
            val = '';
          }

          const handleParamChange = (newVal) => {
            const updated = { ...currentValues, [param.id]: newVal };
            if (param.id === 'value') {
              delete updated.category_value;
              delete updated.weather_value;
              delete updated.status_value;
              delete updated.flag_value;
              delete updated.type_value;
              delete updated.item_name;
              delete updated.hazard_type;
              delete updated.terrain_value;
              delete updated.threshold;
              delete updated.turns;
            } else if (param.id === 'threshold') {
              delete updated.value;
            } else if (param.id === 'turns') {
              delete updated.value;
              delete updated.threshold;
            }
            onChangeCallback(updated);
          };

          const renderedInput = renderParameterInput(
            param, 
            val, 
            currentValues,
            handleParamChange
          );
          
          if (!renderedInput) return null; // Hide if dependencies aren't met
          
          return (
            <div key={param.id} className="flex flex-col items-start gap-1 min-w-[5rem] max-w-full">
              <Typography component="span" className="text-meta font-medium text-[var(--text-subtle)] [overflow-wrap:anywhere]">{param.label}</Typography>
              {renderedInput}
            </div>
          );
        })}
      </div>
    );
  };

  /** One step of a rule: a fixed-width label column (When / If / And / Do / Then), the picker, an optional remove. */
  const stepLabel = (text: string) => (
    <Typography component="span" className="sm:w-12 shrink-0 sm:pt-3 text-label uppercase text-[var(--text-subtle)]">{text}</Typography>
  );
  const removeButton = (label: string, onClick: () => void) => (
    <Button aria-label={label} title={label} variant="ghost" onClick={onClick}
      className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]">
      <X size={16} />
    </Button>
  );
  const addButton = (label: string, onClick: () => void) => (
    <Button variant="ghost" size="sm" onClick={onClick} className="gap-1.5">
      <Plus size={14} /> {label}
    </Button>
  );

  return (
    <div className="space-y-4">
      {rules.map((rule, ruleIdx) => {
        const eventSchema = EVENTS.find(e => e.id === rule.event.id);

        return (
          <Card key={ruleIdx} variant="panel" padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2 -mt-1">
              <Typography component="h3" className="text-card text-[var(--text-core)]">Rule {ruleIdx + 1}</Typography>
              {removeButton('Remove rule block', () => removeRule(ruleIdx))}
            </div>

            {/* 1. EVENT (When) */}
            <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
              {stepLabel('When')}
              <div className="flex-1 min-w-0">
                <div className="max-w-md">
                  <AutocompleteInput
                    value={eventSchema ? eventSchema.label : rule.event.id}
                    sourceList={offeredEvents.map(e => e.label)}
                    placeholder="Search for an event..."
                    onChange={() => {}}
                    onSelect={(selectedLabel) => {
                      const foundEvent = EVENTS.find(e => e.label === selectedLabel);
                      updateRule(ruleIdx, 'event', { id: foundEvent ? foundEvent.id : selectedLabel, parameters: {} });
                    }}
                    className="w-full cursor-pointer"
                  />
                </div>
                {eventSchema && renderParameters(
                  eventSchema,
                  rule.event.parameters,
                  (newParams) => updateRule(ruleIdx, 'event', { ...rule.event, parameters: newParams })
                )}
                <label className="flex items-center gap-1 mt-1 w-fit cursor-pointer">
                  <Checkbox
                    checked={!!rule.once}
                    onChange={(e) => updateRule(ruleIdx, 'once', e.target.checked || undefined)}
                    inputProps={{ 'aria-label': 'Once per battle' }}
                  />
                  <Typography component="span" className="text-body text-[var(--text-core)]">Once per battle</Typography>
                </label>
              </div>
            </div>

            {/* 2. CONDITIONS (If) */}
            {(() => {
              // Group conditions by their group ID
              const groupedConditions: Record<number, Array<{ cond: any; originalIdx: number }>> = {};
              const groupKeys: number[] = [];
              rule.conditions.forEach((cond, idx) => {
                const g = cond.group || 0;
                if (!groupedConditions[g]) {
                  groupedConditions[g] = [];
                  if (!groupKeys.includes(g)) groupKeys.push(g);
                }
                groupedConditions[g].push({ cond, originalIdx: idx });
              });
              groupKeys.sort((a, b) => a - b);
              const maxGroup = groupKeys.length > 0 ? Math.max(...groupKeys) : 0;

              return (
                <div className="space-y-2">
                  {groupKeys.map((groupId, gIndex) => (
                    <div key={groupId}>
                      {gIndex > 0 && (
                        <div className="flex items-center gap-2 my-3">
                          <div className="h-px bg-[var(--border-subtle)] flex-1"></div>
                          <Typography component="span" className="text-label uppercase text-[var(--text-subtle)] px-2">Or</Typography>
                          <div className="h-px bg-[var(--border-subtle)] flex-1"></div>
                        </div>
                      )}

                      <div className="space-y-3">
                        {groupedConditions[groupId].map((item, itemIdx) => {
                          const { cond, originalIdx } = item;
                          const condSchema = CONDITIONS.find(c => c.id === cond.id);
                          return (
                            <div key={originalIdx} className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
                              {stepLabel(gIndex === 0 && itemIdx === 0 ? 'If' : itemIdx === 0 ? 'Or if' : 'And')}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1">
                                  <div className="flex-1 max-w-md">
                                    <AutocompleteInput
                                      value={condSchema ? condSchema.label : cond.id}
                                      sourceList={CONDITIONS.map(c => c.label)}
                                      placeholder="Search for a condition..."
                                      onChange={() => {}}
                                      onSelect={(selectedLabel) => {
                                        const foundCond = CONDITIONS.find(c => c.label === selectedLabel);
                                        const newConds = [...rule.conditions];
                                        newConds[originalIdx] = { id: foundCond ? foundCond.id : selectedLabel, parameters: {}, group: groupId };
                                        updateRule(ruleIdx, 'conditions', newConds);
                                      }}
                                      className="w-full cursor-pointer"
                                    />
                                  </div>
                                  {removeButton('Remove condition', () => {
                                    const newConds = rule.conditions.filter((_, i) => i !== originalIdx);
                                    updateRule(ruleIdx, 'conditions', newConds);
                                  })}
                                </div>
                                {condSchema && renderParameters(
                                  condSchema,
                                  cond.parameters,
                                  (newParams) => {
                                    const newConds = [...rule.conditions];
                                    newConds[originalIdx].parameters = newParams;
                                    updateRule(ruleIdx, 'conditions', newConds);
                                  }
                                )}
                              </div>
                            </div>
                          );
                        })}
                        <div className="sm:pl-14">
                          {addButton('Add AND condition', () => updateRule(ruleIdx, 'conditions', [...rule.conditions, { id: CONDITIONS[0].id, parameters: {}, group: groupId }]))}
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="sm:pl-14">
                    {addButton(groupKeys.length ? 'Add OR group' : 'Add condition', () => updateRule(ruleIdx, 'conditions', [...rule.conditions, { id: CONDITIONS[0].id, parameters: {}, group: maxGroup + 1 }]))}
                  </div>
                </div>
              );
            })()}

            {/* 3. ACTIONS (Do) */}
            <div className="space-y-3">
              {rule.actions.map((act, actIdx) => {
                const actSchema = ACTIONS.find(a => a.id === act.id);
                return (
                  <div key={actIdx} className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
                    {stepLabel(actIdx === 0 ? 'Do' : 'Then')}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <div className="flex-1 max-w-md">
                          <AutocompleteInput
                            value={actSchema ? actSchema.label : act.id}
                            sourceList={ACTIONS.map(a => a.label)}
                            placeholder="Search for an action..."
                            onChange={() => {}} // Autocomplete handles internal state
                            onSelect={(selectedLabel) => {
                              const foundAct = ACTIONS.find(a => a.label === selectedLabel);
                              const newActs = [...rule.actions];
                              newActs[actIdx] = { id: foundAct ? foundAct.id : selectedLabel, parameters: {} };
                              updateRule(ruleIdx, 'actions', newActs);
                            }}
                            className="w-full cursor-pointer"
                          />
                        </div>
                        {actIdx > 0 && removeButton('Remove action', () => {
                          const newActs = rule.actions.filter((_, i) => i !== actIdx);
                          updateRule(ruleIdx, 'actions', newActs);
                        })}
                      </div>
                      {actSchema && renderParameters(
                        actSchema,
                        act.parameters,
                        (newParams) => {
                          const newActs = [...rule.actions];
                          newActs[actIdx].parameters = newParams;
                          updateRule(ruleIdx, 'actions', newActs);
                        }
                      )}
                    </div>
                  </div>
                );
              })}
              <div className="sm:pl-14">
                {addButton('Add action', () => updateRule(ruleIdx, 'actions', [...rule.actions, { id: ACTIONS[0].id, parameters: {} }]))}
              </div>
            </div>
          </Card>
        );
      })}

      <Card variant="dashed" padding="none">
        <Button
          variant="ghost"
          fullWidth
          onClick={addRule}
          className="min-h-14 gap-2 font-semibold"
        >
          <Plus size={18} /> Create New Rule Block
        </Button>
      </Card>
    </div>
  );
}
