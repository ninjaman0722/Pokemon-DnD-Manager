const fs = require('fs');
const path = require('path');

const mainTranscriptPath = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\4d970515-af81-425d-812e-d168d6c4ab40\\.system_generated\\logs\\transcript.jsonl';
const outputDir = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\extracted_audits';

if (fs.existsSync(mainTranscriptPath)) {
  console.log(`Reading main transcript for SYSTEM_MESSAGE type...`);
  const content = fs.readFileSync(mainTranscriptPath, 'utf8');
  const lines = content.split('\n');
  let count = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const step = JSON.parse(line);
      if (step.type === 'SYSTEM_MESSAGE') {
        const text = step.content || '';
        // Look for messages from subagents
        if (text.includes('message from') || text.includes('sent a message') || text.includes('conversation ID') || text.includes('audit')) {
          const outFileName = `system_message_${step.step_index}.md`;
          fs.writeFileSync(path.join(outputDir, outFileName), text, 'utf8');
          console.log(`  Extracted ${outFileName} (${text.length} bytes)`);
          count++;
        }
      }
    } catch (e) {}
  }
  console.log(`Extracted ${count} system messages.`);
} else {
  console.log('Main transcript file not found!');
}
