const fs = require('fs');
let content = fs.readFileSync('src/pages/Compendium.tsx', 'utf8');

if (!content.includes('CompendiumDetailDrawer')) {
  content = content.replace(
    /import \{ CompendiumCompareTab \} .*?\n/,
    "import { CompendiumCompareTab } from '../components/organisms/compendium/CompendiumCompareTab';\nimport { CompendiumDetailDrawer } from '../components/organisms/compendium/CompendiumDetailDrawer';\n"
  );
}

// Ensure the functions exist
if (!content.includes('updateCampaignSpawnRarity')) {
  content = content.replace(
    /import \{ \n  getCustomPokemonList,/,
    "import { \n  getCustomPokemonList,"
  );
  content = content.replace(
    /updateCampaignBlacklist\n\} from '\.\.\/firebase\/db';/,
    "updateCampaignBlacklist,\n  updateCampaignSpawnRarity,\n  updateCampaignBiomeOverride,\n  updateCampaignItemEconomics,\n  updateCampaignMoveRestraint\n} from '../firebase/db';"
  );
}

content = content.replace(
  /<main className="max-w-7xl mx-auto px-4 md:px-6 mt-8 flex-grow grid grid-cols-1 lg:grid-cols-4 gap-8">/g,
  '<main className="flex-1 flex flex-row relative overflow-hidden mt-8">\n        <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-24 md:pb-6 min-w-0">\n          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8">'
);

content = content.replace(
  /          \}\)\}\n\n        <\/div>\n      <\/main>/,
  `          })}\n\n        </div>\n          </div>\n        </div>\n\n        <aside className={\`absolute md:static inset-y-0 right-0 z-40 bg-[var(--bg-panel)] flex flex-col transition-transform duration-300 ease-in-out shadow-2xl w-full md:w-[400px] lg:w-[450px] xl:w-[500px] md:border-l md:border-[var(--border-subtle)] shrink-0 \${selectedEntity ? 'translate-x-0' : 'translate-x-full md:hidden'}\`}>\n          <CompendiumDetailDrawer\n            isOpen={!!selectedEntity}\n            onClose={() => setSelectedEntity(null)}\n            selectedEntity={selectedEntity}\n            isLoading={entityDetailsLoading}\n            isDM={isDM}\n            campaignId={campaignId}\n            spawnRarities={campaign?.spawnRarities || {}}\n            biomeOverrides={campaign?.biomeOverrides || {}}\n            itemEconomics={campaign?.itemEconomics || {}}\n            moveRestraints={campaign?.moveRestraints || {}}\n            blacklist={blacklist}\n            onUpdateSpawnRarity={async (slug, rarity) => {\n              if (campaignId && isDM) await updateCampaignSpawnRarity(campaignId, slug, rarity);\n            }}\n            onUpdateBiomeOverride={async (slug, biomes) => {\n              if (campaignId && isDM) await updateCampaignBiomeOverride(campaignId, slug, biomes);\n            }}\n            onUpdateItemEconomics={async (slug, cost, avail) => {\n              if (campaignId && isDM) await updateCampaignItemEconomics(campaignId, slug, cost, avail);\n            }}\n            onUpdateMoveRestraint={async (slug, restr, train) => {\n              if (campaignId && isDM) await updateCampaignMoveRestraint(campaignId, slug, restr, train);\n            }}\n            onToggleBlacklist={async (slug, type) => {\n              if (campaignId && isDM) {\n                const existing = blacklist[slug] || { teamBlocked: false, wildBlocked: false };\n                await updateCampaignBlacklist(campaignId, slug, {\n                  teamBlocked: type === 'team' ? !existing.teamBlocked : existing.teamBlocked,\n                  wildBlocked: type === 'wild' ? !existing.wildBlocked : existing.wildBlocked\n                });\n              }\n            }}\n            compareList={[]}\n            onToggleCompare={() => {}}\n            party={[]}\n            onToggleParty={() => {}}\n            onSelectPokemon={(name) => handleSelectEntity(name, 'pokemon')}\n          />\n        </aside>\n      </main>`
);

fs.writeFileSync('src/pages/Compendium.tsx', content);
