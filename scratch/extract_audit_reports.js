const fs = require('fs');
const path = require('path');

const brainDir = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain';
const outputDir = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\extracted_audits';

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const dirs = fs.readdirSync(brainDir);
for (const dirName of dirs) {
  const transcriptPath = path.join(brainDir, dirName, '.system_generated', 'logs', 'transcript.jsonl');
  if (fs.existsSync(transcriptPath)) {
    console.log(`Processing transcript: ${transcriptPath}`);
    const content = fs.readFileSync(transcriptPath, 'utf8');
    const lines = content.split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const step = JSON.parse(line);
        if (step.tool_calls) {
          for (const call of step.tool_calls) {
            if (call.name === 'write_to_file' || (call.arguments && call.arguments.TargetFile)) {
              const targetFile = call.arguments.TargetFile;
              if (targetFile && targetFile.includes('audit_')) {
                const baseName = path.basename(targetFile);
                const codeContent = call.arguments.CodeContent;
                if (codeContent) {
                  const outPath = path.join(outputDir, baseName);
                  fs.writeFileSync(outPath, codeContent, 'utf8');
                  console.log(`  Extracted ${baseName} (${codeContent.length} bytes) to ${outPath}`);
                }
              }
            }
          }
        }
      } catch (e) {
        // Not valid JSON or parsing error
      }
    }
  }
}
console.log('Extraction complete!');
