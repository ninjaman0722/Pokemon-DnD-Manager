import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

async function buildReferences() {
  console.log('--- Pokémon D&D Reference Builder ---');
  const tasksDir = path.join(process.cwd(), 'tasks');
  const scratchDir = path.join(process.cwd(), 'scratch');
  if (!fs.existsSync(tasksDir)) fs.mkdirSync(tasksDir);
  if (!fs.existsSync(scratchDir)) fs.mkdirSync(scratchDir);

  // 1. Fetch and Parse Abilities
  console.log('Fetching Showdown abilities text data...');
  const abRes = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/abilities.ts');
  if (!abRes.ok) throw new Error('Failed to fetch Showdown abilities text data');
  let abText = await abRes.text();
  abText = abText.replace(/export const AbilitiesText:[\s\S]*?=\s*\{/, 'export const AbilitiesText = {');
  
  const abTempPath = path.join(scratchDir, 'temp_abilities_ref.ts');
  fs.writeFileSync(abTempPath, abText);
  
  // Use pathToFileURL for absolute Windows path compatibility in ESM import
  const abModule = await import(pathToFileURL(abTempPath).href);
  const abilitiesTextDb = abModule.AbilitiesText;
  fs.unlinkSync(abTempPath);
  console.log(`Successfully parsed ${Object.keys(abilitiesTextDb).length} ability descriptions from Smogon.`);

  // 2. Fetch and Parse Items
  console.log('Fetching Showdown items text data...');
  const itemRes = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/items.ts');
  if (!itemRes.ok) throw new Error('Failed to fetch Showdown items text data');
  let itemText = await itemRes.text();
  itemText = itemText.replace(/export const ItemsText:[\s\S]*?=\s*\{/, 'export const ItemsText = {');
  
  const itemTempPath = path.join(scratchDir, 'temp_items_ref.ts');
  fs.writeFileSync(itemTempPath, itemText);
  
  // Use pathToFileURL for absolute Windows path compatibility in ESM import
  const itemModule = await import(pathToFileURL(itemTempPath).href);
  const itemsTextDb = itemModule.ItemsText;
  fs.unlinkSync(itemTempPath);
  console.log(`Successfully parsed ${Object.keys(itemsTextDb).length} item descriptions from Smogon.`);

  // 3. Load our Backlogs and Implemented lists to build the unified Master References
  const implementedAbilities = ['intimidate', 'stench', 'drizzle', 'speed-boost', 'battle-armor', 'sturdy'];
  const abBacklogPath = path.join(tasksDir, 'abilities_backlog.json');
  const abBacklog: string[] = fs.existsSync(abBacklogPath) ? JSON.parse(fs.readFileSync(abBacklogPath, 'utf8')) : [];
  const totalAbilitiesList = Array.from(new Set([...implementedAbilities, ...abBacklog])).sort();

  const implementedItems = ['leftovers', 'life-orb'];
  const itemBacklogPath = path.join(tasksDir, 'items_backlog.json');
  const itemBacklog: string[] = fs.existsSync(itemBacklogPath) ? JSON.parse(fs.readFileSync(itemBacklogPath, 'utf8')) : [];
  const totalItemsList = Array.from(new Set([...implementedItems, ...itemBacklog])).sort();

  // 4. Compile Abilities Reference
  const abilitiesRef: Record<string, { name: string; desc: string; shortDesc: string }> = {};
  let abFound = 0;
  for (const ab of totalAbilitiesList) {
    const slug = ab.toLowerCase().replace(/[^a-z0-9]/g, '');
    const data = abilitiesTextDb[slug];
    if (data) {
      abilitiesRef[ab] = {
        name: data.name || ab,
        desc: data.desc || data.shortDesc || 'No detailed description available.',
        shortDesc: data.shortDesc || data.desc || 'No short description available.'
      };
      abFound++;
    } else {
      // Fallback
      abilitiesRef[ab] = {
        name: ab.charAt(0).toUpperCase() + ab.slice(1),
        desc: 'No Smogon reference description found.',
        shortDesc: 'No Smogon reference description found.'
      };
    }
  }

  // 5. Compile Items Reference
  const itemsRef: Record<string, { name: string; desc: string; shortDesc: string }> = {};
  let itemsFound = 0;
  for (const item of totalItemsList) {
    const slug = item.toLowerCase().replace(/[^a-z0-9]/g, '');
    const data = itemsTextDb[slug];
    if (data) {
      itemsRef[item] = {
        name: data.name || item,
        desc: data.desc || data.shortDesc || 'No detailed description available.',
        shortDesc: data.shortDesc || data.desc || 'No short description available.'
      };
      itemsFound++;
    } else {
      // Fallback
      itemsRef[item] = {
        name: item.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        desc: 'No Smogon reference description found.',
        shortDesc: 'No Smogon reference description found.'
      };
    }
  }

  // 6. Write References
  fs.writeFileSync(path.join(tasksDir, 'abilities_reference.json'), JSON.stringify(abilitiesRef, null, 2));
  fs.writeFileSync(path.join(tasksDir, 'items_reference.json'), JSON.stringify(itemsRef, null, 2));

  console.log('\n--- Build Complete ---');
  console.log(`Saved master abilities reference for ${totalAbilitiesList.length} items (Smogon matched: ${abFound}/${totalAbilitiesList.length}) to tasks/abilities_reference.json`);
  console.log(`Saved master items reference for ${totalItemsList.length} items (Smogon matched: ${itemsFound}/${totalItemsList.length}) to tasks/items_reference.json`);
}

buildReferences().catch(console.error);
