async function testSearch() {
  const res = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/abilities.ts');
  const text = await res.text();

  const descMatches = text.match(/desc:/g) || [];
  const shortDescMatches = text.match(/shortDesc:/g) || [];
  console.log(`Found ${descMatches.length} 'desc:' lines and ${shortDescMatches.length} 'shortDesc:' lines in abilities.ts.`);

  // Let's print some lines that match 'desc:'
  let idx = 0;
  for (let i = 0; i < 5; i++) {
    idx = text.indexOf('desc:', idx + 1);
    if (idx !== -1) {
      console.log(`\nMatch ${i + 1} (around index ${idx}):\n`, text.substring(idx - 100, idx + 200));
    }
  }
}

testSearch().catch(console.error);
