const fs = require('fs');
const path = require('path');

const refPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/DOCS/abilities_reference.json");
const abPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/data/abilities.ts");
const propPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/AbilityProperties.ts");
const dmgPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts");
const trPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/TurnResolver.ts");
const previewPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/TurnPreviewCalculator.ts");

function runAudit() {
  console.log("=== POKEMON DND ABILITIES AUDIT ===");

  // 1. Load abilities reference
  if (!fs.existsSync(refPath)) {
    console.error("Reference file not found at " + refPath);
    return;
  }
  const refData = JSON.parse(fs.readFileSync(refPath, 'utf8'));
  const refKeys = Object.keys(refData).map(k => k.toLowerCase());
  console.log(`Total reference abilities in standard: ${refKeys.length}`);

  // 2. Load and parse abilities.ts
  if (!fs.existsSync(abPath)) {
    console.error("abilities.ts not found at " + abPath);
    return;
  }
  const abContent = fs.readFileSync(abPath, 'utf8');
  // Dynamic load by converting TS to temporary JS
  const jsContent = abContent
    .replace(/import\s+type\s+[^;]+;/g, '')
    .replace(/export\s+const\s+AbilityMechanics\s*:\s*Record<[^>]+>\s*=/g, 'const AbilityMechanics =')
    .concat('\nmodule.exports = { AbilityMechanics };');

  let AbilityMechanics = {};
  try {
    // Write temporary file or evaluate
    const tempFile = path.resolve(__dirname, 'temp_abilities.cjs');
    fs.writeFileSync(tempFile, jsContent, 'utf8');
    AbilityMechanics = require(tempFile).AbilityMechanics;
    fs.unlinkSync(tempFile);
  } catch (e) {
    console.error("Failed to parse abilities.ts dynamically:", e);
    return;
  }

  const abKeys = Object.keys(AbilityMechanics).map(k => k.toLowerCase());
  console.log(`Total declared abilities in abilities.ts: ${abKeys.length}`);

  // 3. Inspect abilities in abilities.ts for placeholder / display_badge status
  const badgeOnlyAbilities = [];
  const functionalAbilities = [];
  const mixedAbilities = [];
  const emptyAbilities = [];

  for (const [key, rules] of Object.entries(AbilityMechanics)) {
    const kLower = key.toLowerCase();
    if (!rules || rules.length === 0) {
      emptyAbilities.push(kLower);
      continue;
    }

    let hasBadge = false;
    let hasOtherAction = false;

    for (const rule of rules) {
      for (const action of rule.actions || []) {
        if (action.id === 'display_badge') {
          hasBadge = true;
        } else {
          hasOtherAction = true;
        }
      }
    }

    if (hasBadge && !hasOtherAction) {
      badgeOnlyAbilities.push(kLower);
    } else if (hasOtherAction && !hasBadge) {
      functionalAbilities.push(kLower);
    } else if (hasBadge && hasOtherAction) {
      mixedAbilities.push(kLower);
    } else {
      emptyAbilities.push(kLower);
    }
  }

  console.log(`- Fully Functional (No Badge): ${functionalAbilities.length}`);
  console.log(`- Badge Only (Placeholders): ${badgeOnlyAbilities.length}`);
  console.log(`- Mixed (Badge + Functional): ${mixedAbilities.length}`);
  console.log(`- Empty/No Actions: ${emptyAbilities.length}`);

  // 4. Find missing abilities from standard
  const missingAbilities = refKeys.filter(k => !abKeys.includes(k));
  console.log(`- Missing entirely from abilities.ts: ${missingAbilities.length}`);

  // 5. Scan codebase for hardcoded abilities
  const filesToScan = [
    { name: 'AbilityProperties.ts', path: propPath },
    { name: 'DamageCalculator.ts', path: dmgPath },
    { name: 'TurnResolver.ts', path: trPath },
    { name: 'TurnPreviewCalculator.ts', path: previewPath }
  ];

  const hardcodedReferences = {};
  
  // Create regex pattern to scan for any reference ability keys
  // Let's also look for general hardcoded patterns: e.g. === '...' or hasAbility('...')
  filesToScan.forEach(f => {
    if (!fs.existsSync(f.path)) return;
    const content = fs.readFileSync(f.path, 'utf8');
    const lines = content.split('\n');
    hardcodedReferences[f.name] = [];

    lines.forEach((line, idx) => {
      // Find matches for reference ability IDs or standard string literals in comparisons
      refKeys.forEach(abilityId => {
        // Look for exact string matches in quotes (e.g. 'adaptability', "adaptability", etc.)
        const regex = new RegExp(`['"\`]${abilityId}['"\`]`, 'i');
        if (regex.test(line)) {
          hardcodedReferences[f.name].push({
            lineNumber: idx + 1,
            lineContent: line.trim(),
            abilityId: abilityId,
            context: 'Literal comparison or reference'
          });
        }
      });

      // Also search for general patterns where ability_id is hardcoded
      if (line.includes('ability_id') && (line.includes('===') || line.includes('includes') || line.includes('=='))) {
        // If not already matched by specific abilityId
        const alreadyMatched = hardcodedReferences[f.name].some(r => r.lineNumber === idx + 1);
        if (!alreadyMatched) {
          hardcodedReferences[f.name].push({
            lineNumber: idx + 1,
            lineContent: line.trim(),
            abilityId: 'general_hardcode',
            context: 'Checking ability_id directly'
          });
        }
      }
    });
  });

  // Compile final results
  const report = {
    summary: {
      totalStandardAbilities: refKeys.length,
      totalImplementedInFile: abKeys.length,
      missingFromImplemented: missingAbilities.length,
      badgeOnlyPlaceholders: badgeOnlyAbilities.length,
      fullyFunctional: functionalAbilities.length,
      mixedBadgeAndFunctional: mixedAbilities.length,
      emptyAbilities: emptyAbilities.length
    },
    badgeOnlyList: badgeOnlyAbilities.map(k => ({ id: k, name: refData[k]?.name || k })),
    mixedList: mixedAbilities.map(k => ({ id: k, name: refData[k]?.name || k })),
    emptyList: emptyAbilities.map(k => ({ id: k, name: refData[k]?.name || k })),
    missingList: missingAbilities.map(k => ({ id: k, name: refData[k]?.name || k })),
    hardcodedRefs: hardcodedReferences
  };

  // Write the report as a JSON file in the scratch folder for records
  const outputPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/scratch/audit_report.json");
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\nAudit completed successfully! Report written to ${outputPath}`);
}

runAudit();
