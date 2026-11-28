import { collectFeed } from './rss.js';
import { collectGithubAdvisories } from './githubAdvisories.js';
import { collectSecurico } from './securico.js';
export function canCollect(source) {
  return source.enabled && source.permissions.localAnalysis && (source.kind === 'github-advisories' ? source.permissions.apiFetch : source.permissions.rssFetch);
}
export async function collectSource(source, cache = {}, fetchImpl) {
  if (!canCollect(source)) return { items: [], skipped: true };
  if (source.cacheVersion && cache.cacheVersion !== source.cacheVersion) cache = {};
  if (Date.parse(cache.retryAt) > Date.now() || Date.parse(cache.nextFetchAt) > Date.now()) return { items: [], skipped: true };
  let result;
  if (source.kind === 'github-advisories') result = await collectGithubAdvisories(source, cache, fetchImpl);
  else if (source.kind === 'securico') result = await collectSecurico(source, cache, fetchImpl);
  else result = await collectFeed(source, cache, fetchImpl);
  if (source.minIntervalMs) result.cache = { ...cache, ...result.cache, nextFetchAt: new Date(Date.now() + source.minIntervalMs).toISOString() };
  if (source.cacheVersion) result.cache = {...result.cache, cacheVersion:source.cacheVersion};
  return result;
}
