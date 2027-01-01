// Puts the page, the records and the drawings together into dist/index.html.
import { readFileSync as read, writeFileSync as write, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
const records = JSON.parse(read('data/records.json', 'utf8')), shop = JSON.parse(read('data/shop.json', 'utf8')), people = JSON.parse(read('data/names.json', 'utf8'));
const art = Object.fromEntries(readdirSync('art').map(f => [f.slice(0, -4), read('art/' + f, 'utf8').replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')]));
const html = read('src/index.html', 'utf8')
  .replace('/*DATA*/', () => json({ ...shop, records, people })).replace('/*ART*/', () => json(art)).replace('/*SHOP*/', () => read('src/shop.js', 'utf8'));
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
write('dist/index.html', html);
console.log(`Built dist/index.html, ${Math.round(html.length / 1024)} KB, ${records.length} records.`);
