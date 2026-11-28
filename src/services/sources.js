import { deriveIncidents } from './incidents.js';
import { readFile } from 'node:fs/promises';
export async function loadSources() {
  return JSON.parse(await readFile(new URL('../../config/sources.json', import.meta.url), 'utf8'));
}
export function publicArticles(state, sources, { lod = false } = {}) {
  const allowed = new Set(sources.filter(s => s.enabled && s.permissions.factsPublic && (!lod || s.permissions.lodExport)).map(s => s.id));
  return state.articles.filter(a => allowed.has(a.sourceId) && a.publicExportAllowed === true && ['confirmed', 'reported'].includes(a.assertionStatus) && !a.withdrawnAt).map(a => {
    const { title, displayTitle, ...metadata } = a;
    const source = sources.find(s => s.id === a.sourceId);
    return !lod && source.permissions.titleDisplay && title ? { ...metadata, displayTitle: title } : metadata;
  });
}
export function publicState(state, sources, options) {
  const articles = publicArticles(state, sources, options);
  const ids = new Set(articles.map(a => a.articleId));
  const cves = new Set(articles.flatMap(a => a.cveIds));
  return { ...state, articles, incidents: deriveIncidents(articles), vulnerabilities: state.vulnerabilities.filter(v => cves.has(v.cveId)), relations: state.relations.filter(r => ids.has(r.articleId) && r.publicExportAllowed === true && ['reported', 'confirmed'].includes(r.assertionStatus)) };
}
