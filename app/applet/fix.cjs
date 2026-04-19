const fs = require('fs');
let content = fs.readFileSync('src/components/QuoteCalculator.tsx', 'utf8');
const lines = content.split('\n');
const newLines = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('showLegend && (') && lines[i].includes('setStatus')) {
    console.log('Skipping line:', i + 1);
    continue;
  }
  newLines.push(lines[i]);
}
fs.writeFileSync('src/components/QuoteCalculator.tsx', newLines.join('\n'));
console.log('Fixed!');
