import fs from 'fs';
import path from 'path';

function categorizeMoves() {
  const refPath = path.join(process.cwd(), 'DOCS', 'moves_reference.json');
  if (!fs.existsSync(refPath)) {
    console.error('moves_reference.json not found!');
    return;
  }

  const movesDb = JSON.parse(fs.readFileSync(refPath, 'utf8'));

  const categorizations: Record<string, string[]> = {
    'Multi-Hit': [],
    'Two-Turn Charge': [],
    'Recharge': [],
    'OHKO': [],
    'Fixed Damage': [],
    'Stat/Modifier Swap': [],
    'Protect Variants': [],
    'Entry Hazards': [],
    'Substitute': [],
    'Baton Pass / Shed Tail': [],
    'Roost': [],
    'Room Effects': [],
    'Self-Destruct / HP Sacrifice': [],
    'Pivoting (Self-Switch)': [],
    'Type Changing': [],
    'Stockpile Mechanics': [],
    'Delayed Healing / Pain Split': [],
    'Destiny Bond / Grudge / Spite': [],
    'Damage Mirror / Counter': [],
    'Hazard Clearing': [],
    'Ability Modification': [],
    'Phazing (Forced Switch)': [],
    'Leech & Trap': [],
    'Uncategorized / Other': []
  };

  const moveKeys = Object.keys(movesDb);
  console.log(`Analyzing ${moveKeys.length} curated moves...`);

  for (const moveKey of moveKeys) {
    const data = movesDb[moveKey];
    const desc = (data.desc || '').toLowerCase();
    const shortDesc = (data.shortDesc || '').toLowerCase();
    const name = moveKey.toLowerCase();

    let matched = false;

    // We categorize moves using high-precision checks
    // 1. Phazing (Forced switch)
    if (name === 'roar' || name === 'whirlwind' || name === 'circle-throw' || name === 'dragon-tail') {
      categorizations['Phazing (Forced Switch)'].push(moveKey);
      matched = true;
    }
    // 2. Room/Field effects
    else if (name === 'trick-room' || name === 'magic-room' || name === 'wonder-room' || name === 'gravity') {
      categorizations['Room Effects'].push(moveKey);
      matched = true;
    }
    // 3. Pivoting
    else if (name === 'u-turn' || name === 'volt-switch' || name === 'flip-turn' || name === 'parting-shot' || name === 'teleport' || name === 'chilly-reception') {
      categorizations['Pivoting (Self-Switch)'].push(moveKey);
      matched = true;
    }
    // 4. Roost
    else if (name === 'roost') {
      categorizations['Roost'].push(moveKey);
      matched = true;
    }
    // 5. Substitute
    else if (name === 'substitute') {
      categorizations['Substitute'].push(moveKey);
      matched = true;
    }
    // 6. Baton Pass / Shed Tail
    else if (name === 'baton-pass' || name === 'shed-tail') {
      categorizations['Baton Pass / Shed Tail'].push(moveKey);
      matched = true;
    }
    // 7. OHKO
    else if (name === 'fissure' || name === 'guillotine' || name === 'horn-drill' || name === 'sheer-cold') {
      categorizations['OHKO'].push(moveKey);
      matched = true;
    }
    // 8. Recharge
    else if (name === 'hyper-beam' || name === 'giga-impact' || name === 'blast-burn' || name === 'frenzy-plant' || name === 'hydro-cannon' || name === 'rock-wrecker' || name === 'roar-of-time' || name === 'prismatic-laser' || name === 'meteor-assault' || name === 'eternabeam') {
      categorizations['Recharge'].push(moveKey);
      matched = true;
    }
    // 9. Two-turn Charge
    else if (name === 'solar-beam' || name === 'solar-blade' || name === 'meteor-beam' || name === 'electro-shot' || name === 'razor-wind' || name === 'skull-bash' || name === 'sky-attack' || name === 'freeze-shock' || name === 'ice-burn' || name === 'fly' || name === 'dig' || name === 'bounce' || name === 'dive' || name === 'shadow-force' || name === 'phantom-force' || name === 'geomancy' || name === 'sky-drop') {
      categorizations['Two-Turn Charge'].push(moveKey);
      matched = true;
    }
    // 10. Stockpile
    else if (name === 'stockpile' || name === 'swallow' || name === 'spit-up') {
      categorizations['Stockpile Mechanics'].push(moveKey);
      matched = true;
    }
    // 11. Self-Destruct / Exploding
    else if (name === 'self-destruct' || name === 'explosion' || name === 'misty-explosion' || name === 'final-gambit' || name === 'mind-blown' || name === 'steel-beam' || name === 'memento') {
      categorizations['Self-Destruct / HP Sacrifice'].push(moveKey);
      matched = true;
    }
    // 12. Destiny Bond / Grudge / Spite
    else if (name === 'destiny-bond' || name === 'grudge' || name === 'spite') {
      categorizations['Destiny Bond / Grudge / Spite'].push(moveKey);
      matched = true;
    }
    // 13. Type Changing
    else if (name === 'soak' || name === 'conversion' || name === 'conversion-2' || name === 'reflect-type' || name === 'burn-up' || name === 'double-shock') {
      categorizations['Type Changing'].push(moveKey);
      matched = true;
    }
    // 14. Fixed Damage
    else if (name === 'dragon-rage' || name === 'sonic-boom' || name === 'seismic-toss' || name === 'night-shade' || name === 'psywave' || name === 'super-fang' || name === 'ruination' || name === 'natures-madness' || name === 'endeavor') {
      categorizations['Fixed Damage'].push(moveKey);
      matched = true;
    }
    // 15. Damage Mirror / Counter
    else if (name === 'counter' || name === 'mirror-coat' || name === 'metal-burst' || name === 'bide') {
      categorizations['Damage Mirror / Counter'].push(moveKey);
      matched = true;
    }
    // 16. Hazard Clearing
    else if (name === 'rapid-spin' || name === 'mortal-spin' || name === 'defog' || name === 'tidy-up') {
      categorizations['Hazard Clearing'].push(moveKey);
      matched = true;
    }
    // 17. Ability Modification
    else if (name === 'role-play' || name === 'entrainment' || name === 'simple-beam' || name === 'worry-seed' || name === 'skill-swap' || name === 'gastro-acid' || name === 'core-enforcer') {
      categorizations['Ability Modification'].push(moveKey);
      matched = true;
    }

    if (!matched) {
      // Check regex patterns for remaining items
      if (/hits\s+\d+-\d+\s+times/i.test(desc) || /hits\s+\d+\s+times/i.test(desc) || /twice/i.test(desc) || /triple/i.test(desc) || /double-hit/i.test(name) || /surging-strikes/i.test(name) || /population-bomb/i.test(name) || /twin-beam/i.test(name)) {
        // Exclude protect variants that contain "twice"
        if (name === 'protect' || name === 'detect' || name === 'baneful-bunker' || name === 'spiky-shield' || name === 'kings-shield' || name === 'burning-bulwark' || name === 'silk-trap' || name === 'obstruct') {
          categorizations['Protect Variants'].push(moveKey);
        } else {
          categorizations['Multi-Hit'].push(moveKey);
        }
      } else if (/protect/i.test(name) || /detect/i.test(name) || /baneful-bunker/i.test(name) || /spiky-shield/i.test(name) || /kings-shield/i.test(name) || /burning-bulwark/i.test(name) || /silk-trap/i.test(name) || /obstruct/i.test(name) || /mat-block/i.test(name) || /quick-guard/i.test(name) || /wide-guard/i.test(name) || /crafty-shield/i.test(name) || /max-guard/i.test(name)) {
        categorizations['Protect Variants'].push(moveKey);
      } else if (/spikes/i.test(name) || /stealth-rock/i.test(name) || /sticky-web/i.test(name) || /toxic-spikes/i.test(name) || name === 'ceaseless-edge' || name === 'stone-axe') {
        categorizations['Entry Hazards'].push(moveKey);
      } else if (/swaps/i.test(desc) || name === 'power-trick' || name === 'power-shift') {
        categorizations['Stat/Modifier Swap'].push(moveKey);
      } else if (/pain split/i.test(desc) || /wish/i.test(name) || /revival-blessing/i.test(name) || name === 'rest' || name === 'sleep-talk' || name === 'snore') {
        categorizations['Delayed Healing / Pain Split'].push(moveKey);
      } else if (/leech seed/i.test(desc) || /aqua ring/i.test(name) || /perish song/i.test(desc) || /mean look/i.test(name) || /block/i.test(name) || /spider-web/i.test(name) || /trapped/i.test(desc) || /prevents the target from switching/i.test(desc)) {
        categorizations['Leech & Trap'].push(moveKey);
      } else if (/substitute/i.test(desc)) {
        categorizations['Substitute'].push(moveKey);
      } else {
        categorizations['Uncategorized / Other'].push(moveKey);
      }
    }
  }

  // Write a summary report
  const reportPath = path.join(process.cwd(), 'scratch', 'categorized_moves_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(categorizations, null, 2));

  console.log('\n--- Detailed Archetype Distribution Summary ---');
  for (const [catName, moves] of Object.entries(categorizations)) {
    console.log(`- ${catName}: ${moves.length} moves`);
  }
  console.log(`\nDetailed report written to: ${reportPath}`);
}

categorizeMoves();
