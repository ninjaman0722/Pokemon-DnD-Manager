// @ts-nocheck
import React from 'react';
import { Plus, X, Zap, Target, Filter } from 'lucide-react';
import { EVENTS, CONDITIONS, ACTIONS, TARGETS, VARIABLES } from '../../engine/rules/RuleDictionary';
import AutocompleteInput from '../molecules/AutocompleteInput';
import { Select } from '../atoms/Select';
import { Input } from '../atoms/Input';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';

export default function DynamicRuleBuilder({ rules, onChange }) {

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
      case 'select':
        return (
          <Select 
            fullWidth={false}
            value={value || paramDef.options[0]} 
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-auto h-auto py-0 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)]"
          >
            {paramDef.options.map(o => <option key={o} value={o}>{o}</option>)}
          </Select>
        );
      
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
            value={value || paramDef.default || 0}
            slotProps={{
              htmlInput: {
                min: paramDef.min,
                max: paramDef.max,
                className: "p-1.5 text-xs font-mono w-16 bg-[var(--bg-surface)] text-[var(--text-core)] border-none"
              }
            }}
            onChange={(e) => onChangeCallback(parseInt(e.target.value) || 0)}
            className="w-16 border border-[var(--border-subtle)]"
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
                className: "p-1.5 text-xs bg-[var(--bg-surface)] text-[var(--text-core)] w-full sm:min-w-[100px] border-none"
              }
            }}
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-full sm:min-w-[100px] flex-1 border border-[var(--border-subtle)]"
          />
        );
        
      case 'dynamic_string':
        return (
          <div className="flex-1 w-full sm:min-w-[150px]">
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

      case 'type_selector': {
        const types = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
        return (
          <Select 
            fullWidth={false}
            value={value || types[0]} 
            onChange={(e) => onChangeCallback(e.target.value)}
            className="w-auto h-auto py-0 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)]"
          >
            {types.map(t => <option key={t} value={t}>{t}</option>)}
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
      <div className="flex flex-wrap items-center gap-2 ml-2 p-1.5 bg-black/10 rounded border border-[var(--border-subtle)]/40">
        {schemaObj.parameters.map(param => {
          const renderedInput = renderParameterInput(
            param, 
            currentValues ? currentValues[param.id] : '', 
            currentValues,
            (newVal) => onChangeCallback({ ...currentValues, [param.id]: newVal })
          );
          
          if (!renderedInput) return null; // Hide if dependencies aren't met
          
          return (
            <div key={param.id} className="flex items-center gap-1">
              <Typography variant="overline" className="text-[10px] text-[var(--text-subtle)] font-bold">{param.label}</Typography>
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
              onClick={() => removeRule(ruleIdx)} 
              className="absolute top-3 right-3 text-[var(--text-subtle)] hover:text-red-400 bg-[var(--bg-surface)] p-1 rounded-md border border-[var(--border-subtle)] min-w-0 w-8 h-8 flex items-center justify-center"
            >
              <X size={16} />
            </Button>

            {/* 1. EVENT (When) */}
            <div className="flex items-start gap-3 mb-3">
              <div className="bg-blue-900/30 p-1.5 rounded border border-blue-900/50 mt-1">
                <Zap size={14} className="text-blue-400" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <Typography variant="overline" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest">When</Typography>
                  <Select 
                    fullWidth={false}
                    value={rule.event.id}
                    onChange={(e) => updateRule(ruleIdx, 'event', { id: e.target.value, parameters: {} })}
                    className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5 px-2 text-sm font-bold shadow-inner text-[var(--text-core)]"
                  >
                    {EVENTS.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
                  </Select>
                </div>
                {eventSchema && renderParameters(
                  eventSchema, 
                  rule.event.parameters, 
                  (newParams) => updateRule(ruleIdx, 'event', { ...rule.event, parameters: newParams })
                )}
              </div>
            </div>

            {/* 2. CONDITIONS (If) */}
            {rule.conditions.map((cond, condIdx) => {
              const condSchema = CONDITIONS.find(c => c.id === cond.id);
              return (
                <div key={condIdx} className="flex items-start gap-3 mb-3 pl-6 border-l-2 border-[var(--border-subtle)] ml-3">
                  <div className="bg-orange-900/30 p-1.5 rounded border border-orange-900/50 mt-1">
                    <Filter size={14} className="text-orange-400" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Typography variant="overline" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest">{condIdx === 0 ? 'If' : 'And'}</Typography>
                      <Select 
                        fullWidth={false}
                        value={cond.id}
                        onChange={(e) => {
                          const newConds = [...rule.conditions];
                          newConds[condIdx] = { id: e.target.value, parameters: {} };
                          updateRule(ruleIdx, 'conditions', newConds);
                        }}
                        className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5 px-2 text-sm font-bold shadow-inner text-[var(--text-core)]"
                      >
                        {CONDITIONS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </Select>
                      <Button 
                        variant="ghost"
                        onClick={() => {
                          const newConds = rule.conditions.filter((_, i) => i !== condIdx);
                          updateRule(ruleIdx, 'conditions', newConds);
                        }}
                        className="text-[var(--text-subtle)] hover:text-red-400 ml-auto min-w-0 p-1 h-6 w-6 flex items-center justify-center"
                      >
                        <X size={14}/>
                      </Button>
                    </div>
                    {condSchema && renderParameters(
                      condSchema, 
                      cond.parameters, 
                      (newParams) => {
                        const newConds = [...rule.conditions];
                        newConds[condIdx].parameters = newParams;
                        updateRule(ruleIdx, 'conditions', newConds);
                      }
                    )}
                  </div>
                </div>
              );
            })}

            <div className="pl-6 ml-3 mb-4 border-l-2 border-[var(--border-subtle)]">
              <Button 
                variant="outline"
                size="sm"
                onClick={() => updateRule(ruleIdx, 'conditions', [...rule.conditions, { id: CONDITIONS[0].id, parameters: {} }])}
                className="text-[10px] uppercase font-bold tracking-widest text-orange-400 hover:text-orange-300 flex items-center gap-1 bg-orange-900/20 border-orange-900/50 h-[28px] py-1 px-2"
              >
                <Plus size={10} /> Add Condition
              </Button>
            </div>

            {/* 3. ACTIONS (Do) */}
            {rule.actions.map((act, actIdx) => {
              const actSchema = ACTIONS.find(a => a.id === act.id);
              return (
                <div key={actIdx} className="flex items-start gap-3 mb-2">
                  <div className="bg-emerald-900/30 p-1.5 rounded border border-emerald-900/50 mt-1">
                    <Target size={14} className="text-emerald-400" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Typography variant="overline" className="text-xs font-bold text-[var(--text-subtle)] uppercase tracking-widest">{actIdx === 0 ? 'Do' : 'Then'}</Typography>
                      <Select 
                        fullWidth={false}
                        value={act.id}
                        onChange={(e) => {
                          const newActs = [...rule.actions];
                          newActs[actIdx] = { id: e.target.value, parameters: {} };
                          updateRule(ruleIdx, 'actions', newActs);
                        }}
                        className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5 px-2 text-sm font-bold shadow-inner text-[var(--text-core)]"
                      >
                        {ACTIONS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
                      </Select>
                      {actIdx > 0 && (
                        <Button 
                          variant="ghost"
                          onClick={() => {
                            const newActs = rule.actions.filter((_, i) => i !== actIdx);
                            updateRule(ruleIdx, 'actions', newActs);
                          }}
                          className="text-[var(--text-subtle)] hover:text-red-400 ml-auto min-w-0 p-1 h-6 w-6 flex items-center justify-center"
                        >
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
                className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 hover:text-emerald-300 flex items-center gap-1 bg-emerald-900/20 border-emerald-900/50 h-[28px] py-1 px-2"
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