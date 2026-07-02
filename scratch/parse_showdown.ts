import fs from 'fs';
import path from 'path';

async function tryParse() {
  const url = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/abilities.ts';
  const res = await fetch(url);
  let text = await res.ok ? await res.text() : '';

  // Clean the TypeScript type annotations to make it standard ES6
  text = text.replace(/export const AbilitiesText:[\s\S]*?=\s*\{/, 'export const AbilitiesText = {');

  // Let's write it to a local typescript file in the scratch directory
  const tempPath = path.join(process.cwd(), 'scratch', 'temp_abilities.ts');
  fs.writeFileSync(tempPath, text);

  // Import it dynamically!
  const moduleObj = await import('./temp_abilities.ts');
  const data = moduleObj.AbilitiesText;
  const keys = Object.keys(data);
  console.log(`Successfully parsed dynamic module! Loaded ${keys.length} abilities.`);
  console.log('Sample key "adaptability":', data.adaptability);

  // Clean up
  if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
}

tryParse().catch(console.error);
