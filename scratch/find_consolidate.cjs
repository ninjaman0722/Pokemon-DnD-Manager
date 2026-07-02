const fs = require('fs');
const path = require('path');

const mainTranscriptPath = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\4d970515-af81-425d-812e-d168d6c4ab40\\.system_generated\\logs\\transcript.jsonl';
const outputDir = 'C:\\Users\\ninja\\.gemini\\antigravity\\brain\\extracted_audits';

if (fs.existsSync(mainTranscriptPath)) {
  const content = fs.readFileSync(mainTranscriptPath, 'utf8');
  const lines = content.split('\n');
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const step = JSON.parse(line);
      if (step.tool_calls) {
        for (const call of step.tool_calls) {
          const args = call.args || call.arguments;
          if (args) {
            let parsedArgs = args;
            if (typeof args === 'string') {
              try {
                parsedArgs = JSON.parse(args);
              } catch (e) {}
            }
            const targetFile = parsedArgs.TargetFile;
            if (targetFile && (targetFile.includes('consolidate') || targetFile.includes('cleanup'))) {
              const baseName = path.basename(targetFile.replace(/\\/g, '/').replace(/"/g, ''));
              let codeContent = parsedArgs.CodeContent;
              if (codeContent) {
                if (typeof codeContent === 'string' && codeContent.startsWith('"') && codeContent.endsWith('"')) {
                  try {
                    codeContent = JSON.parse(codeContent);
                  } catch (e) {}
                }
                const outPath = path.join(outputDir, `extracted_${baseName}`);
                fs.writeFileSync(outPath, codeContent, 'utf8');
                console.log(`Extracted script: ${baseName} to ${outPath}`);
              }
            }
          }
        }
      }
    } catch (e) {}
  }
} else {
  console.log('Not found');
}
