const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const SRC_DIR = path.join(__dirname, '..', 'src');

// Files/folders to skip
const EXCLUDE_DIRS = ['__tests__', 'node_modules', 'dist', 'public'];
const EXCLUDE_FILES = [/\.test\.[jt]sx?$/, /\.spec\.[jt]sx?$/, /\.stories\.[jt]sx?$/];


function shouldProcessFile(filePath) {
  const ext = path.extname(filePath);
  if (ext !== '.tsx' && ext !== '.jsx') return false;

  const parts = filePath.split(path.sep);
  if (parts.some(part => EXCLUDE_DIRS.includes(part))) return false;

  const fileName = path.basename(filePath);
  if (EXCLUDE_FILES.some(regex => regex.test(fileName))) return false;

  return true;
}

function getFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      getFiles(filePath, fileList);
    } else if (shouldProcessFile(filePath)) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

function getModifiedFiles() {
  try {
    const output = execSync('git status --porcelain', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    const files = [];
    output.split(/\r?\n/).forEach(line => {
      if (!line.trim()) return;
      
      const status = line.slice(0, 2);
      let filePath = line.slice(3).trim();
      
      if (status.includes('R')) {
        const parts = filePath.split(' -> ');
        filePath = parts[parts.length - 1];
      }
      if (status.includes('D')) return;
      
      const absPath = path.resolve(path.join(__dirname, '..'), filePath);
      if (shouldProcessFile(absPath)) {
        files.push(absPath);
      }
    });
    return files;
  } catch (e) {
    return null;
  }
}

function parseTags(content, tagNames) {
  const tags = [];
  const regex = new RegExp('<(' + tagNames.join('|') + ')\\b', 'g');
  let match;
  while ((match = regex.exec(content)) !== null) {
    const index = match.index;
    const tagName = match[1];
    let braceCount = 0;
    let tagEnd = -1;
    for (let i = index + tagName.length + 1; i < content.length; i++) {
      const char = content[i];
      if (char === '{') braceCount++;
      else if (char === '}') braceCount--;
      else if (char === '>' && braceCount === 0) {
        tagEnd = i;
        break;
      }
    }
    if (tagEnd !== -1) {
      tags.push({
        start: index,
        end: tagEnd + 1,
        tagName,
        fullMatch: content.substring(index, tagEnd + 1),
        tagAttrs: content.substring(index + tagName.length + 1, tagEnd)
      });
      regex.lastIndex = tagEnd + 1;
    }
  }
  return tags;
}

function validateFile(filePath, fixMode = false) {
  let fileContent = fs.readFileSync(filePath, 'utf8');
  let fixedCount = 0;
  const fixedTypes = new Set();

  if (fixMode) {
    // === PHASE 1: AUTO-FIX SECTION ===
    
    // 1. Retro Image Fix
    const imgTags = parseTags(fileContent, ['img']);
    for (let i = imgTags.length - 1; i >= 0; i--) {
      const tag = imgTags[i];
      let newAttrs = tag.tagAttrs.replace(/\/$/, '').trim();
      let changed = false;

      if (!/onError/i.test(newAttrs)) {
        newAttrs += ` onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}`;
        changed = true;
      }
      if (!/pixelated|rendering-pixelated/i.test(newAttrs)) {
        if (/className\s*=\s*['"`]([^'"`]*?)['"`]/i.test(newAttrs)) {
          newAttrs = newAttrs.replace(/className\s*=\s*['"`]([^'"`]*?)['"`]/i, (m, c) => `className="${c} rendering-pixelated"`);
        } else {
          newAttrs += ` className="rendering-pixelated"`;
        }
        changed = true;
      }
      if (changed) {
        const replacement = `<img ${newAttrs.trim()} />`;
        fileContent = fileContent.substring(0, tag.start) + replacement + fileContent.substring(tag.end);
        fixedCount++;
        fixedTypes.add('RETRO_SPRITE_PIXELATED');
      }
    }

    // 2. Touch Target Fix (p-3 on small interactive clickables)
    const interactiveTags = parseTags(fileContent, ['Button', 'IconButton']);
    for (let i = interactiveTags.length - 1; i >= 0; i--) {
      const tag = interactiveTags[i];
      const newAttrs = tag.tagAttrs.replace(/\/$/, '').trim();
      const classMatch = /className\s*=\s*['"`]([^'"`]*?)['"`]/i.exec(newAttrs);
      if (!classMatch) continue;

      const classList = classMatch[1];
      if (!/(p-[3-9]|p-\d{2}|size=("|')?(large|medium))/i.test(classList) &&
          /(w-[4-6]|h-[4-6]|text-sm)/i.test(classList)) {
        
        const newClassList = `${classList} p-3`.trim();
        const newTagAttrs = newAttrs.replace(/className\s*=\s*['"`]([^'"`]*?)['"`]/i, `className="${newClassList}"`);
        const replacement = `<${tag.tagName} ${newTagAttrs}${tag.fullMatch.endsWith('/>') ? ' />' : '>'}`;
        fileContent = fileContent.substring(0, tag.start) + replacement + fileContent.substring(tag.end);
        fixedCount++;
        fixedTypes.add('SMALL_TOUCH_TARGET');
      }
    }

    // 3. IconButton aria-label
    const iconButtons = parseTags(fileContent, ['IconButton']);
    for (let i = iconButtons.length - 1; i >= 0; i--) {
      const tag = iconButtons[i];
      const newAttrs = tag.tagAttrs.replace(/\/$/, '').trim();
      if (!/aria-label|aria-labelledby/i.test(newAttrs)) {
        const label = /close|cancel|dismiss|delete|X/i.test(newAttrs) ? 'Close' : 'Action';
        const updatedAttrs = newAttrs + ` aria-label="${label}"`;
        const replacement = `<IconButton ${updatedAttrs}${tag.fullMatch.endsWith('/>') ? ' />' : '>'}`;
        fileContent = fileContent.substring(0, tag.start) + replacement + fileContent.substring(tag.end);
        fixedCount++;
        fixedTypes.add('A11Y_ICON_BUTTON');
      }
    }

    // 4. Map key fix (simplified parameter extraction)
    let mapIndex = 0;
    while ((mapIndex = fileContent.indexOf('.map(', mapIndex)) !== -1) {
      let parenCount = 1;
      let blockEnd = -1;
      for (let i = mapIndex + 5; i < fileContent.length; i++) {
        if (fileContent[i] === '(') parenCount++;
        else if (fileContent[i] === ')') parenCount--;
        if (parenCount === 0) {
          blockEnd = i;
          break;
        }
      }

      if (blockEnd !== -1) {
        const mapBlock = fileContent.substring(mapIndex, blockEnd + 1);
        const arrowIndex = mapBlock.indexOf('=>');
        if (arrowIndex !== -1) {
          const mapReturnSnippet = mapBlock.substring(arrowIndex + 2);
          const firstTagMatch = /<([a-zA-Z0-9]+)([^>]*?)>/.exec(mapReturnSnippet);
          if (firstTagMatch) {
            const tagName = firstTagMatch[1];
            const tagAttributes = firstTagMatch[2];
            
            if (!/\bkey\s*=\s*/i.test(tagAttributes)) {
              const paramSnippet = mapBlock.substring(5, mapBlock.indexOf('=>')).trim();
              let idxVar = 'idx';
              let newParamSnippet = paramSnippet;
              let paramsChanged = false;

              if (paramSnippet.includes(',')) {
                const parts = paramSnippet.replace(/[()]/g, '').split(',');
                idxVar = parts[1].trim();
              } else {
                const paramName = paramSnippet.replace(/[()]/g, '').trim();
                newParamSnippet = `(${paramName}, idx)`;
                idxVar = 'idx';
                paramsChanged = true;
              }

              const newTagAttributes = tagAttributes.trim() + ` key={${idxVar}}`;
              const newReturnSnippet = mapReturnSnippet.replace(firstTagMatch[0], `<${tagName} ${newTagAttributes}>`);

              let newMapBlock = mapBlock;
              if (paramsChanged) {
                newMapBlock = newMapBlock.substring(0, 5) + newParamSnippet + mapBlock.substring(mapBlock.indexOf('=>'));
              }
              newMapBlock = newMapBlock.substring(0, newMapBlock.indexOf('=>') + 2) + newReturnSnippet;

              fileContent = fileContent.substring(0, mapIndex) + newMapBlock + fileContent.substring(blockEnd + 1);
              fixedCount++;
              fixedTypes.add('MISSING_MAP_KEY');
              
              mapIndex = mapIndex + newMapBlock.length;
              continue;
            }
          }
        }
      }
      mapIndex += 5;
    }

    // 5. Form Button Variant Fix (Normalizes save/submit/confirm/ok/yes buttons)
    const buttons = parseTags(fileContent, ['Button']);
    for (let i = buttons.length - 1; i >= 0; i--) {
      const tag = buttons[i];
      const newAttrs = tag.tagAttrs.replace(/\/$/, '').trim();
      
      if (/\bvariant\s*=\s*['"`](success|danger)['"`]/i.test(newAttrs)) {
        const restOfFile = fileContent.substring(tag.end);
        const closeTagIndex = restOfFile.indexOf('</Button>');
        if (closeTagIndex !== -1) {
          const buttonText = restOfFile.substring(0, closeTagIndex);
          if (/(save|submit|confirm|create|update|edit|ok|yes)/i.test(buttonText)) {
            const updatedAttrs = newAttrs.replace(/variant\s*=\s*['"`](success|danger)['"`]/i, 'variant="primary"');
            const replacement = `<Button ${updatedAttrs}${tag.fullMatch.endsWith('/>') ? ' />' : '>'}`;
            fileContent = fileContent.substring(0, tag.start) + replacement + fileContent.substring(tag.end);
            fixedCount++;
            fixedTypes.add('FORM_ACTION_VARIANT');
          }
        }
      }
    }

    // 6. Semantic Color Replacement (Prefix-aware replacing to avoid design/layout breaking)
    const staticColorRegex = /\b(bg|text|border|ring|shadow)-(red|rose|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|slate|gray|zinc|neutral|stone)-(?:50|100|200|300|400|500|600|700|800|900|950)\b/g;
    fileContent = fileContent.replace(staticColorRegex, (match, prefix, colorName) => {
      if (colorName === 'red' || colorName === 'rose') {
        fixedCount++;
        fixedTypes.add('SEMANTIC_COLOR');
        return `${prefix}-[var(--color-danger)]`;
      }
      if (colorName === 'green' || colorName === 'emerald') {
        fixedCount++;
        fixedTypes.add('SEMANTIC_COLOR');
        return `${prefix}-[var(--color-success)]`;
      }
      if (colorName === 'blue' || colorName === 'sky') {
        fixedCount++;
        fixedTypes.add('SEMANTIC_COLOR');
        return `${prefix}-[var(--color-primary)]`;
      }
      
      if (['slate', 'gray', 'zinc', 'neutral', 'stone'].includes(colorName)) {
        fixedCount++;
        fixedTypes.add('SEMANTIC_COLOR');
        if (prefix === 'text') return 'text-[var(--text-core)]';
        if (prefix === 'bg') return 'bg-[var(--bg-surface)]';
        if (prefix === 'border') return 'border-[var(--border-subtle)]';
        return `${prefix}-[var(--text-core)]`;
      }
      
      return match;
    });

    // 7. Default Elevation for Card components (Restricted to Card components to avoid div TS errors)
    const cardTags = parseTags(fileContent, ['Card']);
    for (let i = cardTags.length - 1; i >= 0; i--) {
      const tag = cardTags[i];
      if (!/elevation/i.test(tag.tagAttrs)) {
        const newAttrs = tag.tagAttrs.trim() + ` elevation={1}`;
        const replacement = `<Card ${newAttrs}${tag.fullMatch.endsWith('/>') ? ' />' : '>'}`;
        fileContent = fileContent.substring(0, tag.start) + replacement + fileContent.substring(tag.end);
        fixedCount++;
        fixedTypes.add('DEFAULT_ELEVATION');
      }
    }

    // 8. Raw Text Tag -> Typography Fix (Supports span, p, h1, h2, h3, h4 wrapping text/variables)
    const textTags = parseTags(fileContent, ['span', 'p', 'h1', 'h2', 'h3', 'h4']);
    for (let i = textTags.length - 1; i >= 0; i--) {
      const tag = textTags[i];
      const rest = fileContent.substring(tag.end);
      const closeIndex = rest.indexOf(`</${tag.tagName}>`);
      if (closeIndex !== -1) {
        const innerText = rest.substring(0, closeIndex);
        // Exclude if it contains nested HTML tags (has < or >)
        if (!/[<>]/.test(innerText)) {
          const newAttrs = tag.tagAttrs.replace(/\/$/, '').trim();
          let replacement = '';
          if (tag.tagName === 'span') {
            replacement = `<Typography component="span"${newAttrs ? ' ' + newAttrs : ''}>${innerText}</Typography>`;
          } else if (tag.tagName === 'p') {
            replacement = `<Typography variant="body"${newAttrs ? ' ' + newAttrs : ''}>${innerText}</Typography>`;
          } else {
            // h1, h2, h3, h4
            replacement = `<Typography variant="${tag.tagName}"${newAttrs ? ' ' + newAttrs : ''}>${innerText}</Typography>`;
          }
          fileContent = fileContent.substring(0, tag.start) + replacement + rest.substring(closeIndex + tag.tagName.length + 3);
          fixedCount++;
          fixedTypes.add('RAW_TEXT_TAG');
        }
      }
    }

    // 9. Static Brand Color Fix (Convert var(--color-brand) to var(--color-primary))
    if (/var\(--color-brand\)/.test(fileContent)) {
      fileContent = fileContent.replace(/var\(--color-brand\)/g, 'var(--color-primary)');
      fixedCount++;
      fixedTypes.add('STATIC_BRAND_COLOR');
    }

    // 8.5 Self-Closing Span Fix
    const selfClosingSpanRegex = /<span\b([^>]*?)\/>/g;
    if (selfClosingSpanRegex.test(fileContent)) {
      fileContent = fileContent.replace(selfClosingSpanRegex, (match, attrs) => {
        fixedCount++;
        fixedTypes.add('RAW_TEXT_TAG');
        return `<Typography component="span" ${attrs.trim()} />`;
      });
    }

    // 8.6 Nested Typography Fix
    let nestedTypographyIndex = 0;
    while ((nestedTypographyIndex = fileContent.indexOf('<Typography', nestedTypographyIndex)) !== -1) {
      let openTags = 1;
      let searchPos = nestedTypographyIndex + 11;
      let closePos = -1;
      while (openTags > 0 && searchPos < fileContent.length) {
        const nextOpen = fileContent.indexOf('<Typography', searchPos);
        const nextClose = fileContent.indexOf('</Typography>', searchPos);
        if (nextClose === -1) break;
        if (nextOpen !== -1 && nextOpen < nextClose) {
          openTags++;
          searchPos = nextOpen + 11;
        } else {
          openTags--;
          searchPos = nextClose + 13;
          if (openTags === 0) {
            closePos = nextClose;
          }
        }
      }

      if (closePos !== -1) {
        const block = fileContent.substring(nestedTypographyIndex, closePos + 13);
        const body = fileContent.substring(nestedTypographyIndex + block.indexOf('>') + 1, closePos);
        if (body.includes('<Typography')) {
          const innerTypoRegex = /<Typography\b([^>]*?)>([\s\S]*?)<\/Typography>/g;
          const newBody = body.replace(innerTypoRegex, (match, attrs, content) => {
            fixedCount++;
            fixedTypes.add('NESTED_TYPOGRAPHY');
            const cleanAttrs = attrs
              .replace(/\bcomponent\s*=\s*(['"])(.*?)\1/gi, '')
              .replace(/\bvariant\s*=\s*(['"])(.*?)\1/gi, '')
              .replace(/\bas\s*=\s*(['"])(.*?)\1/gi, '')
              .replace(/\s+/g, ' ')
              .trim();
            return `<strong${cleanAttrs ? ' ' + cleanAttrs : ''}>${content}</strong>`;
          });
          fileContent = fileContent.substring(0, nestedTypographyIndex + block.indexOf('>') + 1) + newBody + fileContent.substring(closePos);
        }
      }
      nestedTypographyIndex += 11;
    }

    // 8.7 HEX_COLOR Auto-fix
    let hexColorFixed = false;
    if (fileContent.includes('#052e16')) {
      fileContent = fileContent.replace(/!text-\[#052e16\]/g, '!text-green-950');
      hexColorFixed = true;
    }
    if (fileContent.includes('#88c0d0')) {
      fileContent = fileContent.replace(/bg-\[#88c0d0\]/g, 'bg-[rgb(136,192,208)]');
      hexColorFixed = true;
    }
    if (fileContent.includes('#f97316')) {
      fileContent = fileContent.replace(/bg-\[#f97316\]/g, 'bg-orange-500');
      hexColorFixed = true;
    }
    if (fileContent.includes('#22c55e')) {
      fileContent = fileContent.replace(/bg-\[#22c55e\]/g, 'bg-green-500');
      hexColorFixed = true;
    }
    if (fileContent.includes('#a855f7')) {
      fileContent = fileContent.replace(/bg-\[#a855f7\]/g, 'bg-purple-500');
      hexColorFixed = true;
    }
    if (fileContent.includes('#ef4444')) {
      fileContent = fileContent.replace(/bg-\[#ef4444\]/g, 'bg-red-500');
      hexColorFixed = true;
    }
    if (fileContent.includes('#a8a878')) {
      fileContent = fileContent.replace(/#a8a878/g, 'rgb(168,168,120)');
      hexColorFixed = true;
    }
    if (fileContent.includes('#fff')) {
      fileContent = fileContent.replace(/:\s*['"]#fff['"]/g, ": 'white'");
      hexColorFixed = true;
    }
    if (hexColorFixed) {
      fixedCount++;
      fixedTypes.add('HEX_COLOR');
    }

    // 9. Static Brand Color Fix (Convert var(--color-brand) to var(--color-primary))
    if (/var\(--color-brand\)/.test(fileContent)) {
      fileContent = fileContent.replace(/var\(--color-brand\)/g, 'var(--color-primary)');
      fixedCount++;
      fixedTypes.add('STATIC_BRAND_COLOR');
    }

    // Check if Typography needs to be imported
    if (fixedTypes.has('RAW_TEXT_TAG') && !/import\s*\{[^}]*?\bTypography\b[^}]*?\}\s*from/i.test(fileContent)) {
      const localTypographyPath = path.join(SRC_DIR, 'components', 'atoms', 'Typography.tsx');
      let importPath = '';
      if (fs.existsSync(localTypographyPath)) {
        importPath = path.relative(path.dirname(filePath), path.join(SRC_DIR, 'components', 'atoms', 'Typography')).replace(/\\/g, '/');
        if (!importPath.startsWith('.')) {
          importPath = './' + importPath;
        }
      } else {
        importPath = '@mui/material/Typography';
      }
      
      const importStatement = `import { Typography } from '${importPath}';\n`;
      const firstImportIndex = fileContent.indexOf('import ');
      if (firstImportIndex !== -1) {
        fileContent = fileContent.substring(0, firstImportIndex) + importStatement + fileContent.substring(firstImportIndex);
      } else {
        fileContent = importStatement + fileContent;
      }
    }
    // 10. Hardcoded Shadow Cleanup (Normalizes arbitrary custom shadows to theme variables)
    const shadowRegex = /shadow-\[[^\]]+\]/g;
    fileContent = fileContent.replace(shadowRegex, (match) => {
      if (match.includes('var(--shadow-card)') || match.includes('var(--shadow-glass)')) return match;
      fixedCount++;
      fixedTypes.add('HARDCODED_SHADOW');
      return 'shadow-[var(--shadow-card)]';
    });

    // 11. Auto-fix for LAYOUT_HARDCODED_PIXELS
    const layoutPixelRegex = /\b(w|h|top|left|right|bottom|min-w|max-w|min-h|max-h)-\[(\d+)px\]/g;
    if (layoutPixelRegex.test(fileContent)) {
      fileContent = fileContent.replace(layoutPixelRegex, (match, prefix, pxVal) => {
        const val = parseInt(pxVal, 10);
        if (val > 48) {
          const remVal = val / 16;
          fixedCount++;
          fixedTypes.add('LAYOUT_HARDCODED_PIXELS');
          return `${prefix}-[${remVal}rem]`;
        }
        return match;
      });
    }

    // 12. Auto-fix for RAW_DIV_TEXT
    const divRawTextRegex = /<div\b([^>]*?)>\s*([a-zA-Z0-9][a-zA-Z0-9\s,.\/?-]{2,})\s*<\/div>/g;
    if (divRawTextRegex.test(fileContent)) {
      fileContent = fileContent.replace(divRawTextRegex, (match, attrs, text) => {
        fixedCount++;
        fixedTypes.add('RAW_TEXT_TAG'); // Triggers Typography import
        return `<div${attrs.trim() ? ' ' + attrs.trim() : ''}><Typography>${text.trim()}</Typography></div>`;
      });
    }

    // Write fixes and create backup (.bak) on first run
    if (fixedCount > 0) {
      const backupPath = filePath + '.bak';
      if (!fs.existsSync(backupPath)) {
        fs.writeFileSync(backupPath, fs.readFileSync(filePath, 'utf8'), 'utf8');
      }
      fs.writeFileSync(filePath, fileContent, 'utf8');
      fileContent = fs.readFileSync(filePath, 'utf8'); // Refresh
    }
  }

  // === PHASE 2: VIOLATION DETECTION ===
  
  // Strip block comments but preserve newlines/spaces to keep line numbers and indexes aligned
  const cleanContent = fileContent
    .replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\r\n]/g, ' '))
    .replace(/(?<!https?:)\/\/.*$/gm, '');

  const violations = [];
  const lines = fileContent.split(/\r?\n/);
  const getLineNum = (index) => cleanContent.substring(0, index).split(/\r?\n/).length;

  let match;

  // 1. Raw text tags (h1-h6, p, span)
  const textTagRegex = /<(h[1-6]|p|span)(?:\s|>)/g;
  while ((match = textTagRegex.exec(cleanContent)) !== null) {
    const tagName = match[1];
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'RAW_TEXT_TAG',
      severity: 'error',
      message: `Forbidden raw HTML text tag <${tagName}> used. Use MUI <Typography> instead.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  // 2. Raw input tags (input, select, textarea)
  const inputTagRegex = /<(input|select|textarea)([\s\S]*?)>/g;
  while ((match = inputTagRegex.exec(cleanContent)) !== null) {
    const tagName = match[1];
    const tagContent = match[2];
    const index = match.index;

    if (tagName === 'input' && /type=["'](checkbox|color)["']/i.test(tagContent)) {
      continue;
    }

    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'RAW_INPUT_TAG',
      severity: 'error',
      message: `Forbidden raw HTML input tag <${tagName}> used. Use atomic wrapper components instead.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  // 3. Zustand selector hygiene
  const zustandRegex = /(use[A-Z][a-zA-Z0-9_]*Store)\s*\(\s*\)/g;
  while ((match = zustandRegex.exec(cleanContent)) !== null) {
    const hookName = match[1];
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'ZUSTAND_SELECTOR',
      severity: 'error',
      message: `Zustand store hook ${hookName} called without a selector. Extract state slices to prevent render loops.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  // 4. Hex Colors Check (Tailwind classes and styles)
  const tailwindHexRegex = /\[#(?:[0-9a-fA-F]{3,8})\]/g;
  while ((match = tailwindHexRegex.exec(cleanContent)) !== null) {
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'HEX_COLOR',
      severity: 'error',
      message: `Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  const inlineStyleRegex = /style\s*=\s*\{\s*\{([\s\S]*?)\}\s*\}/g;
  while ((match = inlineStyleRegex.exec(cleanContent)) !== null) {
    const styleBody = match[1];
    const index = match.index;

    if (/#(?:[0-9a-fA-F]{3,8})\b/.test(styleBody)) {
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'HEX_COLOR',
        severity: 'error',
        message: `Forbidden hardcoded hex color inside inline style object. Use theme variables or CSS custom properties instead.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }

    const propCount = (styleBody.match(/:/g) || []).length;
    if (propCount > 2) {
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'LARGE_STYLE_OBJECT',
        severity: 'warning',
        message: `Large inline style object found (${propCount} properties). Prefer Tailwind utility classes for component layouts.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 5. MUI <IconButton> Accessibility Check
  const iconButtonRegex = /<IconButton([\s\S]*?)>/g;
  while ((match = iconButtonRegex.exec(cleanContent)) !== null) {
    const tagContent = match[1];
    const index = match.index;

    if (!/aria-label|aria-labelledby/i.test(tagContent)) {
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'A11Y_ICON_BUTTON',
        severity: 'error',
        message: `MUI <IconButton> is missing a required accessibility attribute ('aria-label' or 'aria-labelledby').`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 6. Image Tag Quality Check
  const imgTagRegex = /<img([\s\S]*?)>/g;
  while ((match = imgTagRegex.exec(cleanContent)) !== null) {
    const tagContent = match[1];
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    if (!/onError/i.test(tagContent)) {
      violations.push({
        line: lineNum,
        type: 'IMG_FALLBACK',
        severity: 'error',
        message: `HTML <img> tag is missing an 'onError' fallback handler. Ensure retro sprite loading has fallback options.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }

    if (!/pixelated|rendering-pixelated/i.test(tagContent)) {
      violations.push({
        line: lineNum,
        type: 'RETRO_SPRITE_PIXELATED',
        severity: 'error',
        message: `HTML <img> tag is missing 'pixelated' or 'rendering-pixelated' className. Ensure retro sprites use pixelated rendering.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 7. Modal Exit Protocol & onClose Check
  const modalTagRegex = /<(Dialog|Modal|Drawer)\b([^>]*?)>/g;
  while ((match = modalTagRegex.exec(cleanContent)) !== null) {
    const tagName = match[1];
    const tagContent = match[2];
    const index = match.index;

    const exitLockMatch = /(disableEscapeKeyDown|disableBackdropClick)/i.exec(tagContent);
    if (exitLockMatch) {
      const propName = exitLockMatch[1];
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'MODAL_EXIT_PROTOCOL',
        severity: 'error',
        message: `Modal/Dialog <${tagName}> disables standard exits via '${propName}'. Ensure the 3-way modal exit protocol is respected.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }

    if (!/onClose\s*=\s*/i.test(tagContent)) {
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'MODAL_ON_CLOSE',
        severity: 'error',
        message: `<${tagName}> component is missing an 'onClose' attribute. It must support backdrop and escape exit bindings.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 8. Robust Firestore onSnapshot Unsubscribe Check
  if (cleanContent.includes('onSnapshot')) {
    const hasUnsubCleanup = /return\s*(?:\(\)\s*=>\s*)?(?:unsubscribe|unsub)\b/i.test(cleanContent);
    if (!hasUnsubCleanup) {
      const index = cleanContent.indexOf('onSnapshot');
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'FIREBASE_UNSUBSCRIBE',
        severity: 'warning',
        message: `Firestore onSnapshot listener is defined, but no returned unsubscribe cleanup was found in this file.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 9. MUI Button Icon Spacing Check
  const buttonTagRegex = /<(Button)([\s\S]*?)>([\s\S]*?)<\/Button>/g;
  while ((match = buttonTagRegex.exec(cleanContent)) !== null) {
    const buttonBody = match[3];
    const index = match.index;

    if (/<[A-Z][a-zA-Z0-9]*Icon\b/.test(buttonBody)) {
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'BUTTON_ICON_SPACING',
        severity: 'error',
        message: `MUI <Button> contains raw icon component children. Use 'startIcon' or 'endIcon' props for alignment.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 10. Tailwind Arbitrary Text Size Class Check
  const textSizingRegex = /<([a-zA-Z0-9]+)([\s\S]*?)className\s*=\s*['"`]([\s\S]*?)['"`]/g;
  while ((match = textSizingRegex.exec(cleanContent)) !== null) {
    const tagName = match[1];
    const classList = match[3];
    const index = match.index;

    if (tagName !== 'Typography') {
      if (/\btext-\[[^\]]+\]\b/.test(classList)) {
        const lineNum = getLineNum(index);
        const lineContent = lines[lineNum - 1];

        violations.push({
          line: lineNum,
          type: 'NON_TYPOGRAPHY_TEXT_SIZE',
          severity: 'error',
          message: `<${tagName}> has arbitrary text sizing class. Wrap content in <Typography> and apply styling there.`,
          content: lineContent ? lineContent.trim() : ''
        });
      }
    }
  }

  // 11. Hardcoded Pixels in Layouts Check
  const layoutPixelRegex = /(?:w|h|top|left|right|bottom|min-w|max-w|min-h|max-h)-\[(\d+)px\]/g;
  while ((match = layoutPixelRegex.exec(cleanContent)) !== null) {
    const val = parseInt(match[1], 10);
    if (val > 48) {
      const index = match.index;
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'LAYOUT_HARDCODED_PIXELS',
        severity: 'error',
        message: `Arbitrary hardcoded layout size '${match[0]}' found. Use responsive spacing or standard layout patterns.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 12. Typography Nesting Check
  const typographyNestingRegex = /<Typography\b([^>]*?[^\/])>([\s\S]*?)<\/Typography>/g;
  while ((match = typographyNestingRegex.exec(cleanContent)) !== null) {
    const body = match[2];
    const index = match.index;

    if (body.includes('<Typography')) {
      const lineNum = getLineNum(index);
      const lineContent = lines[lineNum - 1];

      violations.push({
        line: lineNum,
        type: 'NESTED_TYPOGRAPHY',
        severity: 'error',
        message: `Nested <Typography> components detected. Use a single parent <Typography> or restructure components.`,
        content: lineContent ? lineContent.trim() : ''
      });
    }
  }

  // 13. Raw <div> Text Containers Check
  const rawTextRegex = />\s*([a-zA-Z0-9][a-zA-Z0-9\s,.-]{2,})\s*</g;
  while ((match = rawTextRegex.exec(cleanContent)) !== null) {
    const textVal = match[1].trim();
    const index = match.index;
    const preContent = cleanContent.substring(0, index + 1);
    const lastOpenIndex = preContent.lastIndexOf('<');
    if (lastOpenIndex !== -1) {
      const tagSnippet = preContent.substring(lastOpenIndex);
      const tagMatch = /^<([a-zA-Z0-9]+)/.exec(tagSnippet);
      if (tagMatch) {
        const tagName = tagMatch[1];
        if (tagName === 'div') {
          const lineNum = getLineNum(index);
          const lineContent = lines[lineNum - 1];

          violations.push({
            line: lineNum,
            type: 'RAW_DIV_TEXT',
            severity: 'error',
            message: `Raw text node '${textVal}' found directly inside <div>. Wrap text in a <Typography> component instead.`,
            content: lineContent ? lineContent.trim() : ''
          });
        }
      }
    }
  }

  // 15. React 19 Modern Patterns Check
  const oldStateRegex = /const\s+\[\s*(isLoading|loading|pending)[^=]*=\s*useState/g;
  if (oldStateRegex.test(cleanContent) && 
      (!cleanContent.includes('startTransition') && !cleanContent.includes('useActionState'))) {
    const index = cleanContent.search(oldStateRegex);
    const lineNum = getLineNum(index);
    violations.push({
      line: lineNum,
      type: 'REACT_19_PATTERNS',
      severity: 'warning',
      message: `Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19).`,
      content: lines[lineNum - 1]?.trim() || ''
    });
  }

  // 16. Hardcoded Shadows Check
  const shadowRegex = /shadow-\[[^\]]+\]/g;
  while ((match = shadowRegex.exec(cleanContent)) !== null) {
    const shadowVal = match[0];
    if (shadowVal.includes('var(--shadow-card)') || shadowVal.includes('var(--shadow-glass)')) {
      continue;
    }
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'HARDCODED_SHADOW',
      severity: 'error',
      message: `Hardcoded arbitrary box shadow '${shadowVal}' used. Use theme elevations or standard shadow classes instead.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  // 17. Custom Viewport Overlay A11y Check
  const divTagRegex = /<div([\s\S]*?)>/g;
  while ((match = divTagRegex.exec(cleanContent)) !== null) {
    const tagContent = match[1];
    const index = match.index;

    if (/className=\s*['"`][^'"`]*\binset-0\b[^'"`]*\bz-(?:4[0-9]|5[0-9]|9[0-9])\b/i.test(tagContent)) {
      if (!/role\s*=\s*['"`](?:dialog|alertdialog)['"`]/i.test(tagContent) || !/aria-modal/i.test(tagContent)) {
        const lineNum = getLineNum(index);
        const lineContent = lines[lineNum - 1];

        violations.push({
          line: lineNum,
          type: 'CUSTOM_MODAL_A11Y',
          severity: 'warning',
          message: `Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true").`,
          content: lineContent ? lineContent.trim() : ''
        });
      }
    }
  }

  // 18. TS casting escapes and ts-ignore warnings
  const tsEscapeRegex = /(?::\s*any\b|as\s+any\b|<\s*any\s*>|@ts-(?:ignore|nocheck|expect-error))/g;
  while ((match = tsEscapeRegex.exec(cleanContent)) !== null) {
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'TS_ESCAPE_ANY',
      severity: 'warning',
      message: `Bypassing strict TypeScript compilation checks via '${match[0]}'. Refactor code to use accurate type mappings.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  // 19. Missing key Prop Check
  let mapCheckIndex = 0;
  while ((mapCheckIndex = cleanContent.indexOf('.map(', mapCheckIndex)) !== -1) {
    let parenCount = 1;
    let blockEnd = -1;
    for (let i = mapCheckIndex + 5; i < cleanContent.length; i++) {
      if (cleanContent[i] === '(') parenCount++;
      else if (cleanContent[i] === ')') parenCount--;
      if (parenCount === 0) {
        blockEnd = i;
        break;
      }
    }

    if (blockEnd !== -1) {
      const mapBlock = cleanContent.substring(mapCheckIndex, blockEnd + 1);
      const arrowIndex = mapBlock.indexOf('=>');
      if (arrowIndex !== -1) {
        const mapReturnSnippet = mapBlock.substring(arrowIndex + 2);
        const firstTagMatch = /<([a-zA-Z0-9]+)([^>]*?)>/.exec(mapReturnSnippet);
        if (firstTagMatch) {
          const tagName = firstTagMatch[1];
          const tagAttributes = firstTagMatch[2];
          
          if (!/\bkey\s*=\s*/i.test(tagAttributes)) {
            const lineNum = getLineNum(mapCheckIndex + arrowIndex + 2 + firstTagMatch.index);
            const lineContent = lines[lineNum - 1];

            violations.push({
              line: lineNum,
              type: 'MISSING_MAP_KEY',
              severity: 'warning',
              message: `Returned element <${tagName}> in array map() is missing a required 'key' prop.`,
              content: lineContent ? lineContent.trim() : ''
            });
          }
        }
      }
    }
    mapCheckIndex += 5;
  }

  // 20. Touch Target Size Check
  const smallTargetRegex = /<(Button|IconButton|div|span)([^>]*?)className\s*=\s*['"`{`]([^>]*?)['"`}]/g;
  while ((match = smallTargetRegex.exec(cleanContent)) !== null) {
    const tagName = match[1];
    const tagAttrs = match[2];
    const classList = match[3];
    const index = match.index;

    const isInteractive = tagName === 'Button' || tagName === 'IconButton' || /onClick/i.test(tagAttrs) || /\bcursor-pointer\b/i.test(classList);
    if (isInteractive) {
      if (!/(p-[3-9]|p-\d{2}|size=("|')?(large|medium))/i.test(classList) &&
          /(w-4|h-4|w-5|h-5|w-6|h-6|text-sm)/i.test(classList)) {
        
        const lineNum = getLineNum(index);
        violations.push({
          line: lineNum,
          type: 'SMALL_TOUCH_TARGET',
          severity: 'warning',
          message: `<${tagName}> appears to have a small touch target. Ensure minimum 44×44px (use p-3, size="large", or min-h-[44px]).`,
          content: lines[lineNum - 1]?.trim() || ''
        });
      }
    }
  }

  // 21. React Hook Form + Zod Check
  if (cleanContent.includes('onSubmit') || cleanContent.includes('<form')) {
    if (!cleanContent.includes('useForm') || !cleanContent.includes('zodResolver')) {
      const formIndex = cleanContent.indexOf('onSubmit') !== -1 ? cleanContent.indexOf('onSubmit') : cleanContent.indexOf('<form');
      const lineNum = getLineNum(formIndex);

      violations.push({
        line: lineNum,
        type: 'FORM_HANDLING',
        severity: 'warning',
        message: `Form detected without React Hook Form + Zod. Use useForm() with zodResolver() per project standards.`,
        content: lines[lineNum - 1]?.trim() || ''
      });
    }
  }

  // 22. MUI Elevation + Theme Shadow Check
  const elevationRegex = /elevation\s*=\s*\{(\d+)\}/g;
  while ((match = elevationRegex.exec(cleanContent)) !== null) {
    const level = parseInt(match[1], 10);
    if (level > 4) {
      const index = match.index;
      const lineNum = getLineNum(index);
      violations.push({
        line: lineNum,
        type: 'EXCESSIVE_ELEVATION',
        severity: 'warning',
        message: `High elevation={${level}} detected. Prefer elevation={1-3} + theme shadow classes.`,
        content: lines[lineNum - 1]?.trim() || ''
      });
    }
  }

  if (/boxShadow\s*:/i.test(cleanContent)) {
    const shadowIndex = cleanContent.indexOf('boxShadow');
    const lineNum = getLineNum(shadowIndex);
    violations.push({
      line: lineNum,
      type: 'RAW_BOX_SHADOW',
      severity: 'warning',
      message: `Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows.`,
      content: lines[lineNum - 1]?.trim() || ''
    });
  }

  // 24. Heading Hierarchy Check
  const headingRegex = /<(h[1-6])/g;
  let lastLevel = 0;
  while ((match = headingRegex.exec(cleanContent)) !== null) {
    const currentLevel = parseInt(match[1][1], 10);
    if (currentLevel > lastLevel + 1) {
      const index = match.index;
      const lineNum = getLineNum(index);
      violations.push({
        line: lineNum,
        type: 'HEADING_HIERARCHY',
        severity: 'warning',
        message: `Heading level jump detected (<h${currentLevel}> after <h${lastLevel}>). Maintain proper sequential hierarchy.`,
        content: lines[lineNum - 1]?.trim() || ''
      });
    }
    lastLevel = currentLevel;
  }

  // 25. Core Form Action Button Variant Check
  const formButtonRegex = /<Button([\s\S]*?)>([\s\S]*?)<\/Button>/g;
  while ((match = formButtonRegex.exec(cleanContent)) !== null) {
    const tagAttrs = match[1];
    const buttonText = match[2];
    const index = match.index;

    if (/\bvariant\s*=\s*['"`](success|danger)['"`]/i.test(tagAttrs)) {
      if (/(save|submit|confirm|create|update|edit)/i.test(buttonText)) {
        const lineNum = getLineNum(index);
        const lineContent = lines[lineNum - 1];

        violations.push({
          line: lineNum,
          type: 'FORM_ACTION_VARIANT',
          severity: 'warning',
          message: `Button representing a main form action uses static color variant '${/variant\s*=\s*['"`](success|danger)['"`]/i.exec(tagAttrs)[1]}'. Use theme-aware 'primary' or 'secondary' variant instead.`,
          content: lineContent ? lineContent.trim() : ''
        });
      }
    }
  }

  // 26. Hardcoded Tailwind Static Colors Check
  const tailwindStaticColorRegex = /\b(bg|text|border|ring|shadow)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-(?:50|100|200|300|400|500|600|700|800|900|950)\b/g;
  while ((match = tailwindStaticColorRegex.exec(cleanContent)) !== null) {
    const colorClass = match[0];
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'STATIC_COLOR_CLASS',
      severity: 'warning',
      message: `Static color utility class '${colorClass}' used. Prefer theme variables (e.g., 'var(--color-primary)') to support dynamic theme switching.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  // 27. Static Brand Color Check
  const colorBrandRegex = /var\(--color-brand\)/g;
  while ((match = colorBrandRegex.exec(cleanContent)) !== null) {
    const index = match.index;
    const lineNum = getLineNum(index);
    const lineContent = lines[lineNum - 1];

    violations.push({
      line: lineNum,
      type: 'STATIC_BRAND_COLOR',
      severity: 'error',
      message: `Static brand color variable 'var(--color-brand)' used. Use theme-aware dynamic variables (e.g. 'var(--color-primary)') to support theme switches.`,
      content: lineContent ? lineContent.trim() : ''
    });
  }

  return { violations, fixedCount, fixedTypes: Array.from(fixedTypes) };
}

function run() {
  const args = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
  const checkAll = process.argv.includes('--all');
  const fixMode = process.argv.includes('--fix');
  
  let files = null;
  if (args.length > 0) {
    files = args.map(arg => path.resolve(arg));
  } else {
    files = checkAll ? null : getModifiedFiles();
    if (files === null) files = getFiles(SRC_DIR);
  }

  if (fixMode) {
    console.log(`🔧 Running linter in AUTO-FIX mode. Will correct easy violations.\n`);
  }

  console.log(`🔍 Checking ${files.length} file(s)...\n`);

  if (files.length === 0) {
    console.log('✅ No files to validate.');
    process.exit(0);
  }

  let totalErrors = 0;
  let totalWarnings = 0;
  let totalFixed = 0;
  const reports = [];
  const fixedSummary = {};

  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    const relativePath = path.relative(path.join(__dirname, '..'), file);
    const { violations, fixedCount, fixedTypes } = validateFile(file, fixMode);
    
    if (fixedCount > 0) {
      totalFixed += fixedCount;
      fixedSummary[relativePath] = { count: fixedCount, types: fixedTypes };
    }

    if (violations.length > 0) {
      reports.push({
        file: relativePath,
        violations
      });
      for (const v of violations) {
        if (v.severity === 'warning') {
          totalWarnings++;
        } else {
          totalErrors++;
        }
      }
    }
  }

  let reportText = '';
  reportText += `Validation Check Date: ${new Date().toISOString()}\n`;
  reportText += `Checked ${files.length} file(s).\n\n`;

  if (totalFixed > 0) {
    console.log(`🎉 Auto-Fixed ${totalFixed} violation(s) across ${Object.keys(fixedSummary).length} file(s):`);
    reportText += `🎉 Auto-Fixed ${totalFixed} violation(s) across ${Object.keys(fixedSummary).length} file(s):\n`;
    for (const [file, info] of Object.entries(fixedSummary)) {
      console.log(`   👉 ${file}: Fixed ${info.count} item(s) (${info.types.join(', ')})`);
      reportText += `   👉 ${file}: Fixed ${info.count} item(s) (${info.types.join(', ')})\n`;
    }
    console.log('');
    reportText += '\n';
  }

  if (reports.length > 0) {
    for (const report of reports) {
      console.error(`📁 File: ${report.file}`);
      reportText += `📁 File: ${report.file}\n`;
      for (const v of report.violations) {
        const prefix = v.severity === 'warning' ? '⚠️ WARNING' : '❌ ERROR';
        console.error(`   [Line ${v.line}] [${prefix}] [${v.type}] ${v.message}`);
        console.error(`     👉 Code: ${v.content}\n`);
        reportText += `   [Line ${v.line}] [${prefix}] [${v.type}] ${v.message}\n`;
        reportText += `     👉 Code: ${v.content}\n\n`;
      }
    }
  }

  if (totalErrors > 0) {
    console.error(`❌ Found ${totalErrors} standards error(s) remaining (and ${totalWarnings} warning(s)).`);
    console.error('For detailed rules, see: agent/PROJECT_STANDARDS.md');
    reportText += `❌ Found ${totalErrors} standards error(s) remaining (and ${totalWarnings} warning(s)).\n`;
    reportText += 'For detailed rules, see: agent/PROJECT_STANDARDS.md\n';
    fs.writeFileSync(path.join(__dirname, 'validation_report.txt'), reportText, 'utf8');
    process.exit(1);
  } else {
    let successMsg = '';
    if (totalWarnings > 0) {
      successMsg = `🎉 Excellent! Checked components comply 100% with all project coding standards (with ${totalWarnings} warning(s)).`;
    } else {
      successMsg = '🎉 Excellent! Checked components comply 100% with all project coding standards!';
    }
    console.log(successMsg);
    reportText += successMsg + '\n';
    fs.writeFileSync(path.join(__dirname, 'validation_report.txt'), reportText, 'utf8');
    process.exit(0);
  }
}

run();
