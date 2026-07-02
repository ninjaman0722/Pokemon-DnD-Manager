import fs from 'fs';
import path from 'path';

async function fetchLists() {
  const tasksDir = path.join(process.cwd(), 'tasks');
  if (!fs.existsSync(tasksDir)) fs.mkdirSync(tasksDir);

  // Fetch Abilities
  const abilitiesRes = await fetch('https://pokeapi.co/api/v2/ability?limit=1000');
  const abilitiesData = await abilitiesRes.json();
  const abilitiesList = abilitiesData.results.map((r: any) => r.name);
  fs.writeFileSync(path.join(tasksDir, 'abilities_backlog.json'), JSON.stringify(abilitiesList, null, 2));

  // Fetch Items
  const itemsRes = await fetch('https://pokeapi.co/api/v2/item?limit=2000');
  const itemsData = await itemsRes.json();
  const itemsList = itemsData.results.map((r: any) => r.name);
  fs.writeFileSync(path.join(tasksDir, 'items_backlog.json'), JSON.stringify(itemsList, null, 2));

  console.log(`Saved ${abilitiesList.length} abilities and ${itemsList.length} items to tasks/ directory.`);
}

fetchLists().catch(console.error);
