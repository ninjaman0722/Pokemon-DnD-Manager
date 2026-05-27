const fs = require('fs');
try {
  const stats = fs.statSync('old program reference');
  if (stats.isDirectory()) {
    const files = fs.readdirSync('old program reference');
    fs.writeFileSync('temp_list.txt', 'Dir: ' + files.join(', '));
  } else {
    fs.writeFileSync('temp_list.txt', 'File');
  }
} catch (e) {
  fs.writeFileSync('temp_list.txt', 'Error: ' + e.message);
}
