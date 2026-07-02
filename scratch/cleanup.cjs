const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../DOCS/known_bugs.md');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Identify where Bug #36 details start
const bug36DetailStart = content.indexOf('### [Bug #36]');
if (bug36DetailStart === -1) {
  console.error("Could not find Bug #36 details section start!");
  process.exit(1);
}

// Extract the original content up to Bug #35
const originalContentUpto35 = content.substring(0, bug36DetailStart);

// 2. Parse all sections after Bug #35 in the current file
const restContent = content.substring(bug36DetailStart);
// Split sections by the signature "### [Bug #" (prefixed with a newline to match the first section)
const sections = ('\n' + restContent).split(/\n###\s+\[Bug\s+#/);

// Mapping of old bug numbers we want to keep to their new renumbered bug numbers and types
const keepMapping = {
  36: { newNum: 36, type: 'UI' },
  37: { newNum: 37, type: 'UI' },
  38: { newNum: 38, type: 'UI' },
  39: { newNum: 39, type: 'UI' },
  40: { newNum: 40, type: 'UI' },
  41: { newNum: 41, type: 'UI' },
  47: { newNum: 42, type: 'UI' },
  48: { newNum: 43, type: 'UI' },
  49: { newNum: 44, type: 'UI' },
  50: { newNum: 45, type: 'UI' },
  51: { newNum: 46, type: 'UI', titleOverride: 'Viewport-Relative Columns in TrainerPartyRoster.tsx (Container Query Gaps)' },
  52: { newNum: 47, type: 'UI', titleOverride: 'Monolithic Single-Column Layout in InventoryGrid.tsx (Container Query Gaps)' },
  53: { newNum: 48, type: 'UI', titleOverride: 'Hardcoded Columns in PCBoxGrid.tsx causing Slot Squishing' },
  54: { newNum: 49, type: 'UI', titleOverride: 'Tiny HP Incrementor/Decrementor Touch Target Sizes' },
  55: { newNum: 50, type: 'UI', titleOverride: 'Microscopic Stat Stage Reset Touch Target Sizes' },
  56: { newNum: 51, type: 'UI', titleOverride: 'Sub-Standard Touch Target Sizing in Navigation Presets & Toggles' },
  57: { newNum: 52, type: 'UI', titleOverride: 'Sub-Standard Touch Target Sizing in PCBoxGrid Toolbar Custom Buttons' },
  58: { newNum: 53, type: 'UI', titleOverride: 'Micro-Sized Sidebar Category Touch Target Controls' },
  59: { newNum: 54, type: 'UI', titleOverride: 'Below-Standard Sizing in Small Button Presets (size="sm")' },
  60: { newNum: 55, type: 'UI', titleOverride: 'Non-Existent Utility Class clamp-2 in ItemCard.tsx causing Text Overflow' },
  61: { newNum: 56, type: 'UI', titleOverride: 'Viewport-Driven Typography Scaling vs Panel Containment' },
  62: { newNum: 57, type: 'UI', titleOverride: 'Hardcoded Color Palette in DynamicRuleBuilder.tsx (Design Token Bypass)' },
  63: { newNum: 58, type: 'UI', titleOverride: 'Hardcoded Slot Backgrounds in PCBoxGrid.tsx (Design Token Bypass)' },
  64: { newNum: 59, type: 'UI', titleOverride: 'Unreferenced Spacing Variables in src/index.css' },
  65: { newNum: 60, type: 'UI', titleOverride: 'Missing Dialog Description Anchors in Modals' },
  66: { newNum: 61, type: 'arch', titleOverride: 'High-Frequency Rendering Degradation on Mouse Movement in TrainerManager.tsx' },
  67: { newNum: 62, type: 'arch', titleOverride: 'Asynchronous Firestore Subscription Memory Leak in PokemonCombatCard.tsx' },
  68: { newNum: 63, type: 'arch', titleOverride: 'Dynamic Homebrew Rules Cache Memory Leak in DMBattlePage.tsx' },
  69: { newNum: 64, type: 'arch', titleOverride: 'Missing Route-Level and Modal Code Splitting (Lazy Loading)' },
  70: { newNum: 65, type: 'arch', titleOverride: 'Lack of React Component Memoization on Heavy Cards and Grids' },
  71: { newNum: 66, type: 'arch', titleOverride: 'Cumulative Layout Shift (CLS) from Dynamic Sprite and Icon Assets' },
  72: { newNum: 67, type: 'arch', titleOverride: 'Dead UI Code / Uncontrolled Search Input in TrainerListSidebar.tsx' },
  76: { newNum: 68, type: 'bug', titleOverride: 'Outdated esbuild Compiler Dependency (DNS Rebinding Vulnerability)' },
  77: { newNum: 69, type: 'bug', titleOverride: 'Unrestricted Firebase API Key in GCP (Missing HTTP Referrer restrictions)' },
  78: { newNum: 70, type: 'bug', titleOverride: 'Divergent Double Capture Engines & Blind Species Capture Rates' },
  85: { newNum: 71, type: 'bug', titleOverride: 'Stat Stage Bounds Clamping Safeguards missing at runtime in VTT' }
};

const processedBugs = [];

sections.forEach(sec => {
  if (!sec.trim()) return;
  
  // Extract old bug number from the split section title
  const match = sec.match(/^(\d+)\]\s*(.*)/);
  if (!match) return;
  
  const oldNum = parseInt(match[1]);
  const restOfSection = match[2];
  
  if (keepMapping[oldNum]) {
    const config = keepMapping[oldNum];
    const lines = restOfSection.split('\n');
    const oldTitle = lines[0].trim();
    const body = lines.slice(1).join('\n').trim();
    
    const title = config.titleOverride || oldTitle;
    
    // Clean up body
    let cleanedBody = body;
    cleanedBody = cleanedBody.replace(/\*   Status:[\s\S]*?\*   Severity:.*?\n/gi, '');
    
    processedBugs.push({
      oldNum,
      newNum: config.newNum,
      title,
      type: config.type,
      body: cleanedBody
    });
  }
});

console.log(`Successfully parsed ${processedBugs.length} valid new bugs.`);

// Sort by new bug number
processedBugs.sort((a, b) => a.newNum - b.newNum);

// 3. Build details section additions
let detailsAdditions = '';
processedBugs.forEach(bug => {
  detailsAdditions += `\n### [Bug #${bug.newNum}] ${bug.title}\n\n`;
  detailsAdditions += `*   **Status:** \`DOCUMENTED (Awaiting Future Fix)\`\n`;
  
  let moduleName = 'VTT Client / State Management';
  if (bug.type === 'UI') moduleName = 'UI Components / Styling Layer';
  if (bug.type === 'arch') moduleName = 'Core Architecture / Performance';
  if (bug.title.toLowerCase().includes('firestore') || bug.title.toLowerCase().includes('api key')) moduleName = 'Security / Database Rules';
  if (bug.title.toLowerCase().includes('catch') || bug.title.toLowerCase().includes('stat')) moduleName = 'Math Engine / Gameplay Mechanics';
  
  detailsAdditions += `*   **Module:** ${moduleName}\n`;
  
  let severity = 'Minor';
  if (bug.title.toLowerCase().includes('critical') || bug.title.toLowerCase().includes('leak') || bug.title.toLowerCase().includes('security')) severity = 'Moderate';
  if (bug.title.toLowerCase().includes('uniqueness') || bug.title.toLowerCase().includes('clash') || bug.title.toLowerCase().includes('crash')) severity = 'Major';
  
  detailsAdditions += `*   **Severity:** ${severity}\n\n`;
  detailsAdditions += `${bug.body}\n\n---\n`;
});

// Add the original Summary of Accomplishments back at the end
const summarySection = `
## 🛠️ Summary of Accomplishments & Architectural Smells

### 1. Dual State Management Libraries
*   **Smell:** The application mixes **Zustand** (for Auth, Drag-and-Drop, and Theme stores) and **Redux Toolkit** (for Move/Item caches and Homebrew stores) in the same frontend architecture.
*   **Implication:** This divides the application state into two isolated systems, making debugging, global actions rollback (e.g., undo stacks), and synchronization unnecessarily complex.
*   **Recommendation:** Align on a single state management engine (Zustand is highly recommended for lightweight, performant interactive VTT flows).

### 2. High-Frequency Zustand Updates
*   **Smell:** Inside \`TrainerManager.tsx\`, the \`DragOverlay\` component registers a \`mousemove\` listener that triggers a Zustand state update (\`setMousePos\`) on every single pixel movement.
*   **Implication:** This forces multiple React virtual DOM reconciliations and re-renders per frame, causing potential UI lag and framerate drops on mobile/low-end systems.
*   **Recommendation:** Move drag offsets to direct CSS custom properties or manual DOM style refs using a React ref and \`requestAnimationFrame\`, bypassing the React state lifecycle entirely for mouse positioning.
`;

// 4. Reconstruct the original file up to Bug #35, but with updated Mermaid
const mermaidStart = originalContentUpto35.indexOf('```mermaid');
const mermaidEnd = originalContentUpto35.indexOf('```', mermaidStart + 10);

if (mermaidStart === -1 || mermaidEnd === -1) {
  console.error("Could not locate original Mermaid block!");
  process.exit(1);
}

// Generate new clean Mermaid diagram
let newMermaid = `\`\`\`mermaid
graph TD
    classDef bug fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#f8fafc;
    classDef UI fill:#1e3a8a,stroke:#3b82f6,stroke-width:2px,color:#f8fafc;
    classDef arch fill:#312e81,stroke:#6366f1,stroke-width:2px,color:#f8fafc;
    
    B1[Bug #1: Double-Faint Switch Glitch]:::bug
    B2[Bug #3: React Hydration Header Mismatch]:::UI
    B3[Bug #4: Broken Username Uniqueness Check]:::bug
    B4[Bug #5: Ephemeral PC Wallpaper Loss]:::bug
    B5[Bug #6: SPA State-Wiping Page Reloads]:::UI
    B6[Bug #7: Custom Type Offensive Lock]:::arch
    B7[Bug #8: Catch Formula NaN Crash Risk]:::bug
    B8[Bug #9: Empty Sprite Duplicate Network Call]:::UI
    B9[Bug #10: Undefined Permissions Lockout]:::bug
    B10[Bug #11: Broken Level Scaling in Combat Math]:::bug
    
    B11[Bug #12: Non-Functional Weather in Combat Math]:::bug
    B12[Bug #13: Crits Fail to Ignore Stat Stages]:::bug
    B13[Bug #14: Burn Fails to Reduce Physical Attack]:::bug
    B14[Bug #15: Flat HP Confusion Self-Damage]:::bug
    B15[Bug #16: Blown-Out Accuracy/Evasion Stage Math]:::bug
    B16[Bug #17: Broken Move Redirection on Faint]:::bug
    B17[Bug #18: Missing Target Defense Exceptions]:::bug
    B18[Bug #19: Manual Status Immobilization Overrides]:::bug
    B19[Bug #20: Hardcoded STAB Multipliers]:::bug
    B20[Bug #21: Sticky VTT Card Hover Actions]:::UI
    B21[Bug #22: Wide-Open Firestore Security Rules]:::bug
    B22[Bug #23: Playback Faint Mid-Round Action Loss]:::bug
    B23[Bug #24: Environmental Cleanup Faint Double Round Increment]:::bug
    B24[Bug #25: Stale Playback History Corruption]:::bug
    B25[Bug #26: Playback HUD Lockout / Hidden Preview Mode]:::UI
    B26[Bug #27: Move Name Replace Crash in TurnResolutionModal]:::bug
    B27[Bug #28: Missing Attack Target Redirection on Switch]:::bug
    B28[Bug #29: Timeline Alignment Shift on Mid-Round Switch/Faint]:::UI
    B29[Bug #30: React Fast Refresh Violations in PokemonCombatCard]:::UI
    B30[Bug #31: Prefer-Const Lint Violations in Engine Modules]:::bug
    B31[Bug #32: Legacy JavaScript File Parsing Failures in old_src]:::bug
    B32[Bug #33: Empty Sprite URL Browser Redundant Network Requests]:::UI
    B33[Bug #34: Shared Subscription Clash in useDynamicList]:::bug
    B34[Bug #35: Stale Filter Queries in useFirebaseCollection]:::bug
`;

// Add new bugs to Mermaid
processedBugs.forEach(bug => {
  let styleClass = ':::bug';
  if (bug.type === 'UI') styleClass = ':::UI';
  if (bug.type === 'arch') styleClass = ':::arch';
  
  newMermaid += `    B${bug.newNum}[Bug #${bug.newNum}: ${bug.title}]${styleClass}\n`;
});

newMermaid += '```';

// Construct final content
const finalContent = originalContentUpto35.substring(0, mermaidStart) +
                     newMermaid +
                     originalContentUpto35.substring(mermaidEnd + 3) +
                     detailsAdditions +
                     summarySection;

// Save file
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log("Rebuilt known_bugs.md successfully!");
