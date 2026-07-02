const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\extracted_audits';
const files = fs.readdirSync(dir).filter(f => f.startsWith('system_message_'));

for (const file of files) {
  const filePath = path.join(dir, file);
  const content = fs.readFileSync(filePath, 'utf8');
  console.log(`\n======================================================`);
  console.log(`FILE: ${file} (${content.length} bytes)`);
  console.log(`======================================================`);
  // Try to find the sender role / name and print the message
  console.log(content.trim());
}
