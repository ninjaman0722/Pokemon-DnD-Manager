import fs from 'fs';
import path from 'path';

async function curateItemsDynamically() {
  console.log('Starting dynamic combat item curation from PokéAPI...');
  const dynamicItems = new Set<string>();

  // 1. Fetch holdable attributes (items that can be held by Pokémon)
  const holdableAttrs = ['holdable', 'holdable-passive', 'holdable-active'];
  for (const attr of holdableAttrs) {
    try {
      const res = await fetch(`https://pokeapi.co/api/v2/item-attribute/${attr}`);
      if (res.ok) {
        const data = await res.json();
        data.items.forEach((i: any) => dynamicItems.add(i.name));
        console.log(`- Loaded ${data.items.length} items from attribute: '${attr}'`);
      }
    } catch (e) {
      console.error(`Failed to fetch attribute ${attr}:`, e);
    }
  }

  // 2. Fetch combat-relevant pockets (medicine, berries, battle, pokeballs)
  const pockets = ['medicine', 'berries', 'battle', 'pokeballs'];
  for (const pocket of pockets) {
    try {
      const res = await fetch(`https://pokeapi.co/api/v2/item-pocket/${pocket}`);
      if (res.ok) {
        const data = await res.json();
        for (const cat of data.categories) {
          const catRes = await fetch(cat.url);
          if (catRes.ok) {
            const catData = await catRes.json();
            catData.items.forEach((i: any) => dynamicItems.add(i.name));
            console.log(`  - Loaded ${catData.items.length} items from pocket '${pocket}' -> category '${cat.name}'`);
          }
        }
      }
    } catch (e) {
      console.error(`Failed to fetch pocket ${pocket}:`, e);
    }
  }

  // 3. Convert to sorted array
  let itemsList = Array.from(dynamicItems).sort();
  console.log(`Total dynamic combat items fetched from PokéAPI: ${itemsList.length}`);

  // 4. Exclude already implemented items to keep backlog clean and synchronized
  const implementedItems = ['leftovers', 'life-orb'];
  itemsList = itemsList.filter(item => !implementedItems.includes(item));

  // 5. Save back to backlog
  const tasksDir = path.join(process.cwd(), 'tasks');
  if (!fs.existsSync(tasksDir)) fs.mkdirSync(tasksDir);
  const backlogPath = path.join(tasksDir, 'items_backlog.json');

  fs.writeFileSync(backlogPath, JSON.stringify(itemsList, null, 2));
  console.log(`\nSuccessfully curated and saved ${itemsList.length} items to tasks/items_backlog.json!`);
  console.log(`(Filtered out ${implementedItems.length} already implemented item(s): ${implementedItems.join(', ')})`);
}

curateItemsDynamically().catch(console.error);
