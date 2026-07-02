const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'src', 'engine', 'data', 'abilities.ts');
const content = fs.readFileSync(filePath, 'utf8');

const lines = content.split('\n');
let currentAbility = null;
let abilityLines = [];
const onlyBadgeAbilities = {};

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const keyMatch = line.match(/^  "([^"]+)":\s*\[/);
  if (keyMatch) {
    if (currentAbility) {
      const block = abilityLines.join('\n');
      // Parse the JSON array block safely
      try {
        const jsonBlock = JSON.parse('{' + block.substring(block.indexOf('[')) + '}');
        // Wait, the block is:
        // "ability-name": [
        //   ...
        // ]
        // so block.substring(block.indexOf('[')) is the array itself.
        // Let's parse the array by wrapping it or cleaning it up.
      } catch(e) {}
      
      // Let's do it by scanning lines. We only look for "id" inside actions blocks.
      // An actions block starts with "actions": [ and ends with ]
      let insideActions = false;
      const actionIds = [];
      const linesInBlock = block.split('\n');
      for (const bLine of linesInBlock) {
        if (bLine.includes('"actions": [')) {
          insideActions = true;
        } else if (insideActions && bLine.trim() === ']') {
          // Wait, this could end a different block. But in formatting:
          // "actions": [
          //   {
          //     "id": "display_badge",
          //     "parameters": {}
          //   }
          // ]
          // The actions array end is on a line with ] or ], or }
        }
        if (insideActions) {
          const match = bLine.match(/"id":\s*"([^"]+)"/);
          if (match) {
            actionIds.push(match[1]);
          }
        }
        if (insideActions && bLine.includes(']')) {
          // We can check if it's the end of actions. But actually, we can just check if any action id is not display_badge.
          // Since event ID is in "event": { "id": "..." }, we can just make sure we ignore "id" when "event" is on the line or preceding it.
        }
      }
      
      // Let's use a simpler and extremely robust method:
      // Strip out the event: { "id": "..." } lines before extracting IDs.
      const cleanedBlock = block.replace(/"event":\s*\{\s*"id":\s*"[^"]+"\s*(,\s*"parameters":\s*\{[^}]*\})?\s*\}/g, '');
      const actionIdsCleaned = [...cleanedBlock.matchAll(/"id":\s*"([^"]+)"/g)].map(m => m[1]);
      
      const nonDisplayBadgeActions = actionIdsCleaned.filter(id => id !== 'display_badge');
      if (actionIdsCleaned.includes('display_badge') && nonDisplayBadgeActions.length === 0) {
        onlyBadgeAbilities[currentAbility] = block;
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
  const cleanedBlock = block.replace(/"event":\s*\{\s*"id":\s*"[^"]+"\s*(,\s*"parameters":\s*\{[^}]*\})?\s*\}/g, '');
  const actionIdsCleaned = [...cleanedBlock.matchAll(/"id":\s*"([^"]+)"/g)].map(m => m[1]);
  const nonDisplayBadgeActions = actionIdsCleaned.filter(id => id !== 'display_badge');
  if (actionIdsCleaned.includes('display_badge') && nonDisplayBadgeActions.length === 0) {
    onlyBadgeAbilities[currentAbility] = block;
  }
}

console.log('Abilities that ONLY use display_badge (no other actions):');
for (const ab of Object.keys(onlyBadgeAbilities)) {
  console.log(`- ${ab}`);
}
console.log(`Total count: ${Object.keys(onlyBadgeAbilities).length}`);
