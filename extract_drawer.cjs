const fs = require('fs');
const readline = require('readline');

async function extract() {
  const fileStream = fs.createReadStream('C:\\Users\\ninja\\.gemini\\antigravity\\brain\\4a272648-b02a-4e1f-b96e-c3abbd0f8f3c\\.system_generated\\logs\\transcript_full.jsonl');

  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });
  
  let targetFileContent = null;
  
  for await (const line of rl) {
    try {
      const parsed = JSON.parse(line);
      if (parsed.tool_calls) {
        for (const call of parsed.tool_calls) {
          if (call.function?.name === 'default_api:write_to_file') {
             try {
               const args = JSON.parse(call.function.arguments);
               if (args.TargetFile && args.TargetFile.includes('CompendiumDetailDrawer.tsx')) {
                  targetFileContent = args.CodeContent;
               }
             } catch(e) {}
          }
        }
      }
    } catch(e) {}
  }
  
  if (targetFileContent) {
    fs.writeFileSync('src/components/organisms/compendium/CompendiumDetailDrawer.tsx', targetFileContent);
    console.log("Successfully extracted CompendiumDetailDrawer.tsx");
  } else {
    console.log("Failed to find CompendiumDetailDrawer.tsx in transcript.");
  }
}
extract();
