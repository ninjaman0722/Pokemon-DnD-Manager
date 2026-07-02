const fs = require('fs');
const path = require('path');

const refPath = path.resolve("c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/DOCS/abilities_reference.json");

function findNonBattleAbilities() {
  if (!fs.existsSync(refPath)) {
    console.error("Reference file not found");
    return;
  }
  const refData = JSON.parse(fs.readFileSync(refPath, 'utf8'));
  const nonBattle = [];

  for (const [id, data] of Object.entries(refData)) {
    const desc = (data.desc || '').toLowerCase();
    const shortDesc = (data.shortDesc || '').toLowerCase();

    // Look for phrases indicating no competitive or battle use
    const isNonBattle = 
      desc.includes("no competitive use") || 
      shortDesc.includes("no competitive use") ||
      desc.includes("outside of battle") ||
      shortDesc.includes("outside of battle") ||
      desc.includes("out of battle") ||
      shortDesc.includes("out of battle") ||
      id === 'pickup' ||
      id === 'honey-gather' ||
      id === 'ball-fetch' ||
      id === 'run-away';

    if (isNonBattle) {
      nonBattle.push({
        id,
        name: data.name,
        shortDesc: data.shortDesc,
        desc: data.desc
      });
    }
  }

  console.log(JSON.stringify(nonBattle, null, 2));
}

findNonBattleAbilities();
