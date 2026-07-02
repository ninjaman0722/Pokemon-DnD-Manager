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
            const args = call.args || call.arguments;
            if (args) {
              // Sometimes args is a string that needs to be parsed, let's check
              let parsedArgs = args;
              if (typeof args === 'string') {
                try {
                  parsedArgs = JSON.parse(args);
                } catch (e) {
                  // Ignore
                }
              }
              
              const targetFile = parsedArgs.TargetFile;
              if (targetFile && targetFile.includes('audit_')) {
                const baseName = path.basename(targetFile.replace(/\\/g, '/').replace(/"/g, ''));
                let codeContent = parsedArgs.CodeContent;
                if (codeContent) {
                  // If codeContent is a string that is double serialized, unescape it
                  if (typeof codeContent === 'string' && codeContent.startsWith('"') && codeContent.endsWith('"')) {
                    try {
                      codeContent = JSON.parse(codeContent);
                    } catch (e) {}
                  }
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
