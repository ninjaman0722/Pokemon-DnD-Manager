import fs from 'fs';
import path from 'path';

function removeCompleted() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log('Usage: npx tsx scripts/remove_from_backlog.ts <type: ability|item> <name1> <name2> ...');
    return;
  }

  const type = args[0].toLowerCase();
  const namesToRemove = args.slice(1).map(n => n.toLowerCase().trim());

  if (type !== 'ability' && type !== 'item') {
    console.error('First argument must be either "ability" or "item".');
    return;
  }

  const docsDir = path.join(process.cwd(), 'DOCS');
  const tasksDir = path.join(process.cwd(), 'tasks');
  const filename = type === 'ability' ? 'abilities_backlog.json' : 'items_backlog.json';
  let filePath = path.join(docsDir, filename);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(tasksDir, filename);
  }

  if (!fs.existsSync(filePath)) {
    console.error(`${filename} not found!`);
    return;
  }

  const backlog: string[] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const originalLength = backlog.length;

  const updatedBacklog = backlog.filter(item => !namesToRemove.includes(item.toLowerCase()));
  const removedCount = originalLength - updatedBacklog.length;

  fs.writeFileSync(filePath, JSON.stringify(updatedBacklog, null, 2));
  console.log(`Successfully removed ${removedCount} ${type}(s) from ${filename}. Remaining: ${updatedBacklog.length}`);
}

removeCompleted();
