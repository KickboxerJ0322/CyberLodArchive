// 有効な情報源のみを調査する。題名・本文・要約はログ出力しない。
import { loadSources } from '../src/services/sources.js';
import { fetchText } from '../src/services/http.js';
import { parseFeed } from '../src/collectors/rss.js';
for (const source of (await loadSources()).filter(s => s.enabled)) {
  try {
    const url = source.apiUrl || source.feedUrl;
    const result = await fetchText(url, { headers: source.apiUrl ? { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' } : {} });
    const items = source.apiUrl ? JSON.parse(result.text) : (await parseFeed(result.text)).items;
    console.log(JSON.stringify({ id: source.id, url, count: items.length, fields: Object.keys(items[0] || {}), etag: result.etag }));
    if (source.jsonUrl) {
      const data = JSON.parse((await fetchText(source.jsonUrl)).text);
      console.log(JSON.stringify({ id: source.id, jsonCount: data.count, dataVersion: data.data_version, fields: Object.keys(data.incidents?.[0] || {}) }));
    }
  } catch (error) { console.log(JSON.stringify({ id: source.id, status: error.status || 'NETWORK_OR_PARSE_ERROR' })); process.exitCode = 1; }
}
