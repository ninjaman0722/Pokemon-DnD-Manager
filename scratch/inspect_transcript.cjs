const fs = require('fs');
const path = require('path');

const file = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\afd4cccd-d61e-4612-b695-4d2681d49d22\\.system_generated\\logs\\transcript.jsonl';
if (fs.existsSync(file)) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const step = JSON.parse(line);
      if (step.tool_calls) {
        for (const call of step.tool_calls) {
          console.log(`Step ${step.step_index}: ${call.name} -> ${JSON.stringify(call.arguments || call.args)}`);
        }
      }
    } catch (e) {
      console.log('Error parsing line: ' + e.message);
    }
  }
} else {
  console.log('File does not exist');
}
