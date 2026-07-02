const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\extracted_audits';
const files = fs.readdirSync(dir).filter(f => f.startsWith('system_message_'));

let summaryContent = '# Subagent Audit Messages Summary\n\n';

for (const file of files) {
  const filePath = path.join(dir, file);
  const content = fs.readFileSync(filePath, 'utf8');
  
  // Clean up system message wrappers if any
  let cleanContent = content;
  cleanContent = cleanContent.replace(/<SYSTEM_MESSAGE>[\s\S]*?\[Message\]\s*/i, '');
  cleanContent = cleanContent.replace(/<\/SYSTEM_MESSAGE>/i, '');
  cleanContent = cleanContent.replace(/\[Message\]\s*/i, '');
  
  summaryContent += `## Messages from ${file}\n\n`;
  summaryContent += cleanContent.trim();
  summaryContent += '\n\n---\n\n';
}

fs.writeFileSync(path.join(dir, 'all_findings_summary.md'), summaryContent, 'utf8');
console.log('Summarized all findings to all_findings_summary.md');
