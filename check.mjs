// Every record has to meet the same standard before the shop will build.
import { readFileSync as read, existsSync } from 'node:fs';
const R = JSON.parse(read('data/records.json', 'utf8')), S = JSON.parse(read('data/shop.json', 'utf8'));
const wrong = [], ids = new Set(), say = (who, what) => wrong.push(`${who}: ${what}`);
const web = u => /^https:\/\/\S+$/.test(u || ''), date = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
for (const r of R) {
  const n = r.id || '(no id)';
  if (!/^[a-z0-9-]{2,40}$/.test(n)) say(n, 'id must be short lowercase words with hyphens');
  if (ids.has(n)) say(n, 'id is used twice'); ids.add(n);
  for (const k of ['artist', 'title', 'label', 'cat', 'year', 'line', 'sound', 'start']) if (!r[k]) say(n, `"${k}" is missing`);
  if ((r.line || '').length > 115) say(n, `the opening line is ${r.line.length} characters, keep it under 115`);
  if (!r.led?.length) say(n, 'nobody led us to it'); r.led?.forEach(l => { if (!l.who || !l.said || !web(l.url)) say(n, 'each source needs who, said and an https link'); });
  if (!web(r.cover)) say(n, 'cover link is missing');
  if (!r.hear?.apple && !r.hear?.none) say(n, 'needs an Apple Music link, or a plain note that it is not there');
  if (r.hear?.apple && !/^https:\/\/music\.apple\.com\/us\/album\/[^/]+\/\d+$/.test(r.hear.apple)) say(n, 'Apple link is not an exact US album');
  if (!date(r.added)) say(n, 'needs the date it was added'); if (!date(r.buy?.checked)) say(n, 'needs the date its price was checked');
  for (const k of ['status', 'fair', 'look', 'more']) if (!r.buy?.[k]) say(n, `buying note "${k}" is missing`);
  if (!r.rack?.bin || !r.rack?.under) say(n, 'needs the bin and letter it is filed under');
  if (r.look) { if (contrast(r.look.room, r.look.ink) < 4.6) say(n, 'words are hard to read on the room colour'); if (contrast(r.look.obi, r.look.obiInk) < 4.6) say(n, 'words are hard to read on the strip'); } else say(n, 'needs its room colours');
  if ((r.to?.length || 0) < 2) say(n, 'needs at least two threads to other records');
}
for (const r of R) for (const t of r.to || []) if (!ids.has(t[0]) || t[0] === r.id || !t[1] || !t[2]) say(r.id, `thread to "${t[0]}" does not work`);
// Placards and name pages: every statement names where it came from, every source is used, every tappable name goes somewhere.
const N = JSON.parse(read('data/names.json', 'utf8')), pages = new Set(N.map(n => n.id));
const placard = (who, p) => {
  const said = [p.made, ...(p.text || []), ...(p.open || [])].filter(Boolean), used = new Set(said.flatMap(x => x.s || []));
  if (!p.text?.length) say(who, 'has nothing on the placard');
  for (const x of said) { if (!x.s?.length || x.s.some(i => !p.sources[i - 1])) say(who, `no source for "${x.t.slice(0, 50)}"`); if (x.t.split(' ').length > 62) say(who, `too long for a placard: "${x.t.slice(0, 40)}"`); }
  p.sources.forEach((s, i) => { if (!s.name || !s.gave || !web(s.url)) say(who, 'each source needs a name, a link and what it told us'); if (!used.has(i + 1)) say(who, `"${s.name}" is listed but nothing uses it`); });
};
const goes = (who, t) => { for (const [, i] of String(t).matchAll(/\[\[([^|\]]*)\|/g)) if (!pages.has(i) && !ids.has(i)) say(who, `the name "${i}" goes nowhere`); };
for (const r of R) { if (!r.why && !r.placard) say(r.id, 'needs its story or a placard'); const body = r.placard ? r.placard.text.map(x => x.t).join(' ') : r.why || ''; if (body.replace(/\[\[[^|]*\||\]\]/g, '').split(/\s+/).length > 55) say(r.id, 'the words inside the sleeve have to stay under 55, so the sleeve never grows'); if (r.placard) { placard(r.id, r.placard); [...r.placard.text, ...(r.placard.open || [])].forEach(x => goes(r.id, x.t)); r.players?.flat().forEach(t => goes(r.id, t)); } }
for (const n of N) {
  placard(n.name, n); n.text.forEach(x => goes(n.name, x.t)); if (ids.has(n.id)) say(n.name, 'id is already a record');
  const on = new Set([...n.seen.map(x => x[0].back || x[0]), ...n.text.flatMap(x => [...x.t.matchAll(/\[\[([^|\]]*)\|/g)].map(m => m[1]))]);
  if (!n.seen.length || on.size < 2) say(n.name, 'a name only gets a page if it leads to at least two other places');
  for (const [w, role] of n.seen) if (!role || (typeof w === 'string' ? !ids.has(w) : !S.back.some(b => b.title === w.back))) say(n.name, 'points at a record that is not here');
}
if (S.order.length !== R.length || new Set(S.order).size !== R.length || S.order.some(i => !ids.has(i))) say('order', 'the front crate must hold every record exactly once');
for (const w of S.sections) for (const c of w.cards) for (const i of c.ids) if (!ids.has(i)) say(`section "${c.name}"`, `no record called "${i}"`);
for (const [i, t] of Object.entries(S.tucked)) if (!ids.has(i) || !S.back.some(b => b.title === t)) say('slip', `"${t}" is not in the back room`);
for (const b of S.back) if (!b.title || !b.why || !web(b.url) || !date(b.added)) say(`back room "${b.title}"`, 'needs a reason, a link and a date');
const kept = existsSync('data/ids.txt') ? read('data/ids.txt', 'utf8').split('\n').filter(Boolean) : [];
for (const i of kept) if (!ids.has(i)) say(i, 'this id has been live, so it cannot be renamed or removed (kept records are saved under it)');
if (wrong.length) { console.error('Not ready:\n  ' + wrong.join('\n  ')); process.exit(1); }
console.log(`${R.length} records, ${S.back.length} in the back room. All good.`);
