import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { collectSource, canCollect } from '../collectors/index.js';
import { fetchCve } from '../collectors/nvd.js';
import { extractCveIds } from '../analyzers/cveExtractor.js';
import { retryTime } from './http.js';
import { acquireLock } from '../jobs/jobLock.js';
const hash = text => createHash('sha256').update(text).digest('hex');
export function normalizeArticle(item, source, now) {
  let url;
  try { url = new URL(item.link); } catch { return null; }
  if (url.protocol !== 'https:' || url.hostname !== new URL(source.url).hostname) return null;
  url.hash = '';
  const text = [item.title, item.contentSnippet, item.content, item.summary, item['content:encoded']].filter(Boolean).join('\n');
  const cveIds = [...new Set([...extractCveIds(text), ...(item.explicitCveIds || []).filter(id => /^CVE-\d{4}-\d{4,}$/i.test(id)).map(id => id.toUpperCase())])];
  const publishedAt = item.isoDate || item.pubDate || item.date;
  const title = source.permissions.titleDisplay && source.permissions.titleStore && typeof item.title === 'string' ? item.title : undefined;
  const extras = { ...(title ? { title, titleOrigin: source.kind === 'github-advisories' ? 'api-summary' : 'rss' } : {}), ...(item.ghsaId ? { ghsaId: item.ghsaId, packages: item.packages || [] } : {}), ...(item.incidentFacts ? { incidentFacts: item.incidentFacts } : {}), ...(item.withdrawnAt ? { withdrawnAt: item.withdrawnAt } : {}), attribution: source.attribution || source.name || source.id, sourceLicense: source.license || null, sourceLicenseUrl: source.licenseUrl || null };
  return { ...extras, articleId: hash(`${source.id}:${url.href}`).slice(0, 24), sourceId: source.id, articleUrl: url.href, publishedAt: Number.isFinite(Date.parse(publishedAt)) ? new Date(publishedAt).toISOString() : null, fetchedAt: now, updatedAt: now, articleType: item.incidentFacts ? 'incident' : (cveIds.length ? 'vulnerability' : 'unknown'), generatedLabel: `${cveIds.length ? '脆弱性への言及' : 'セキュリティ情報'}／関連CVE ${cveIds.length}件`, cveIds, cveLinkStatus: cveIds.length ? 'explicit' : 'unknown', incidentIds: [], assertionStatus: 'reported', analysisStatus: source.kind === 'github-advisories' ? 'api-identifiers' : 'regex-only', publicExportAllowed: source.permissions.factsPublic, contentHash: hash(JSON.stringify([text, extras, item.explicitCveIds || []])) };
}
export function consolidateFeedItems(items) {
  const groups = new Map();
  for (const item of items) {
    let url;
    try { url = new URL(item.link); url.hash = ''; } catch { continue; }
    const group = groups.get(url.href) || [];
    group.push(item); groups.set(url.href, group);
  }
  return [...groups.entries()].map(([link, group]) => {
    const texts = group.map(item => [item.title, item.contentSnippet, item.content, item.summary, item['content:encoded']].filter(Boolean).join('\n')).sort();
    const dates = group.map(i => Date.parse(i.isoDate || i.pubDate || i.date)).filter(Number.isFinite);
    const sorted = [...group].sort((a, b) => ((Date.parse(b.isoDate || b.pubDate || b.date) || 0) - (Date.parse(a.isoDate || a.pubDate || a.date) || 0)) || String(a.title || '').localeCompare(String(b.title || '')));
    return { ...sorted[0], link, content: [...new Set(texts)].join('\n'), contentSnippet: '', summary: '', 'content:encoded': '', explicitCveIds: [...new Set(group.flatMap(i => i.explicitCveIds || []))].sort(), isoDate: dates.length ? new Date(Math.max(...dates)).toISOString() : null };
  });
}
export async function runCollection({ repository, sources, apiKey = '', feedCollector = collectSource, cveFetcher = fetchCve, wait = delay, nvdInterval = apiKey ? 700 : 6500, maxNvdRequests = 10, lockAcquired = false }) {
  const release = lockAcquired ? async()=>{} : await acquireLock(repository.directory);
  try {
    let state = await repository.read();
    state.changes ||= [];
    const now = new Date().toISOString();
    for(const prior of state.logs)if(['collecting','enriching'].includes(prior.status)&&!prior.completedAt){prior.status='interrupted';prior.completedAt=now;}
    const log = { executionId: randomUUID(), triggerType: 'manual', startedAt: now, status: 'collecting', sourceResults: [], sourceCount: 0, newArticleCount: 0, updatedArticleCount: 0, newCveCount: 0, newRelationCount: 0, errorCount: 0, errors: [], geminiRequestCount: 0, exportStatus: 'on-demand' };
    const checkpoint = async () => { state.logs = [...state.logs.filter(l => l.executionId !== log.executionId), log].slice(-100); await repository.write(state); };
    await checkpoint();
    for (const source of sources) {
      if (!canCollect(source)) continue;
      log.sourceCount++;
      const prior = structuredClone(state);
      const detail = { sourceId: source.id, startedAt: new Date().toISOString() };
      try {
        const result = await feedCollector(source, state.feedCache[source.id]);
        detail.status = result.skipped ? 'deferred' : result.notModified ? 'not-modified' : 'complete';
        detail.itemCount = result.items.length;
        if (result.cache) state.feedCache[source.id] = { ...state.feedCache[source.id], ...result.cache, lastSuccessAt: now, lastError: null };
        if (!result.skipped && !result.notModified && source.kind !== 'github-advisories') {
          const dates = result.items.map(i => Date.parse(i.isoDate || i.pubDate || i.date)).filter(Number.isFinite);
          const previous = prior.feedCache[source.id]?.latestPublishedAt;
          if (dates.length && previous && Math.min(...dates) > Date.parse(previous)) detail.coverageWarning = 'RSS_WINDOW_GAP_POSSIBLE';
          state.feedCache[source.id] = { ...state.feedCache[source.id], latestPublishedAt: dates.length ? new Date(Math.max(...dates)).toISOString() : previous, coverageWarning: detail.coverageWarning || null };
        }
        if (result.authoritativeUrls) {
          const valid = new Set(result.authoritativeUrls);
          for (const article of state.articles.filter(a => a.sourceId === source.id)) {
            if (!valid.has(article.articleUrl) && !article.withdrawnAt) { article.withdrawnAt = now; article.updatedAt = now; state.changes.push({ articleId: article.articleId, sourceId: source.id, type: 'withdrawn', at: now }); }
            else if (result.metadataByUrl?.has(article.articleUrl)) {
              delete article.withdrawnAt;
              const facts = result.metadataByUrl.get(article.articleUrl);
              if (JSON.stringify(article.incidentFacts) !== JSON.stringify(facts)) { article.incidentFacts = facts; article.updatedAt = now; }
            }
          }
        }
        for (const item of consolidateFeedItems(result.items)) {
          const article = normalizeArticle(item, source, now);
          if (!article) continue;
          const index = state.articles.findIndex(a => a.articleId === article.articleId);
          if (index >= 0 && state.articles[index].contentHash === article.contentHash) continue;
          if (index >= 0) { article.fetchedAt = state.articles[index].fetchedAt; state.changes.push({ articleId: article.articleId, sourceId: source.id, type: article.withdrawnAt ? 'withdrawn' : 'updated', at: now, previousHash: state.articles[index].contentHash, currentHash: article.contentHash }); state.articles[index] = article; log.updatedArticleCount++; }
          else { state.articles.push(article); log.newArticleCount++; }
          const priorRelations = new Set(state.relations.filter(r => r.articleId === article.articleId).map(r => r.cveId));
          state.relations = state.relations.filter(r => r.articleId !== article.articleId);
          for (const cveId of article.cveIds) {
            state.relations.push({ relationId: hash(`${article.articleId}:mentions:${cveId}`).slice(0, 24), articleId: article.articleId, cveId, predicate: 'mentions', evidenceUrl: article.articleUrl, evidenceType: source.kind === 'github-advisories' ? 'api' : 'rss', assertionStatus: 'reported', extractionMethod: source.kind === 'github-advisories' ? 'api-identifiers' : 'regex', aiModel: null, createdAt: now, publicExportAllowed: source.permissions.factsPublic && source.permissions.lodExport });
            if (!priorRelations.has(cveId)) log.newRelationCount++;
          }
        }
      } catch (error) {
        state = prior; detail.status = 'failed'; detail.code = error.status || 'FETCH_OR_PARSE_FAILED';
        log.errorCount++; log.errors.push({ stage: 'source', sourceId: source.id, code: detail.code });
        state.feedCache[source.id] = { ...state.feedCache[source.id], lastError: { code: detail.code, at: now } };
        if ([403,429].includes(error.status)) state.feedCache[source.id].retryAt = retryTime(error.retryAfter);
      }
      detail.completedAt = new Date().toISOString(); log.sourceResults.push(detail);
      state.changes = state.changes.slice(-1000); await checkpoint();
    }
    log.status = 'enriching'; await checkpoint();
    let queried = false; let nvdRequests = 0;
    const active = new Set(sources.filter(canCollect).map(s => s.id));
    const activeCves = [...new Set(state.articles.filter(a => active.has(a.sourceId) && !a.withdrawnAt).flatMap(a => a.cveIds))];
    for (const cveId of activeCves) {
      if (Date.parse(state.feedCache.__nvd?.retryAt) > Date.now()) break;
      const index = state.vulnerabilities.findIndex(v => v.cveId === cveId);
      if (index >= 0 && Date.now() - Date.parse(state.vulnerabilities[index].fetchedAt) < 86400000) continue;
      if (nvdRequests >= Math.max(1, maxNvdRequests)) break;
      if (queried) await wait(nvdInterval);
      queried = true; nvdRequests++;
      try {
        const vulnerability = await cveFetcher(cveId, { apiKey });
        if (index >= 0) state.vulnerabilities[index] = { ...vulnerability, epss: state.vulnerabilities[index].epss ?? null, kev: state.vulnerabilities[index].kev ?? null, epssCheckedAt: state.vulnerabilities[index].epssCheckedAt || null };
        else { state.vulnerabilities.push(vulnerability); log.newCveCount++; }
      } catch (error) {
        log.errorCount++; log.errors.push({ stage: 'nvd', cveId, code: error.status || 'FETCH_OR_PARSE_FAILED' });
        if (error.status === 429) {
          state.feedCache.__nvd = { retryAt: retryTime(error.retryAfter) };
        }
        if (error.status === 429 || error.status === 403) break;
      }
    }
    for (const cveId of activeCves) {
      if (!state.vulnerabilities.some(v => v.cveId === cveId)) {
        state.vulnerabilities.push({ cveId, status: 'lookup-pending', fetchedAt: null, cvss: null, metrics: [], cweIds: [], products: [], references: [], epss: null, kev: null });
      }
    }
    log.deferredCveCount = state.vulnerabilities.filter(v => activeCves.includes(v.cveId) && v.status === 'lookup-pending').length;
    log.status = log.errorCount ? (log.sourceCount === log.errors.filter(e => e.stage === 'source').length ? 'failed' : 'partial') : 'complete';
    log.completedAt = new Date().toISOString();
    await checkpoint();
    return log;
  } finally { await release(); }
}
