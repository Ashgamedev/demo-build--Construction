/** Lists every button / link label per screen file - the human half of the inventory.
 *  node scripts/buttons-inventory.cjs > artifacts/redesign/buttons-<when>.txt */
const fs = require('fs'), path = require('path');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const f = path.join(d, e.name);
  return e.isDirectory() ? walk(f) : /\.tsx$/.test(e.name) ? [f] : [];
});
const root = path.join(__dirname, '..', 'src');
for (const f of [...walk(path.join(root, 'pages')), ...walk(path.join(root, 'components')), ...(fs.existsSync(path.join(root, 'app')) ? walk(path.join(root, 'app')) : [])]) {
  const s = fs.readFileSync(f, 'utf8');
  const out = new Set();
  for (const m of s.matchAll(/<(button|Link|Button)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const t = m[2].replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/<[^>]+>/g, ' ')
      .replace(/\{[^}]*\}/g, '…').replace(/\s+/g, ' ').trim();
    if (t && t !== '…' && t.length < 60) out.add(t);
  }
  if (out.size) console.log(path.relative(root, f).split(path.sep).join('/') + ': ' + [...out].join(' | '));
}
