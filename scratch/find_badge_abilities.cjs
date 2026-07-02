const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'src', 'engine', 'data', 'abilities.ts');
const content = fs.readFileSync(filePath, 'utf8');

const lines = content.split('\n');
let currentAbility = null;
let abilityLines = [];
const badgeAbilities = {};

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const keyMatch = line.match(/^  "([^"]+)":\s*\[/); // exactly 2 spaces, then key
  if (keyMatch) {
    if (currentAbility) {
      const block = abilityLines.join('\n');
      if (block.includes('display_badge')) {
        badgeAbilities[currentAbility] = block;
      }
    }
    currentAbility = keyMatch[1];
    abilityLines = [line];
  } else {
    if (currentAbility) {
      abilityLines.push(line);
    }
  }
}
if (currentAbility) {
  const block = abilityLines.join('\n');
  if (block.includes('display_badge')) {
    badgeAbilities[currentAbility] = block;
  }
}

console.log('Abilities using display_badge:');
for (const ab of Object.keys(badgeAbilities)) {
  console.log(`- ${ab}`);
}
console.log(`Total count: ${Object.keys(badgeAbilities).length}`);
