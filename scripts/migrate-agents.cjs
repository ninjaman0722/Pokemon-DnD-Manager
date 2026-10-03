const fs = require('fs');
const path = require('path');

// Define your paths based on your tree
const agentsDir = path.join(process.cwd(), '.agents', 'agents');
const skillsDir = path.join(process.cwd(), '.agents', 'skills');

if (!fs.existsSync(agentsDir) || !fs.existsSync(skillsDir)) {
    console.error("❌ Error: Could not find .agents/agents or .agents/skills. Make sure this script is in your project root.");
    process.exit(1);
}

// 1. Read all the loose persona files
const agentFiles = fs.readdirSync(agentsDir).filter(file => file.endsWith('.md'));

agentFiles.forEach(agentFile => {
    const agentName = agentFile.replace('.md', '');
    const agentContent = fs.readFileSync(path.join(agentsDir, agentFile), 'utf8');

    console.log(`\n⚙️ Processing ${agentName}...`);

    // 2. Extract the triggers array from the YAML frontmatter
    const triggersMatch = agentContent.match(/triggers:\s*\[(.*?)\]/);
    let skillsToMerge = [];
    let cleanTriggers = [];

    if (triggersMatch && triggersMatch[1]) {
        // Parse strings like "@skill: ui-consistency-auditor"
        const rawTriggers = triggersMatch[1].split(',').map(s => s.replace(/['"]/g, '').trim());
        rawTriggers.forEach(t => {
            cleanTriggers.push(t);
            if (t.startsWith('@skill:')) {
                skillsToMerge.push(t.split(':')[1].trim());
            }
        });
    }

    // 3. Fix the YAML Frontmatter (Antigravity 2.0 Standard)
    // We remove the 'triggers' line and append the triggers to the description
    let newFrontmatter = agentContent;
    const triggerString = `\n  Trigger words: @${agentName}, ${cleanTriggers.map(t => t.replace('@skill: ', '')).join(', ')}.`;

    // Replace the description with the description + trigger words, and delete the triggers array
    newFrontmatter = newFrontmatter.replace(/(description: .*)/, `$1${triggerString}`);
    newFrontmatter = newFrontmatter.replace(/triggers:\s*\[.*?\]\r?\n/, '');

    let finalContent = newFrontmatter;

    // 4. Merge the Skill content
    skillsToMerge.forEach(skillName => {
        const skillPath = path.join(skillsDir, skillName, 'SKILL.md');
        if (fs.existsSync(skillPath)) {
            const skillContent = fs.readFileSync(skillPath, 'utf8');

            // Strip the frontmatter off the skill file so we don't have double YAML blocks
            const strippedSkillContent = skillContent.replace(/---[\s\S]*?---/, '').trim();

            finalContent += `\n\n---\n\n## 🛠️ Integrated Skill: ${skillName}\n\n${strippedSkillContent}`;
            console.log(`   ↳ Merged skill: ${skillName}`);
        } else {
            console.warn(`   ⚠️ Warning: Could not find tool file at ${skillPath}`);
        }
    });

    // 5. Create the new standardized folder and write the file
    const newAgentDir = path.join(skillsDir, agentName);
    if (!fs.existsSync(newAgentDir)) {
        fs.mkdirSync(newAgentDir, { recursive: true });
    }

    fs.writeFileSync(path.join(newAgentDir, 'SKILL.md'), finalContent);
    console.log(`   ✅ Saved to .agents/skills/${agentName}/SKILL.md`);
});

console.log("\n🎉 Migration complete!");
console.log("You can now review the new folders in .agents/skills/. Once everything looks correct, you can safely delete the old .agents/agents/ directory and the standalone capability folders.");