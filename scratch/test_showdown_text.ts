async function testTextFile() {
  const url = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/abilities.ts';
  const res = await fetch(url);
  if (res.ok) {
    const text = await res.text();
    console.log('Successfully loaded data/text/abilities.ts! First 500 chars:\n', text.substring(0, 500));
  } else {
    console.log('Failed to load data/text/abilities.ts! Status:', res.status);
  }
}

testTextFile().catch(console.error);
