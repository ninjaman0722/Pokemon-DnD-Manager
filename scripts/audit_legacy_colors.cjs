const fs = require('fs');
const path = require('path');

const SRC_DIR = path.join(__dirname, '..', 'src');
const OUTPUT_FILE = path.join(__dirname, '..', 'scripts', 'legacy_colors_final_report.txt');

const EXCLUDE_DIRS = ['__tests__', 'node_modules', 'dist', 'public'];
const EXCLUDE_FILES = [/\.test\.[jt]sx?$/, /\.spec\.[jt]sx?$/, /\.stories\.[jt]sx?$/];

const safeFiles = [
  'constants/compendium.ts',
  'utils/constants.ts',
  'index.css',
  'theme.ts',
  'components/organisms/CampaignNavigation.tsx'
];

function shouldProcessFile(filePath) {
  const ext = path.extname(filePath);
  if (!['.tsx','.jsx','.ts'].includes(ext)) return false;
  const parts = filePath.split(path.sep);
  if (parts.some(part => EXCLUDE_DIRS.includes(part))) return false;
  const fileName = path.basename(filePath);
  if (EXCLUDE_FILES.some(regex => regex.test(fileName))) return false;
  const rel = path.relative(SRC_DIR, filePath).replace(/\\/g, '/');
  return !safeFiles.some(f => rel.includes(f));
}

function getFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      getFiles(filePath, fileList);
    } else if (shouldProcessFile(filePath)) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

function run() {
  console.log('🔍 Running final targeted legacy color audit...\n');

  const files = getFiles(SRC_DIR);
  console.log(`Scanning ${files.length} relevant files...\n`);

  let total = 0;
  let report = `Final Legacy Color Report\nGenerated: ${new Date().toISOString()}\n\n`;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(SRC_DIR, file).replace(/\\/g, '/');
    const findings = [];

    // Static Tailwind colors (most common leftover)
    const twRegex = /\b(bg|text|border|ring|shadow)-(red|rose|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|slate|gray|zinc|neutral|stone)-(?:50|100|200|300|400|500|600|700|800|900|950)\b/g;
    let match;
    while ((match = twRegex.exec(content)) !== null) {
      const lineNum = content.substring(0, match.index).split(/\r?\n/).length;
      findings.push({ line: lineNum, type: 'TAILWIND_STATIC', color: match[0] });
    }

    // Old hex colors (non-type)
    const hexRegex = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
    while ((match = hexRegex.exec(content)) !== null) {
      const color = match[0].toLowerCase();
      if (!['#22c55e','#ef4444'].includes(color)) { // exclude known type colors
        const lineNum = content.substring(0, match.index).split(/\r?\n/).length;
        findings.push({ line: lineNum, type: 'HEX', color });
      }
    }

    if (findings.length > 0) {
      report += `📁 ${rel} (${findings.length} findings)\n`;
      findings.forEach(f => report += `   Line ${f.line} | ${f.type} | ${f.color}\n`);
      report += '\n';
      total += findings.length;
    }
  }

  if (total === 0) {
    report += '✅ No significant legacy colors found!\nYour codebase is very clean.\n';
    console.log('✅ No significant legacy colors found. Great job!');
  } else {
    console.log(`Found ${total} potential legacy items.`);
  }

  fs.writeFileSync(OUTPUT_FILE, report);
  console.log(`Detailed report saved to: scripts/legacy_colors_final_report.txt`);
}

run();