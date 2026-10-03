const fs = require('fs');
let content = fs.readFileSync('src/pages/Compendium.tsx', 'utf8');

content = content.replace(/import \{ \n  getCustomPokemonList, getCustomItemsList, getCustomMovesList, getCustomAbilitiesList,\n  updateCampaignBlacklist\n\} from '\.\.\/firebase\/db';/, `import { 
  getCustomPokemonList, getCustomItemsList, getCustomMovesList, getCustomAbilitiesList,
  updateCampaignBlacklist,
  updateCampaignSpawnRarity,
  updateCampaignBiomeOverride,
  updateCampaignItemEconomics,
  updateCampaignMoveRestraint
} from '../firebase/db';`);

content = content.replace(/const \[isDetailDrawerOpen, setIsDetailDrawerOpen\] = useState\(false\);\n/, '');
content = content.replace(/setIsDetailDrawerOpen\(true\);\n/g, '');

content = content.replace(
  /<CompendiumPokemonTab\n              filteredPokemon=\{filteredPokemon\}\n              isDM=\{isDM\}\n              handleSelectEntity=\{handleSelectEntity\}\n              handleToggleBlacklist=\{handleToggleBlacklist\}\n            \/>/,
  `<CompendiumPokemonTab
              filteredPokemon={filteredPokemon}
              isDM={isDM}
              handleSelectEntity={handleSelectEntity}
              handleToggleBlacklist={handleToggleBlacklist}
              selectedEntityId={selectedEntity?.id || selectedEntity?.name || selectedEntity?.slug}
            />`
);

fs.writeFileSync('src/pages/Compendium.tsx', content);

let tabContent = fs.readFileSync('src/components/organisms/compendium/CompendiumPokemonTab.tsx', 'utf8');
tabContent = tabContent.replace(/import \{ Badge \} from '\.\.\/\.\.\/atoms\/Badge';\n/, '');
fs.writeFileSync('src/components/organisms/compendium/CompendiumPokemonTab.tsx', tabContent);
