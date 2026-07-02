async function testParse() {
  const res = await fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/abilities.ts');
  const text = await res.text();

  // Find where the object starts
  const startIndex = text.indexOf('export const Abilities:');
  const objectText = text.substring(startIndex);

  // Let's print a few lines around the first ability 'adaptability'
  const adaptIndex = objectText.indexOf('adaptability:');
  console.log('Adaptability section:\n', objectText.substring(adaptIndex, adaptIndex + 600));
}

testParse().catch(console.error);
