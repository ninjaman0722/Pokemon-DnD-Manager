const fs = require('fs');
const path = require('path');

function getFiles(dir, fileList = []) {
  let files;
  try {
    files = fs.readdirSync(dir);
  } catch (e) {
    return fileList;
  }
  for (const file of files) {
    if (file === 'node_modules' || file === '.git' || file === '.agents' || file === 'dist' || file === '.next' || file === 'build') continue;
    const name = path.join(dir, file);
    try {
      const stat = fs.statSync(name);
      if (stat.isDirectory()) {
        getFiles(name, fileList);
      } else {
        fileList.push({ name, mtime: stat.mtime });
      }
    } catch (e) {}
  }
  return fileList;
}

const all = getFiles('.');
all.sort((a, b) => b.mtime - a.mtime);
all.slice(0, 5).forEach(f => console.log(path.resolve(f.name)));
