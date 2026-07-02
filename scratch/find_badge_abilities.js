const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'src', 'engine', 'data', 'abilities.ts');
const content = fs.readFileSync(filePath, 'utf8');

// We can evaluate the file or parse it roughly. Since it's a TS file exporting a JS object, 
// let's do a simple regex or dynamic require after translating it.
// Actually, it's just a JSON-like object with some imports, so we can clean it up and parse or regex match.
// Let's use regex to find keys and their rules.

const abilityRegex = /"([^"]+)":\s*\[/g;
let match;
const abilities = [];

// Let's parse the object by finding blocks.
// An easier way is to load the file, compile/strip TS, and import it.
// Let's write a simple TS execution script or just parse with regex.

// Let's read ability by ability. We split by keys at the first level.
const lines = content.split('\n');
let currentAbility = null;
let abilityLines = [];
const badgeAbilities = {};

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const keyMatch = line.match(/^\s*"([^"]+)":\s*\[/);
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
// check last one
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
