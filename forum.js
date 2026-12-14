'use strict';

function createLookup(request = fetch, endpoint = process.env.FORUM_LOOKUP_URL ||
  'https://gmdkoreaforum.com/api/demonlist/levels/{name}?find_by=name', maxCalls = 980) {
  const cache = new Map();
  const pending = new Map();
  const calls = [];

  async function lookup(name) {
    if (!name || name.length > 100 || /^\.{1,2}$/.test(name)) return null;
    const now = Date.now();
    const hit = cache.get(name);
    if (hit && hit.until > now) return hit.value;
    if (pending.has(name)) return pending.get(name);
    while (calls.length && calls[0] <= now - 1800000) calls.shift();
    if (calls.length >= maxCalls || pending.size >= 8) return null;
    calls.push(now);
    const work = query(name).then(value => {
      if (cache.size >= 1000) cache.delete(cache.keys().next().value);
      cache.set(name, {value, until: Date.now() + (value ? 300000 : 30000)});
      return value;
    }).catch(() => null).finally(() => pending.delete(name));
    pending.set(name, work);
    return work;
  }

  async function query(name) {
    const url = new URL(endpoint.replace('{name}', encodeURIComponent(name)));
    const response = await request(url, {signal: AbortSignal.timeout(6000), redirect:'error'});
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const json = await response.json();
    const data = json?.data ?? json;
    const items = Array.isArray(data) ? data : [data];
    const item = items.find(x => (x?.level_name ?? x?.name ?? x?.levelName) === name);
    const rank = Number(item?.level_rank ?? item?.rank);
    return Number.isSafeInteger(rank) && rank > 0 ? rank : null;
  }
  return lookup;
}

module.exports = {createLookup};
