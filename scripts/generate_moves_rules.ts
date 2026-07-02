import fs from 'fs';
import path from 'path';

function generateMovesRules() {
  console.log('=== Pokémon D&D Move Rules Generator ===');

  const docsDir = path.join(process.cwd(), 'DOCS');
  const refPath = path.join(docsDir, 'moves_reference.json');
  
  if (!fs.existsSync(refPath)) {
    console.error('moves_reference.json not found! Please run curate_moves.ts first.');
    return;
  }

  const movesDb = JSON.parse(fs.readFileSync(refPath, 'utf8'));

  const mechanics: Record<string, any[]> = {};

  // 1. Core Manual Overrides for highly complex moves
  mechanics['flamethrower'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "apply_status", parameters: { target: "target", status_name: "Burned", chance: 10 } }
      ]
    }
  ];

  mechanics['protect'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] is protecting itself!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Protected" } }
      ]
    }
  ];

  mechanics['detect'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] is protecting itself!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Protected" } }
      ]
    }
  ];

  mechanics['spiky-shield'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] protected itself with Spiky Shield!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Spiky Shield Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Spiky Shield Protected" } }
      ]
    }
  ];

  mechanics['baneful-bunker'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] protected itself with Baneful Bunker!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Baneful Bunker Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Baneful Bunker Protected" } }
      ]
    }
  ];

  mechanics['kings-shield'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] protected itself with King's Shield!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "King's Shield Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "King's Shield Protected" } }
      ]
    }
  ];

  mechanics['burning-bulwark'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] protected itself with Burning Bulwark!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Burning Bulwark Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Burning Bulwark Protected" } }
      ]
    }
  ];

  mechanics['silk-trap'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] protected itself with Silk Trap!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Silk Trap Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Silk Trap Protected" } }
      ]
    }
  ];

  mechanics['obstruct'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] protected itself with Obstruct!" } },
        { id: "apply_status", parameters: { target: "self", status_name: "Obstruct Protected", chance: 100 } },
        { id: "protect_move", parameters: { protection_type: "Obstruct Protected" } }
      ]
    }
  ];

  mechanics['substitute'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "display_badge", parameters: { text: "[name] set up a Substitute!" } },
        { id: "substitute_move", parameters: { hp_cost_percent: 25 } }
      ]
    }
  ];

  mechanics['roost'] = [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [
        { id: "heal", parameters: { target: "self", amount: "50%" } },
        { id: "display_badge", parameters: { text: "[name] roosted on the ground!" } }
      ]
    }
  ];

  // Semi-invulnerable bypass moves
  const flyingBypasses = ['hurricane', 'twister', 'gust', 'smack-down', 'thunder', 'thousand-arrows'];
  for (const mv of flyingBypasses) {
    mechanics[mv] = mechanics[mv] || [];
    mechanics[mv].push({
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [{ id: "bypass_semi_invulnerability", parameters: { bypasses: "flying" } }]
    });
  }

  const undergroundBypasses = ['earthquake', 'magnitude', 'fissure'];
  for (const mv of undergroundBypasses) {
    mechanics[mv] = mechanics[mv] || [];
    mechanics[mv].push({
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [{ id: "bypass_semi_invulnerability", parameters: { bypasses: "underground" } }]
    });
  }

  const underwaterBypasses = ['surf', 'whirlpool'];
  for (const mv of underwaterBypasses) {
    mechanics[mv] = mechanics[mv] || [];
    mechanics[mv].push({
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [{ id: "bypass_semi_invulnerability", parameters: { bypasses: "underwater" } }]
    });
  }

  // Protect bypass moves
  const protectBypasses = ['feint', 'hyperspace-hole', 'hyperspace-fury', 'phantom-force', 'shadow-force'];
  for (const mv of protectBypasses) {
    mechanics[mv] = mechanics[mv] || [];
    mechanics[mv].push({
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [],
      actions: [{ id: "bypass_protection", parameters: {} }]
    });
  }

  const statNames = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];

  let autoCount = 0;

  const manualOnly = ['flamethrower', 'protect', 'detect', 'spiky-shield', 'baneful-bunker', 'kings-shield', 'burning-bulwark', 'silk-trap', 'obstruct', 'substitute', 'roost'];

  for (const [slug, data] of Object.entries(movesDb)) {
    if (manualOnly.includes(slug)) continue;

    const moveData = data as any;
    const desc = (moveData.desc || '').toLowerCase();
    const shortDesc = (moveData.shortDesc || '').toLowerCase();
    const fullText = `${desc} ${shortDesc}`;

    const rules: any[] = [];

    // Parse stat stage modifications on hit (self/target)
    const selfBoostRegex = /raises the user's ([a-z\s-]+) by (\d+) stage/i;
    const selfBoostMatch = fullText.match(selfBoostRegex);
    if (selfBoostMatch) {
      const statMatch = selfBoostMatch[1].trim().replace(/\s+/g, '-');
      const stages = parseInt(selfBoostMatch[2], 10);
      const matchedStat = statNames.find(s => s === statMatch || s.replace('-', '') === statMatch.replace('-', ''));
      if (matchedStat) {
        rules.push({
          event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
          conditions: [],
          actions: [
            { id: "modify_stat", parameters: { target: "self", stat: matchedStat, stages: stages } }
          ]
        });
      }
    }

    const targetDropRegex = /lowers the target's ([a-z\s-]+) by (\d+) stage/i;
    const targetDropMatch = fullText.match(targetDropRegex);
    if (targetDropMatch) {
      const statMatch = targetDropMatch[1].trim().replace(/\s+/g, '-');
      const stages = parseInt(targetDropMatch[2], 10);
      const matchedStat = statNames.find(s => s === statMatch || s.replace('-', '') === statMatch.replace('-', ''));
      if (matchedStat) {
        rules.push({
          event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
          conditions: [],
          actions: [
            { id: "modify_stat", parameters: { target: "target", stat: matchedStat, stages: -stages } }
          ]
        });
      }
    }

    // Parse status conditions
    const burnRegex = /(\d+)%\s+chance to burn/i;
    const burnMatch = fullText.match(burnRegex);
    if (burnMatch) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "apply_status", parameters: { target: "target", status_name: "Burned", chance: parseInt(burnMatch[1], 10) } }
        ]
      });
    }

    const poisonRegex = /(\d+)%\s+chance to poison/i;
    const poisonMatch = fullText.match(poisonRegex);
    if (poisonMatch) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "apply_status", parameters: { target: "target", status_name: "Poisoned", chance: parseInt(poisonMatch[1], 10) } }
        ]
      });
    }

    const paraRegex = /(\d+)%\s+chance to paralyze/i;
    const paraMatch = fullText.match(paraRegex);
    if (paraMatch) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "apply_status", parameters: { target: "target", status_name: "Paralyzed", chance: parseInt(paraMatch[1], 10) } }
        ]
      });
    }

    // Recoil parser
    if (fullText.includes('recoil') || fullText.includes('damages the user')) {
      let recoilFraction = "1/3";
      if (fullText.includes("1/4")) recoilFraction = "1/4";
      if (fullText.includes("1/2")) recoilFraction = "1/2";
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "recoil_damage", parameters: { target: "self", fraction: recoilFraction } }
        ]
      });
    }

    // --- Complex Archetype Rule Tagging ---
    
    // 1. Multi-Hit Moves
    const multiHitMatch = fullText.match(/hits\s+(\d+)-(\d+)\s+times/i);
    const multiHitFixedMatch = fullText.match(/hits\s+(\d+)\s+times/i);
    const multiHitTwiceMatch = fullText.match(/hits\s+twice/i) || fullText.match(/attacks\s+twice/i);
    if (multiHitMatch) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "multi_hit_move", parameters: { min_hits: parseInt(multiHitMatch[1], 10), max_hits: parseInt(multiHitMatch[2], 10) } }
        ]
      });
    } else if (multiHitFixedMatch) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "multi_hit_move", parameters: { min_hits: parseInt(multiHitFixedMatch[1], 10), max_hits: parseInt(multiHitFixedMatch[1], 10) } }
        ]
      });
    } else if (multiHitTwiceMatch) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "multi_hit_move", parameters: { min_hits: 2, max_hits: 2 } }
        ]
      });
    }

    // 2. Two-Turn Charging Moves
    const isCharging = fullText.includes('charges on the first turn') || fullText.includes('charge on the first turn') || fullText.includes('requires a turn to charge') || fullText.includes('disappears on the first turn');
    if (isCharging) {
      let semiInvulnerable: string | null = null;
      if (['fly', 'bounce'].includes(slug)) semiInvulnerable = 'flying';
      else if (slug === 'dig') semiInvulnerable = 'underground';
      else if (slug === 'dive') semiInvulnerable = 'underwater';
      else if (['shadow-force', 'phantom-force'].includes(slug)) semiInvulnerable = 'phantom';

      let chargeStatBoost: string | null = null;
      if (slug === 'meteor-beam') chargeStatBoost = 'special-attack';
      else if (slug === 'skull-bash') chargeStatBoost = 'defense';
      else if (slug === 'geomancy') chargeStatBoost = 'geomancy_special';

      let chargeMessage = 'is preparing an attack!';
      if (slug === 'solar-beam' || slug === 'solar-blade') chargeMessage = 'is absorbing light!';
      else if (slug === 'fly') chargeMessage = 'flew up high!';
      else if (slug === 'bounce') chargeMessage = 'sprang up!';
      else if (slug === 'dig') chargeMessage = 'burrowed underground!';
      else if (slug === 'dive') chargeMessage = 'hid underwater!';
      else if (slug === 'shadow-force' || slug === 'phantom-force') chargeMessage = 'vanished instantly!';
      else if (slug === 'sky-attack') chargeMessage = 'became cloaked in a harsh light!';
      else if (slug === 'razor-wind') chargeMessage = 'whipped up a whirlwind!';
      else if (slug === 'skull-bash') chargeMessage = 'tucked in its head!';
      else if (slug === 'meteor-beam') chargeMessage = 'is overflowing with space power!';
      else if (slug === 'freeze-shock') chargeMessage = 'became cloaked in freezing light!';
      else if (slug === 'ice-burn') chargeMessage = 'became cloaked in freezing air!';
      else if (slug === 'geomancy') chargeMessage = 'is absorbing power!';
      else if (slug === 'electro-shot') chargeMessage = 'is absorbing energy!';

      let bypassWeather: string | null = null;
      if (slug === 'solar-beam' || slug === 'solar-blade') bypassWeather = 'sun';
      else if (slug === 'electro-shot') bypassWeather = 'rain';

      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "charge_move", parameters: { charge_turns: 1, semi_invulnerable: semiInvulnerable, stat_boost: chargeStatBoost, charge_message: chargeMessage, bypass_weather: bypassWeather } }
        ]
      });
    }

    // Self-Destruct Moves (causes user to faint)
    const isSelfDestruct = fullText.includes('user faints') || fullText.includes('causes the user to faint') || ['self-destruct', 'explosion', 'misty-explosion', 'final-gambit'].includes(slug);
    if (isSelfDestruct) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "self_destruct_move", parameters: {} }
        ]
      });
    }

    // Half HP Recoil Moves (Mind Blown, Steel Beam)
    const isHalfHpRecoil = ['mind-blown', 'steel-beam'].includes(slug) || fullText.includes('half of its own maximum hp');
    if (isHalfHpRecoil) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "recoil_half_hp_move", parameters: {} }
        ]
      });
    }

    // 3. Recharging Moves
    const isRecharge = fullText.includes('must recharge') || fullText.includes('recharge on the next turn') || fullText.includes('recharges on the next turn');
    if (isRecharge) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "recharge_move", parameters: {} }
        ]
      });
    }

    // 4. One-Hit KO (OHKO) Moves
    const isOHKO = fullText.includes('one-hit ko') || fullText.includes('ohkos') || ['fissure', 'guillotine', 'horn-drill', 'sheer-cold'].includes(slug);
    if (isOHKO) {
      let nonIceAccuracy: number | null = null;
      let targetImmunityType: string | null = null;
      if (slug === 'sheer-cold') {
        nonIceAccuracy = 20;
        targetImmunityType = 'ice';
      }
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "ohko_move", parameters: { base_accuracy: 30, non_ice_accuracy: nonIceAccuracy, target_immunity_type: targetImmunityType } }
        ]
      });
    }

    // Protection bypass tagging
    const isBypassProtect = ['feint', 'hyperspace-hole', 'hyperspace-fury', 'phantom-force', 'shadow-force'].includes(slug);
    if (isBypassProtect) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "bypass_protection", parameters: {} }
        ]
      });
    }

    // Semi-invulnerable bypass tagging
    let bypassesSemiInvul: string | null = null;
    if (['hurricane', 'twister', 'gust', 'smack-down', 'thunder', 'thousand-arrows'].includes(slug)) {
      bypassesSemiInvul = 'flying';
    } else if (['earthquake', 'magnitude', 'fissure'].includes(slug)) {
      bypassesSemiInvul = 'underground';
    } else if (['surf', 'whirlpool'].includes(slug)) {
      bypassesSemiInvul = 'underwater';
    }

    if (bypassesSemiInvul) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "bypass_semi_invulnerability", parameters: { bypasses: bypassesSemiInvul } }
        ]
      });
    }

    // 5. Fixed Damage Moves
    let fixedDamageType: string | null = null;
    let fixedDamageValue: number | null = null;
    if (slug === 'dragon-rage') {
      fixedDamageType = 'flat';
      fixedDamageValue = 40;
    } else if (slug === 'sonic-boom') {
      fixedDamageType = 'flat';
      fixedDamageValue = 20;
    } else if (slug === 'seismic-toss' || slug === 'night-shade') {
      fixedDamageType = 'level_scaled';
    } else if (slug === 'super-fang' || slug === 'ruination' || slug === 'natures-madness') {
      fixedDamageType = 'half_target_hp';
    } else if (slug === 'endeavor') {
      fixedDamageType = 'match_hp';
    } else if (slug === 'psywave') {
      fixedDamageType = 'psywave';
    } else if (slug === 'final-gambit') {
      fixedDamageType = 'user_hp';
    }

    if (fixedDamageType) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "fixed_damage_move", parameters: { damage_type: fixedDamageType, value: fixedDamageValue } }
        ]
      });
    }

    // 6. Stat & Modifier Swaps
    let swapType: string | null = null;
    if (slug === 'power-trick') swapType = 'attack_defense';
    else if (slug === 'power-shift') swapType = 'power_shift';
    else if (slug === 'speed-swap') swapType = 'speed';
    else if (slug === 'power-swap') swapType = 'attack_special_attack_stages';
    else if (slug === 'guard-swap') swapType = 'defense_special_defense_stages';
    else if (slug === 'heart-swap') swapType = 'all_stages';

    if (swapType) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "swap_stats_move", parameters: { swap_type: swapType } }
        ]
      });
    }

    // 7. Protect + Contact Punishment (Handled in manual setup, but tag auto-protect if matches)
    let protectionType: string | null = null;
    if (slug === 'protect' || slug === 'detect') protectionType = 'Protected';
    else if (slug === 'spiky-shield') protectionType = 'Spiky Shield Protected';
    else if (slug === 'baneful-bunker') protectionType = 'Baneful Bunker Protected';
    else if (slug === 'kings-shield') protectionType = 'King\'s Shield Protected';
    else if (slug === 'silk-trap') protectionType = 'Silk Trap Protected';
    else if (slug === 'obstruct') protectionType = 'Obstruct Protected';
    else if (slug === 'burning-bulwark') protectionType = 'Burning Bulwark Protected';

    if (protectionType) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "protect_move", parameters: { protection_type: protectionType } }
        ]
      });
    }

    // 8. Attack + Hazard Setting
    let hazardType: string | null = null;
    if (slug === 'ceaseless-edge') hazardType = 'Spikes';
    else if (slug === 'stone-axe') hazardType = 'Stealth Rock';
    else if (slug === 'sticky-web') hazardType = 'Sticky Web';
    else if (slug === 'toxic-spikes') hazardType = 'Toxic Spikes';
    else if (fullText.includes('stealth rock')) hazardType = 'Stealth Rock';
    else if (fullText.includes('scatter spikes') || (slug.includes('spikes') && !slug.includes('spike-'))) hazardType = 'Spikes';

    if (hazardType) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "scatter_hazard_move", parameters: { hazard: hazardType } }
        ]
      });
    }

    // 9. Pivoting (Self-Switch) Moves
    let pivotType: string | null = null;
    if (['u-turn', 'volt-switch', 'flip-turn', 'parting-shot', 'teleport'].includes(slug)) {
      pivotType = 'standard';
    } else if (slug === 'baton-pass') {
      pivotType = 'baton-pass';
    } else if (slug === 'shed-tail') {
      pivotType = 'shed-tail';
    }

    if (pivotType) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "pivot_move", parameters: { pivot_type: pivotType } }
        ]
      });
    }

    // 10. Phazing (Forced Switch)
    const isPhaze = ['circle-throw', 'dragon-tail', 'roar', 'whirlwind'].includes(slug) || fullText.includes('forces the target to switch');
    if (isPhaze) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "phaze_move", parameters: {} }
        ]
      });
    }

    // 11. Destiny Bond / Grudge
    let bondType: string | null = null;
    if (slug === 'destiny-bond') bondType = 'destiny-bond';
    else if (slug === 'grudge') bondType = 'grudge';

    if (bondType) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "destiny_bond_move", parameters: { bond_type: bondType } }
        ]
      });
    }

    // 12. Substitute
    let subHpCost: number | null = null;
    if (slug === 'substitute') {
      subHpCost = 25;
    } else if (slug === 'shed-tail') {
      subHpCost = 50;
    }

    if (subHpCost && slug !== 'substitute') { // 'substitute' is manually defined
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: [
          { id: "substitute_move", parameters: { hp_cost_percent: subHpCost } }
        ]
      });
    }

    // If no rules were created, we write a fallback trigger
    if (rules.length === 0) {
      rules.push({
        event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
        conditions: [],
        actions: []
      });
    } else {
      autoCount++;
    }

    if (mechanics[slug]) {
      mechanics[slug].push(...rules);
    } else {
      mechanics[slug] = rules;
    }
  }

  // Overwrite src/engine/data/MoveMechanics.ts
  const outPath = path.join(process.cwd(), 'src', 'engine', 'data', 'MoveMechanics.ts');
  const fileContent = `import type { Rule } from '../RuleInterpreter';

export const MoveMechanics: Record<string, Rule[]> = ${JSON.stringify(mechanics, null, 2)};
`;

  fs.writeFileSync(outPath, fileContent, 'utf8');
  console.log(`Successfully generated rules for ${Object.keys(mechanics).length} moves (${autoCount} with auto-parsed modifications) in src/engine/data/MoveMechanics.ts!`);
}

generateMovesRules();
