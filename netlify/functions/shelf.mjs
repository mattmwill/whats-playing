// Keeps one small shelf per private key. The newest change to each record wins.
import { getStore } from '@netlify/blobs';
const KEY = /^[a-z0-9-]{32,40}$/, ID = /^[a-z0-9-]{1,40}$/;
const clean = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {})
  .filter(([k, v]) => ID.test(k) && v && typeof v.at === 'string' && !Number.isNaN(Date.parse(v.at))).slice(0, 500)
  .map(([k, v]) => [k, { at: v.at, on: !!v.on }]));
export default async (req, context) => {
  if (req.method !== 'POST') return new Response('Not here', { status: 405 });
  const text = await req.text();
  if (text.length > 60000) return new Response('Too much', { status: 413 });
  let body; try { body = JSON.parse(text); } catch { return new Response('Not readable', { status: 400 }); }
  const cookie = (req.headers.get('cookie') || '').match(/(?:^|;\s*)shelf=([a-z0-9-]{32,40})/)?.[1];
  const key = KEY.test(body.key || '') ? body.key : cookie || (body.create ? crypto.randomUUID() : '');
  if (!key) return Response.json({ key: '', shelf: {} });
  // Previews keep their own shelves, so trying things out never touches the real one.
  const live = (context?.deploy?.context || 'production') === 'production';
  const store = getStore({ name: live ? 'shelves' : 'shelves-preview', consistency: 'strong' });
  const saved = clean(await store.get(key, { type: 'json' })), mine = clean(body.shelf);
  let changed = false;
  for (const [id, v] of Object.entries(mine)) if (!saved[id] || v.at > saved[id].at) { saved[id] = v; changed = true; }
  if (changed) await store.setJSON(key, saved);
  return Response.json({ key, shelf: saved }, { headers: {
    'cache-control': 'no-store',
    'set-cookie': `shelf=${key}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax` } });
};
export const config = { path: '/api/shelf' };
