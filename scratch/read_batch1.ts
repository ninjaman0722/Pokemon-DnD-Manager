import fs from 'fs';
import path from 'path';

function readBatch1() {
  const abRefPath = path.join(process.cwd(), 'tasks', 'abilities_reference.json');
  const abRef = JSON.parse(fs.readFileSync(abRefPath, 'utf8'));
  const batch = [
    "damp", "limber", "sand-veil", "static", "volt-absorb", "water-absorb",
    "oblivious", "cloud-nine", "compound-eyes", "insomnia", "color-change",
    "immunity", "flash-fire", "shield-dust", "own-tempo", "suction-cups",
    "intimidate", "shadow-tag", "rough-skin", "wonder-guard"
  ];

  for (const k of batch) {
    console.log(`=== ${k.toUpperCase()} ===`);
    console.log(JSON.stringify(abRef[k], null, 2));
    console.log();
  }
}

readBatch1();
