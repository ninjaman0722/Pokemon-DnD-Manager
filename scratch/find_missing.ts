import fs from 'fs';
import path from 'path';

function findMissing() {
  const tasksDir = path.join(process.cwd(), 'tasks');
  
  const abPath = path.join(tasksDir, 'abilities_reference.json');
  const itemPath = path.join(tasksDir, 'items_reference.json');

  const missingAbilities: string[] = [];
  const missingItems: string[] = [];

  if (fs.existsSync(abPath)) {
    const abRef = JSON.parse(fs.readFileSync(abPath, 'utf8'));
    for (const [key, val] of Object.entries(abRef)) {
      if ((val as any).desc.includes('No Smogon reference description found.')) {
        missingAbilities.push(key);
      }
    }
  }

  if (fs.existsSync(itemPath)) {
    const itemRef = JSON.parse(fs.readFileSync(itemPath, 'utf8'));
    for (const [key, val] of Object.entries(itemRef)) {
      if ((val as any).desc.includes('No Smogon reference description found.')) {
        missingItems.push(key);
      }
    }
  }

  console.log('--- MISSING ABILITIES ---');
  console.log(JSON.stringify(missingAbilities, null, 2));

  console.log('\n--- MISSING ITEMS ---');
  console.log(JSON.stringify(missingItems, null, 2));
}

findMissing();
