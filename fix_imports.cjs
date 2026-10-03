const fs = require('fs');
let content = fs.readFileSync('src/pages/Compendium.tsx', 'utf8');

// Remove isDetailDrawerOpen
content = content.replace(/const \[isDetailDrawerOpen, setIsDetailDrawerOpen\] = useState\(false\);\n/, '');

// Ensure the db imports are present
const dbRegex = /import \{ \n  getCustomPokemonList,[\s\S]*?\} from '\.\.\/firebase\/db';/;
content = content.replace(dbRegex, `import { \n  getCustomPokemonList, getCustomItemsList, getCustomMovesList, getCustomAbilitiesList,\n  updateCampaignBlacklist,\n  updateCampaignSpawnRarity,\n  updateCampaignBiomeOverride,\n  updateCampaignItemEconomics,\n  updateCampaignMoveRestraint\n} from '../firebase/db';`);

fs.writeFileSync('src/pages/Compendium.tsx', content);
