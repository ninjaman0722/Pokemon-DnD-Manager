async function testDynamicCuration() {
  const dynamicItems = new Set<string>();

  // 1. Fetch holdable attributes
  const holdableAttrs = ['holdable', 'holdable-passive', 'holdable-active'];
  for (const attr of holdableAttrs) {
    const res = await fetch(`https://pokeapi.co/api/v2/item-attribute/${attr}`);
    if (res.ok) {
      const data = await res.json();
      data.items.forEach((i: any) => dynamicItems.add(i.name));
      console.log(`Added ${data.items.length} items from attribute '${attr}'`);
    }
  }

  // 2. Fetch combat-relevant pockets
  const pockets = ['medicine', 'berries', 'battle', 'pokeballs'];
  for (const pocket of pockets) {
    const res = await fetch(`https://pokeapi.co/api/v2/item-pocket/${pocket}`);
    if (res.ok) {
      const data = await res.json();
      // A pocket contains categories. Let's fetch each category's items dynamically!
      for (const cat of data.categories) {
        const catRes = await fetch(cat.url);
        if (catRes.ok) {
          const catData = await catRes.json();
          catData.items.forEach((i: any) => dynamicItems.add(i.name));
          console.log(`Added ${catData.items.length} items from pocket '${pocket}' -> category '${cat.name}'`);
        }
      }
    }
  }

  const itemsList = Array.from(dynamicItems).sort();
  console.log(`\nDynamic curation complete!`);
  console.log(`Total combat-relevant items found: ${itemsList.length}`);
  console.log(`Sample items (first 40):`, itemsList.slice(0, 40));
}

testDynamicCuration().catch(console.error);
