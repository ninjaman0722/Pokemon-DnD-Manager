const fs = require('fs');
const mainTranscriptPath = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\4d970515-af81-425d-812e-d168d6c4ab40\\.system_generated\\logs\\transcript.jsonl';

if (fs.existsSync(mainTranscriptPath)) {
  const content = fs.readFileSync(mainTranscriptPath, 'utf8');
  const lines = content.split('\n');
  const types = new Set();
  const sources = new Set();
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const step = JSON.parse(line);
      types.add(step.type);
      sources.add(step.source);
      
      // Let's print any step that has content containing 'message' or looks like an incoming message
      const str = JSON.stringify(step).toLowerCase();
      if (str.includes('message') && (str.includes('auditor') || str.includes('specialist') || str.includes('performance') || str.includes('qa') || str.includes('rules') || str.includes('security') || str.includes('tailwind') || str.includes('ui'))) {
        console.log(`Step ${step.step_index}: source=${step.source}, type=${step.type}, content snippet=${step.content ? step.content.substring(0, 150) : 'none'}`);
      }
    } catch (e) {}
  }
  console.log('Types:', Array.from(types));
  console.log('Sources:', Array.from(sources));
} else {
  console.log('Not found');
}
