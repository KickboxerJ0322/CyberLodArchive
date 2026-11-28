import Parser from 'rss-parser';
import { fetchText } from '../services/http.js';
const parser = new Parser();
export async function parseFeed(xml) { return parser.parseString(xml); }
export async function collectFeed(source, cache = {}, fetchImpl) {
  if (!source.enabled || !source.permissions.rssFetch || !source.permissions.localAnalysis) return { items: [], skipped: true };
  if (cache.retryAt && Date.parse(cache.retryAt) > Date.now()) return { items: [], skipped: true };
  const headers = {};
  if (cache.etag) headers['If-None-Match'] = cache.etag;
  if (cache.lastModified) headers['If-Modified-Since'] = cache.lastModified;
  const response = await fetchText(source.feedUrl, { headers, fetchImpl });
  if (response.notModified) return { items: [], notModified: true };
  const feed = await parseFeed(response.text);
  return { items: feed.items.slice(0, 150), cache: { etag: response.etag, lastModified: response.lastModified } };
}
