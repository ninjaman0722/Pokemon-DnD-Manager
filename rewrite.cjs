const fs = require('fs');
let lines = fs.readFileSync('src/pages/Compendium.tsx', 'utf8').split('\n');

// 1. Add imports
const importIndex = lines.findIndex(l => l.includes('import { CompendiumCompareTab }'));
if (importIndex !== -1) {
    lines[importIndex] = "import { CompendiumCompareTab } from '../components/organisms/compendium/CompendiumCompareTab';\nimport { CompendiumDetailDrawer } from '../components/organisms/compendium/CompendiumDetailDrawer';";
}
const dbImportIndex = lines.findIndex(l => l.includes('updateCampaignBlacklist'));
if (dbImportIndex !== -1 && lines[dbImportIndex + 1] === "} from '../firebase/db';") {
    lines[dbImportIndex] = "  updateCampaignBlacklist,\n  updateCampaignSpawnRarity,\n  updateCampaignBiomeOverride,\n  updateCampaignItemEconomics,\n  updateCampaignMoveRestraint";
}

// 2. Replace <main>
const mainIdx = lines.findIndex(l => l.includes('<main className="max-w-7xl mx-auto px-4 md:px-6 mt-8 flex-grow grid grid-cols-1 lg:grid-cols-4 gap-8">'));
if (mainIdx !== -1) {
    lines[mainIdx] = '      <main className="flex-1 flex flex-row relative overflow-hidden mt-8">\n        <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-24 md:pb-6 min-w-0">\n          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8">';
}

// 3. Replace </main> and the drawer
const closeMainIdx = lines.findIndex(l => l.includes('</main>'));
const drawerStartIdx = lines.findIndex(l => l.includes('<CompendiumDetailDrawer'));
const drawerEndIdx = lines.findIndex((l, i) => i > drawerStartIdx && l.includes('/>'));

if (closeMainIdx !== -1 && drawerStartIdx !== -1 && drawerEndIdx !== -1) {
    lines[closeMainIdx] = '          </div>\n        </div>';
    
    const newDrawer = `        <aside className={\`absolute md:static inset-y-0 right-0 z-40 bg-[var(--bg-panel)] flex flex-col transition-transform duration-300 ease-in-out shadow-2xl w-full md:w-[400px] lg:w-[450px] xl:w-[500px] md:border-l md:border-[var(--border-subtle)] shrink-0 \${selectedEntity ? 'translate-x-0' : 'translate-x-full md:hidden'}\`}>
          <CompendiumDetailDrawer
            isOpen={!!selectedEntity}
            onClose={() => setSelectedEntity(null)}
            selectedEntity={selectedEntity}
            isLoading={entityDetailsLoading}
            isDM={isDM}
            campaignId={campaignId}
            spawnRarities={campaign?.spawnRarities || {}}
            biomeOverrides={campaign?.biomeOverrides || {}}
            itemEconomics={campaign?.itemEconomics || {}}
            moveRestraints={campaign?.moveRestraints || {}}
            blacklist={blacklist}
            onUpdateSpawnRarity={async (slug, rarity) => {
              if (campaignId && isDM) await updateCampaignSpawnRarity(campaignId, slug, rarity);
            }}
            onUpdateBiomeOverride={async (slug, biomes) => {
              if (campaignId && isDM) await updateCampaignBiomeOverride(campaignId, slug, biomes);
            }}
            onUpdateItemEconomics={async (slug, cost, avail) => {
              if (campaignId && isDM) await updateCampaignItemEconomics(campaignId, slug, cost, avail);
            }}
            onUpdateMoveRestraint={async (slug, restr, train) => {
              if (campaignId && isDM) await updateCampaignMoveRestraint(campaignId, slug, restr, train);
            }}
            onToggleBlacklist={async (slug, type) => {
              if (campaignId && isDM) {
                const existing = blacklist[slug] || { teamBlocked: false, wildBlocked: false };
                await updateCampaignBlacklist(campaignId, slug, {
                  teamBlocked: type === 'team' ? !existing.teamBlocked : existing.teamBlocked,
                  wildBlocked: type === 'wild' ? !existing.wildBlocked : existing.wildBlocked
                });
              }
            }}
            compareList={[]}
            onToggleCompare={() => {}}
            party={[]}
            onToggleParty={() => {}}
            onSelectPokemon={(name) => handleSelectEntity(name, 'pokemon')}
          />
        </aside>
      </main>`;
      
    // Replace from drawerStartIdx to drawerEndIdx with newDrawer
    lines.splice(drawerStartIdx, drawerEndIdx - drawerStartIdx + 1, newDrawer);
}

fs.writeFileSync('src/pages/Compendium.tsx', lines.join('\n'));
