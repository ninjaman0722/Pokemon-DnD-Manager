const fs = require('fs');
const path = require('path');

const reportPath = path.join(__dirname, 'validation_report.txt');
if (!fs.existsSync(reportPath)) {
  console.error("Report not found!");
  process.exit(1);
}

const lines = fs.readFileSync(reportPath, 'utf8').split('\n');
let currentFile = '';
const errorsByFile = {};
const errorCounts = {};

for (const line of lines) {
  if (line.startsWith('📁 File:')) {
    currentFile = line.replace('📁 File:', '').trim();
  } else if (line.includes('[❌ ERROR]')) {
    if (!errorsByFile[currentFile]) {
      errorsByFile[currentFile] = [];
    }
    errorsByFile[currentFile].push(line.trim());
    
    // Count error types
    const match = line.match(/\[❌ ERROR\] \[([A-Z0-9_]+)\]/);
    if (match) {
      const errType = match[1];
      errorCounts[errType] = (errorCounts[errType] || 0) + 1;
    }
  }
}

fs.writeFileSync(path.join(__dirname, 'grouped_errors.json'), JSON.stringify(errorsByFile, null, 2), 'utf8');

console.log("Error Types Summary:");
console.log(errorCounts);

console.log("\nFiles with errors:");
for (const [file, errs] of Object.entries(errorsByFile)) {
  console.log(`- ${file}: ${errs.length} errors`);
}
