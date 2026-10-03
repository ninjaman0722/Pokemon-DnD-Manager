import { getInitiativeScore } from './DamageCalculator';
import { broadcastBattleEvent } from './rules/RuleEvaluator';
import type { CombatantState, RuleExecutionResult } from './rules/RuleEvaluator';

export interface CombatantInitData extends CombatantState {
  id: string;
}

export interface TurnOrderItem {
  id: string;
  initiative: number;
}

export interface SwitchResult {
  combatants: CombatantState[];
  results: RuleExecutionResult[];
}

export class BattleEngine {
  public combatants: CombatantState[];
  public turnOrder: TurnOrderItem[];
  public currentTurnIndex: number;
  public round: number;
  public weather: string;
  public terrain: string;
  public hazards: {
    player: string[];
    opponent: string[];
  };

  constructor(_sessionState?: any) {
    this.combatants = [];
    this.turnOrder = [];
    this.currentTurnIndex = 0;
    this.round = 1;
    this.weather = 'clear';
    this.terrain = 'none';
    this.hazards = {
      player: [],
      opponent: []
    };
  }

  // --- SUB-PHASE 5.1: THE COMBAT LOOP ---

  /**
   * Initializes the battlefield with combatants and rolls their starting initiative.
   */
  public initializeField(playerTeam: CombatantState[], opponentTeam: CombatantState[]): void {
    this.combatants = [
      ...playerTeam.map(p => ({ ...p, side: 'player' as const })),
      ...opponentTeam.map(p => ({ ...p, side: 'opponent' as const }))
    ];
    
    this.turnOrder = this.combatants.map(c => ({
      id: c.id,
      initiative: getInitiativeScore(c, false, { battleEngine: this })
    })).sort((a, b) => b.initiative - a.initiative);

    this.currentTurnIndex = 0;
    this.round = 1;

    // Broadcast 'on_enter_field' event for all initialized combatants
    for (const c of this.combatants) {
      broadcastBattleEvent(this, 'on_enter_field', { attacker: c });
    }
  }

  /**
   * Advances the combat to the next combatant in the turn order.
   * If at the end of the list, it progresses the round.
   */
  public nextTurn(): { currentTurnIndex: number; round: number; activeCombatantId: string; results: RuleExecutionResult[] } {
    const previousActiveId = this.turnOrder[this.currentTurnIndex]?.id;
    const previousActive = this.combatants.find(c => c.id === previousActiveId);
    
    let results: RuleExecutionResult[] = [];
    
    // 1. Broadcast 'on_turn_end' for the leaving combatant
    if (previousActive) {
      const endRes = broadcastBattleEvent(this, 'on_turn_end', { attacker: previousActive });
      results = [...results, ...endRes];
    }

    this.currentTurnIndex++;
    
    // If we reached the end of the turn order, progress the round
    if (this.currentTurnIndex >= this.turnOrder.length) {
      this.currentTurnIndex = 0;
      const roundRes = this.advanceRound();
      results = [...results, ...roundRes];
    }
    
    const activeCombatantId = this.turnOrder[this.currentTurnIndex].id;
    const activeCombatant = this.combatants.find(c => c.id === activeCombatantId);

    // 2. Broadcast 'on_turn_start' for the new active combatant
    if (activeCombatant) {
      const startRes = broadcastBattleEvent(this, 'on_turn_start', { attacker: activeCombatant });
      results = [...results, ...startRes];
    }

    return {
      currentTurnIndex: this.currentTurnIndex,
      round: this.round,
      activeCombatantId,
      results
    };
  }

  /**
   * Fires at the end of a full rotation. 
   * Useful for ticking down weather/terrain duration or processing Poison damage.
   */
  public advanceRound(): RuleExecutionResult[] {
    this.round++;
    
    let results: RuleExecutionResult[] = [];
    
    // Broadcast 'on_turn_end' / 'on_round_end' equivalents to the Rule Engine
    for (const c of this.combatants) {
      // Poison/Burn damage triggers at round end via triggers or statuses
      const roundEndRes = broadcastBattleEvent(this, 'on_turn_end', { attacker: c });
      results = [...results, ...roundEndRes];
    }

    return results;
  }

  /**
   * Processes a combatant switching out.
   * Clears volatile statuses and stat stages.
   */
  public switchCombatant(combatantIdOut: string, combatantIdIn: string): SwitchResult {
    // 1. Find the combatant leaving
    const outIndex = this.combatants.findIndex(c => c.id === combatantIdOut);
    if (outIndex > -1) {
      // Clear stat stages and volatile statuses (like confusion)
      this.combatants[outIndex].stat_stages = { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 };
      if (this.combatants[outIndex].status_conditions) {
        this.combatants[outIndex].status_conditions = this.combatants[outIndex].status_conditions.filter(s => !s.is_volatile);
      }
    }

    // 2. The new combatant enters
    const inCombatant = this.combatants.find(c => c.id === combatantIdIn);
    let results: RuleExecutionResult[] = [];
    
    if (inCombatant) {
      // Apply Entry Hazards
      const side = inCombatant.side || 'player';
      const sideHazards = this.hazards[side] || [];
      
      if (sideHazards.includes('Stealth Rock')) {
        // Rocks do 12.5% max HP flat damage
        const damage = Math.floor(inCombatant.max_hp * 0.125);
        inCombatant.current_hp = Math.max(0, inCombatant.current_hp - damage);
      }
      
      if (sideHazards.includes('Spikes')) {
        // Spikes do 12.5% max HP flat damage
        const damage = Math.floor(inCombatant.max_hp * 0.125);
        inCombatant.current_hp = Math.max(0, inCombatant.current_hp - damage);
      }

      // Broadcast 'on_enter_field' for abilities like Intimidate
      const enterRes = broadcastBattleEvent(this, 'on_enter_field', { attacker: inCombatant });
      results = [...results, ...enterRes];
    }

    return {
      combatants: this.combatants,
      results
    };
  }
}
