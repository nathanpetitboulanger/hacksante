// Dev helper: checks that every kebab-case Lucide icon name in a file
// (whitespace-separated) is exported by lucide-angular, either as an icon or an alias.
// Usage: node scripts/check-icons.cjs names.txt
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'node_modules', 'lucide-angular');
const icons = new Set(
  fs.readdirSync(path.join(root, 'src/icons/icons')).map((f) => f.replace(/\.d\.ts$/, '')),
);
const aliasSrc = fs.readFileSync(path.join(root, 'src/icons/aliases/aliases.d.ts'), 'utf8');
const pc = (s) => s.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('');
const words = [...new Set(fs.readFileSync(process.argv[2], 'utf8').split(/\s+/).filter(Boolean))];
const missing = words.filter((w) => !icons.has(w) && !new RegExp('\\b' + pc(w) + '\\b').test(aliasSrc));
console.log(missing.length ? 'missing: ' + missing.join(' ') : 'all ' + words.length + ' icons found');
process.exit(missing.length ? 1 : 0);
