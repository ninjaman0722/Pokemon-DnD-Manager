import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

async function curateMoves() {
  console.log('--- Pokémon D&D Move Curator ---');
  const docsDir = path.join(process.cwd(), 'DOCS');
  const tasksDir = path.join(process.cwd(), 'tasks');
  const targetDir = fs.existsSync(docsDir) ? docsDir : tasksDir;
  const scratchDir = path.join(process.cwd(), 'scratch');
  
  if (!fs.existsSync(scratchDir)) fs.mkdirSync(scratchDir);

  // 1. Fetch Smogon moves text data
  console.log('Fetching Smogon moves text data...');
  const movesRes = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/moves.ts');
  if (!movesRes.ok) throw new Error('Failed to fetch Smogon moves text data');
  let movesText = await movesRes.text();
  movesText = movesText.replace(/export const MovesText:[\s\S]*?=\s*\{/, 'export const MovesText = {');

  const movesTempPath = path.join(scratchDir, 'temp_moves_ref.ts');
  fs.writeFileSync(movesTempPath, movesText);

  console.log('Parsing Smogon moves descriptions...');
  const movesModule = await import(pathToFileURL(movesTempPath).href);
  const movesTextDb = movesModule.MovesText;
  fs.unlinkSync(movesTempPath);
  console.log(`Loaded ${Object.keys(movesTextDb).length} moves from Smogon.`);

  // 2. Fetch all moves from PokéAPI
  console.log('Fetching all moves from PokéAPI...');
  const pokeRes = await fetch('https://pokeapi.co/api/v2/move?limit=2000');
  if (!pokeRes.ok) throw new Error('Failed to fetch PokéAPI moves list');
  const pokeData = await pokeRes.json();
  const pokeMoves: any[] = pokeData.results;
  console.log(`Fetched ${pokeMoves.length} moves from PokéAPI.`);

  // 3. Define keywords for complex archetypes
  const complexPatterns = [
    /hits\s+\d+-\d+\s+times/i,       // multi-hit
    /hits\s+\d+\s+times/i,         // multi-hit
    /twice/i,                      // multi-hit (e.g. hits twice)
    /charge/i,                     // two-turn charge
    /recharge/i,                   // recharge
    /ohko/i,                       // OHKO
    /one-hit ko/i,                 // OHKO
    /exactly\s+\d+\s+damage/i,     // fixed damage (Dragon Rage, Sonic Boom)
    /equal to the user's level/i,  // fixed damage (Seismic Toss, Night Shade)
    /equal to.*level/i,            // fixed damage
    /half the target's/i,          // fixed damage / HP fraction (Super Fang, Ruination)
    /half.*current hp/i,           // fixed damage
    /equal to the user's current hp/i, // fixed damage (Endeavor)
    /swaps/i,                      // stat swap
    /substitute/i,                 // complex volatile status
    /protect/i,                    // protect
    /detect/i,                     // detect
    /baton pass/i,                 // baton pass
    /roost/i,                      // Roost type removal
    /meteor beam/i,                // Meteor beam stats
    /solar beam/i,                 // Solar beam weather interaction
    /trick room/i,                 // room effects
    /magic room/i,
    /wonder room/i,
    /spikes/i,                     // entry hazards
    /stealth rock/i,
    /sticky web/i,
    /toxic spikes/i,
    /user faints/i,                // self-destruct / explosion
    /causes the user to faint/i,   // self-destruct
    /switches out/i,               // pivoting (U-turn, Volt Switch, etc.)
    /select a replacement/i,       // pivoting
    /changes the target's type/i,  // type-changing
    /becomes the.*type/i,          // type-changing (Conversion)
    /loses.*type/i,                // type-changing (Burn Up, Double Shock)
    /soak/i,                       // soak type change
    /reflect-type/i,
    /stockpile/i,                  // stockpile mechanics
    /swallow/i,
    /spit up/i,
    /pain split/i,                 // pain split
    /wish/i,                       // Wish delayed healing
    /revival-blessing/i,           // revival
    /destiny bond/i,               // destiny bond
    /grudge/i,                     // grudge
    /spite/i,                      // spite
    /deals twice the damage/i,     // damage mirror (Counter, Mirror Coat)
    /deals 1\.5x the damage/i,     // damage mirror (Metal Burst)
    /bide/i,                       // bide
    /rapid spin/i,                 // hazard clearing
    /mortal spin/i,                // hazard clearing
    /clears.*hazards/i,
    /removes.*hazards/i,
    /role-play/i,                  // ability overwrite
    /entrainment/i,
    /simple-beam/i,
    /worry-seed/i,
    /roar/i,                       // phazing / forced switch
    /whirlwind/i,
    /circle-throw/i,
    /dragon-tail/i,
    /forces the target to switch/i,
    /leech seed/i,                 // leech seed
    /aqua ring/i,                  // aqua ring
    /perish song/i,                // perish song
    /mean look/i,                  // trapping
    /spider-web/i,
    /prevents the target from switching/i,
    /defense instead of attack/i,  // custom stat scaling
    /based on the user's defense/i,
    /defense stat as its attack/i,
    /def stat as atk/i
  ];

  const backlogList: string[] = [];
  const referenceDb: Record<string, { name: string; desc: string; shortDesc: string }> = {};

  // Already implemented moves (let's keep these off the backlog)
  const implementedMoves = ['flamethrower', 'protect'];

  for (const pm of pokeMoves) {
    const origName = pm.name; // e.g. "solar-beam"
    const slug = origName.toLowerCase().replace(/[^a-z0-9]/g, ''); // "solarbeam"
    const smogonData = movesTextDb[slug];

    if (!smogonData) continue;

    const desc = smogonData.desc || smogonData.shortDesc || '';
    const shortDesc = smogonData.shortDesc || smogonData.desc || '';

    // Check if the move description matches any complex pattern
    const isComplex = complexPatterns.some(pat => pat.test(desc) || pat.test(shortDesc) || pat.test(origName));

    if (isComplex) {
      referenceDb[origName] = {
        name: smogonData.name || origName,
        desc: desc || 'No description available.',
        shortDesc: shortDesc || 'No short description available.'
      };

      if (!implementedMoves.includes(origName)) {
        backlogList.push(origName);
      }
    }
  }

  // 4. Write backlogs and references to files
  const backlogPath = path.join(targetDir, 'moves_backlog.json');
  const referencePath = path.join(targetDir, 'moves_reference.json');

  fs.writeFileSync(backlogPath, JSON.stringify(backlogList.sort(), null, 2));
  fs.writeFileSync(referencePath, JSON.stringify(referenceDb, null, 2));

  console.log('\n--- Curation Complete ---');
  console.log(`Saved moves backlog for ${backlogList.length} complex moves to: ${backlogPath}`);
  console.log(`Saved moves reference for ${Object.keys(referenceDb).length} complex moves to: ${referencePath}`);
}

curateMoves().catch(console.error);
