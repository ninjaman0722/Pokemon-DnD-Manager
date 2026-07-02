import fs from 'fs';
import path from 'path';

function cleanBacklogs() {
  console.log('--- Cleaning Backlogs & References ---');
  const tasksDir = path.join(process.cwd(), 'tasks');
  
  const abBacklogPath = path.join(tasksDir, 'abilities_backlog.json');
  const itemBacklogPath = path.join(tasksDir, 'items_backlog.json');
  const abRefPath = path.join(tasksDir, 'abilities_reference.json');
  const itemRefPath = path.join(tasksDir, 'items_reference.json');

  if (!fs.existsSync(abBacklogPath) || !fs.existsSync(itemBacklogPath) || !fs.existsSync(abRefPath) || !fs.existsSync(itemRefPath)) {
    console.error('Master backlogs or references files are missing!');
    return;
  }

  // Load files
  const abBacklog: string[] = JSON.parse(fs.readFileSync(abBacklogPath, 'utf8'));
  const itemBacklog: string[] = JSON.parse(fs.readFileSync(itemBacklogPath, 'utf8'));
  const abRef = JSON.parse(fs.readFileSync(abRefPath, 'utf8'));
  const itemRef = JSON.parse(fs.readFileSync(itemRefPath, 'utf8'));

  // 1. Identify missing keys in references
  const missingAbilities: string[] = [];
  const missingItems: string[] = [];

  for (const [key, val] of Object.entries(abRef)) {
    if ((val as any).desc.includes('No Smogon reference description found.')) {
      missingAbilities.push(key);
    }
  }

  for (const [key, val] of Object.entries(itemRef)) {
    if ((val as any).desc.includes('No Smogon reference description found.')) {
      missingItems.push(key);
    }
  }

  console.log(`Identified ${missingAbilities.length} spin-off/non-combat abilities to remove.`);
  console.log(`Identified ${missingItems.length} trainer consumables/non-combat items to remove.`);

  // 2. Clean Backlogs
  const cleanAbBacklog = abBacklog.filter(ab => !missingAbilities.includes(ab));
  const cleanItemBacklog = itemBacklog.filter(item => !missingItems.includes(item));

  // 3. Clean References
  const cleanAbRef = { ...abRef };
  for (const ab of missingAbilities) {
    delete cleanAbRef[ab];
  }

  const cleanItemRef = { ...itemRef };
  for (const item of missingItems) {
    delete cleanItemRef[item];
  }

  // 4. Save clean files
  fs.writeFileSync(abBacklogPath, JSON.stringify(cleanAbBacklog, null, 2));
  fs.writeFileSync(itemBacklogPath, JSON.stringify(cleanItemBacklog, null, 2));
  fs.writeFileSync(abRefPath, JSON.stringify(cleanAbRef, null, 2));
  fs.writeFileSync(itemRefPath, JSON.stringify(cleanItemRef, null, 2));

  console.log('\n--- Clean Complete ---');
  console.log(`Abilities Backlog: Reduced from ${abBacklog.length} to ${cleanAbBacklog.length} (Removed ${abBacklog.length - cleanAbBacklog.length} spin-offs)`);
  console.log(`Items Backlog: Reduced from ${itemBacklog.length} to ${cleanItemBacklog.length} (Removed ${itemBacklog.length - cleanItemBacklog.length} consumables)`);
  console.log(`Abilities Reference: Cleaned to ${Object.keys(cleanAbRef).length} items`);
  console.log(`Items Reference: Cleaned to ${Object.keys(cleanItemRef).length} items`);
}

cleanBacklogs();
