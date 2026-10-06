import { Plus, X, Zap, Target, Filter } from 'lucide-react';
import { EVENTS, CONDITIONS, ACTIONS, TARGETS, VARIABLES } from '../../engine/rules/RuleDictionary';
import AutocompleteInput from '../molecules/AutocompleteInput';
import { Select } from '../atoms/Select';
import { Input } from '../atoms/Input';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { useDynamicList } from '../../hooks/useDynamicList';
import { Checkbox } from '../atoms/Checkbox';

interface DynamicRuleBuilderProps {
  rules: any[];
  onChange: (rules: any[]) => void;
  campaignId: string;
}

export default function DynamicRuleBuilder({ rules, onChange, campaignId }: DynamicRuleBuilderProps) {

  // Retrieve data-driven lists dynamically using our unified hook
  const weatherList = useDynamicList('weather', campaignId);
  const statusList = useDynamicList('status', campaignId);
  const typeList = useDynamicList('type', campaignId);
  const itemList = useDynamicList('item', campaignId);
  const hazardList = useDynamicList('hazard', campaignId);
  const moveCategoryList = useDynamicList('move_category', campaignId);
  const terrainList = useDynamicList('terrain', campaignId);

  const getDynamicList = (source) => {
    switch (source) {
      case 'weather':
        return weatherList;
      case 'status':
        return statusList;
      case 'type':
        return typeList;
      case 'item':
        return itemList;
      case 'hazard':
        return hazardList;
      case 'move_category':
        return moveCategoryList;
      case 'terrain':
        return terrainList;
      default:
        return [];
    }
  };

  const addRule = () => {
    const newRule = {
      event: { id: EVENTS[0].id, parameters: {} },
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
          friend_guard_active: 'Friend Guard (Reduce ally damage)',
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
            className="w-auto h-auto py-0 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)]"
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
            className="w-auto h-auto py-0 bg-purple-900/50 border border-purple-800 text-purple-200 text-xs font-bold"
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
                className: "p-1.5 text-xs font-mono min-w-[3.75rem] w-auto max-w-[6.25rem] bg-[var(--bg-surface)] text-[var(--text-core)] border-none"
              }
            }}
            onChange={(e) => onChangeCallback(parseFloat(e.target.value) || 0)}
            className="min-w-[3.75rem] max-w-[6.25rem] border border-[var(--border-subtle)]"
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
                className: "p-1.5 text-xs bg-[var(--bg-surface)] text-[var(--text-core)] w-full sm:min-w-[6.25rem] border-none"
              }
            }}
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-full sm:min-w-[6.25rem] flex-1 border border-[var(--border-subtle)]"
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
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded py-1 px-2 text-[var(--text-core)] text-xs"
            />
          </div>
        );

      case 'dynamic_list': {
        const listData = getDynamicList(paramDef.list_source);
        return (
          <div className="flex-1 w-full sm:min-w-[9.375rem]">
            <AutocompleteInput 
              value={value || ''}
              onChange={onChangeCallback}
              onSelect={onChangeCallback}
              placeholder={`Search ${paramDef.list_source}...`}
              sourceList={listData}
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded py-1 px-2 text-[var(--text-core)] text-xs"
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
            className="w-auto h-auto py-0 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)]"
          >
            {types.map(t => {
              const label = t.toLowerCase() === 'all' ? 'All' : t;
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
      <div className="flex flex-wrap items-center gap-3 ml-2 p-2 bg-black/10 rounded-xl border border-[var(--border-subtle)]/40 mt-1">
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
            <div key={param.id} className="flex flex-col gap-1 min-w-[5rem]">
              <Typography variant="label" className="text-[10px] text-[var(--text-subtle)] font-bold uppercase tracking-wider">{param.label}</Typography>
              {renderedInput}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {rules.map((rule, ruleIdx) => {
        // Find schemas
        const eventSchema = EVENTS.find(e => e.id === rule.event.id);

        return (
          <div key={ruleIdx} className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-xl p-4 relative shadow-lg">
            <Button 
              variant="ghost"
              title="Remove Rule Block"
              onClick={() => removeRule(ruleIdx)} 
              className="absolute top-3 right-3 text-[var(--text-subtle)] hover:text-[var(--color-danger)] bg-[var(--bg-surface)] p-1 rounded-md border border-[var(--border-subtle)] min-w-0 w-8 h-8 flex items-center justify-center"
            >
              <X size={16} />
            </Button>

            {/* 1. EVENT (When) */}
            <div className="flex items-start gap-3 mb-3">
              <div className="bg-[var(--color-primary)]/30 p-1.5 rounded border border-[var(--color-primary)]/50 mt-1">
                <Zap size={14} className="text-[var(--color-primary)]" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Typography variant="label" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest">When</Typography>
                  <div className="flex-1 w-full max-w-sm">
                    <AutocompleteInput 
                      value={eventSchema ? eventSchema.label : rule.event.id}
                      sourceList={EVENTS.map(e => e.label)}
                      placeholder="Search for an event..."
                      onChange={() => {}} 
                      onSelect={(selectedLabel) => {
                        const foundEvent = EVENTS.find(e => e.label === selectedLabel);
                        updateRule(ruleIdx, 'event', { id: foundEvent ? foundEvent.id : selectedLabel, parameters: {} });
                      }}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5 px-3 rounded-lg text-sm font-bold shadow-inner text-[var(--text-core)]"
                    />
                  </div>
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
                  <Typography variant="label" className="text-xs text-[var(--text-subtle)]">Once per battle</Typography>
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
                <div className="mb-4">
                  {groupKeys.map((groupId, gIndex) => (
                    <div key={groupId} className="mb-2">
                      {gIndex > 0 && (
                        <div className="flex items-center gap-2 my-3 pl-3">
                          <div className="h-px bg-[var(--border-subtle)] flex-1"></div>
                          <Typography variant="label" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest px-2">OR</Typography>
                          <div className="h-px bg-[var(--border-subtle)] flex-1"></div>
                        </div>
                      )}
                      
                      <div className="pl-3 border-l-2 border-[var(--border-subtle)] ml-3">
                        {groupedConditions[groupId].map((item, itemIdx) => {
                          const { cond, originalIdx } = item;
                          const condSchema = CONDITIONS.find(c => c.id === cond.id);
                          return (
                            <div key={originalIdx} className="flex items-start gap-3 mb-3">
                              <div className="bg-orange-900/30 p-1.5 rounded border border-orange-900/50 mt-1">
                                <Filter size={14} className="text-orange-400" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <Typography variant="label" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest">
                                    {gIndex === 0 && itemIdx === 0 ? 'If' : itemIdx === 0 ? 'Or If' : 'And'}
                                  </Typography>
                                  <div className="flex-1 w-full max-w-sm">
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
                                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5 px-3 rounded-lg text-sm font-bold shadow-inner text-[var(--text-core)]"
                                    />
                                  </div>
                                  <Button variant="ghost"
                                    onClick={() => {
                                      const newConds = rule.conditions.filter((_, i) => i !== originalIdx);
                                      updateRule(ruleIdx, 'conditions', newConds);
                                    }}
                                    className="text-[var(--text-subtle)] hover:text-[var(--color-danger)] ml-auto min-w-0 p-1 h-6 w-6 flex items-center justify-center p-3">
                                    <X size={14}/>
                                  </Button>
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
                        <div className="mt-2 mb-1">
                          <Button 
                            variant="outline"
                            size="sm"
                            onClick={() => updateRule(ruleIdx, 'conditions', [...rule.conditions, { id: CONDITIONS[0].id, parameters: {}, group: groupId }])}
                            className="text-[10px] uppercase font-bold tracking-widest text-orange-400 hover:text-orange-300 flex items-center gap-1 bg-orange-900/20 border-orange-900/50 h-[28px] py-1 px-2"
                          >
                            <Plus size={10} /> Add AND Condition
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="pl-6 ml-3 mt-4">
                    <Button 
                      variant="outline"
                      size="sm"
                      onClick={() => updateRule(ruleIdx, 'conditions', [...rule.conditions, { id: CONDITIONS[0].id, parameters: {}, group: maxGroup + 1 }])}
                      className="text-[10px] uppercase font-bold tracking-widest text-[var(--text-subtle)] hover:text-white flex items-center gap-1 bg-[var(--bg-surface)] border-[var(--border-subtle)] h-[28px] py-1 px-2"
                    >
                      <Plus size={10} /> Add OR Group
                    </Button>
                  </div>
                </div>
              );
            })()}

            {/* 3. ACTIONS (Do) */}
            {rule.actions.map((act, actIdx) => {
              const actSchema = ACTIONS.find(a => a.id === act.id);
              return (
                <div key={actIdx} className="flex items-start gap-3 mb-2">
                  <div className="bg-[var(--color-success)]/30 p-1.5 rounded border border-[var(--color-success)]/50 mt-1">
                    <Target size={14} className="text-[var(--color-success)]" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Typography variant="label" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest">{actIdx === 0 ? 'Do' : 'Then'}</Typography>
                      <div className="flex-1 w-full max-w-sm">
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
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5 px-3 rounded-lg text-sm font-bold shadow-inner text-[var(--text-core)]"
                        />
                      </div>
                      {actIdx > 0 && (
                        <Button variant="ghost"
                          onClick={() => {
                            const newActs = rule.actions.filter((_, i) => i !== actIdx);
                            updateRule(ruleIdx, 'actions', newActs);
                          }}
                          className="text-[var(--text-subtle)] hover:text-[var(--color-danger)] ml-auto min-w-0 p-1 h-6 w-6 flex items-center justify-center p-3">
                          <X size={14}/>
                        </Button>
                      )}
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

            <div className="pl-12 mt-2">
              <Button 
                variant="outline"
                size="sm"
                onClick={() => updateRule(ruleIdx, 'actions', [...rule.actions, { id: ACTIONS[0].id, parameters: {} }])}
                className="text-[10px] uppercase font-bold tracking-widest text-[var(--color-success)] hover:text-[var(--color-success)] flex items-center gap-1 bg-[var(--color-success)]/20 border-[var(--color-success)]/50 h-[28px] py-1 px-2"
              >
                <Plus size={10} /> Add Action
              </Button>
            </div>

          </div>
        );
      })}

      <Button 
        variant="outline"
        fullWidth
        onClick={addRule}
        className="border-2 border-dashed border-[var(--border-subtle)] text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:border-[var(--color-primary)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] rounded-xl p-4 flex items-center justify-center gap-2 font-bold transition-all min-h-[3.25rem]"
      >
        <Plus size={20} /> Create New Rule Block
      </Button>

    </div>
  );
}