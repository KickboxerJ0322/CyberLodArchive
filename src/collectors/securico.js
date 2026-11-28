import { collectFeed } from './rss.js';
import { fetchText } from '../services/http.js';
function canonical(value) { try { const u = new URL(value); u.hash = ''; return u.href; } catch { return null; } }
function fields(record) {
  return {
    sourceIncidentId: record.id,
    organization: record.organization?.name || null,
    types: Array.isArray(record.types) ? record.types : [],
    entryVectors: Array.isArray(record.entry_vectors) ? record.entry_vectors : [],
    leakedData: Array.isArray(record.leaked_data) ? record.leaked_data : [],
    records: { max: record.records?.max ?? null, confirmed: record.records?.confirmed ?? null, unit: 'records' },
    dates: record.dates || {}, status: record.status || 'unknown', announcements: record.announcements ?? null
  };
}
export async function collectSecurico(source, cache = {}, fetchImpl) {
  // 全件JSONは撤回・訂正の照合用。初回収録はRSS掲載の最近の事案に限定。
  const response = await fetchText(source.jsonUrl, { fetchImpl });
  const data = JSON.parse(response.text);
  if (!Array.isArray(data.incidents) || data.preview !== false || typeof data.data_version !== 'string' || !Number.isInteger(data.count) || data.count !== data.incidents.length || data.count === 0) throw new Error('Invalid incident snapshot');
  const rows = data.incidents.filter(r => typeof r.id === 'string' && typeof r.url === 'string' && new URL(r.url).hostname === new URL(source.url).hostname);
  if (rows.length !== data.incidents.length) throw new Error('Invalid incident URL');
  const byUrl = new Map(rows.map(r => [canonical(r.url), fields(r)]));
  const rss = await collectFeed(source, cache, fetchImpl);
  return {
    ...rss,
    items: rss.items.filter(i => byUrl.has(canonical(i.link))).map(i => ({ ...i, incidentFacts: byUrl.get(canonical(i.link)) })),
    authoritativeUrls: [...byUrl.keys()], metadataByUrl: byUrl,
    cache: { ...(rss.cache || cache), dataVersion: data.data_version }
  };
}
