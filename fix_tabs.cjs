const fs = require('fs');
const files = ['src/components/organisms/compendium/CompendiumAbilitiesTab.tsx', 'src/components/organisms/compendium/CompendiumItemsTab.tsx', 'src/components/organisms/compendium/CompendiumMovesTab.tsx'];
for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes('import { Card }')) {
    content = content.replace(/import \{ Typography \} from '\.\.\/\.\.\/atoms\/Typography';/, "import { Card } from '../../atoms/Card';\nimport { Badge } from '../../atoms/Badge';\nimport { Typography } from '../../atoms/Typography';");
  }
  fs.writeFileSync(file, content);
}
