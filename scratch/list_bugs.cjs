const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../DOCS/known_bugs.md');
const content = fs.readFileSync(filePath, 'utf8');

const regex = /###\s+\[Bug\s+#(\d+)\]\s*(.*)/g;
let match;
while ((match = regex.exec(content)) !== null) {
  console.log(`Bug #${match[1]}: ${match[2]}`);
}
