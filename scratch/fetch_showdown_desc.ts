async function fetchShowdownData() {
  console.log('Fetching raw Showdown abilities.ts...');
  const res = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/abilities.ts');
  const text = await res.text();
  console.log('Abilities.ts first 500 chars:\n', text.substring(0, 500));

  console.log('\nFetching raw Showdown items.ts...');
  const itemsRes = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/items.ts');
  const itemsText = await itemsRes.text();
  console.log('Items.ts first 500 chars:\n', itemsText.substring(0, 500));
}

fetchShowdownData().catch(console.error);
