import { fetchText } from '../services/http.js';
export function normalizeCve(cve, fetchedAt = new Date().toISOString()) {
  const metrics = Object.entries(cve.metrics || {}).flatMap(([kind, values]) => values.map(value => ({ kind, source: value.source ?? null, type: value.type ?? null, version: value.cvssData?.version ?? null, score: value.cvssData?.baseScore ?? null, vector: value.cvssData?.vectorString ?? null, severity: value.cvssData?.baseSeverity || value.baseSeverity || null })));
  const preferred = metrics.filter(m => m.type === 'Primary');
  const candidates = preferred.length ? preferred : metrics;
  const sorted = [...candidates].sort((a, b) => Number(b.version) - Number(a.version));
  const products = [];
  function visit(node) { for (const m of node.cpeMatch || []) if (m.vulnerable && m.criteria) products.push(m.criteria); for (const child of node.nodes || node.children || []) visit(child); }
  for (const group of cve.configurations || []) visit(group);
  return { cveId: cve.id, status: cve.vulnStatus || 'unknown', description: cve.descriptions?.find(d => d.lang === 'en')?.value || null, publishedAt: cve.published || null, modifiedAt: cve.lastModified || null, fetchedAt, cvss: sorted[0]?.score ?? null, metrics, cweIds: [...new Set((cve.weaknesses || []).flatMap(w => w.description || []).map(d => d.value).filter(v => /^CWE-\d+$/.test(v)))], products: [...new Set(products)], references: (cve.references || []).map(r => ({ url: r.url, source: r.source || null })), epss: null, kev: null };
}
export async function fetchCve(cveId, { apiKey = '', fetchImpl } = {}) {
  if (!/^CVE-\d{4}-\d{4,}$/.test(cveId)) throw new Error('Invalid CVE identifier');
  const { text } = await fetchText(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${cveId}`, { headers: apiKey ? { apiKey } : {}, fetchImpl });
  const data = JSON.parse(text);
  const cve = data.vulnerabilities?.find(v => v.cve?.id === cveId)?.cve;
  return cve ? normalizeCve(cve) : { cveId, status: 'not-yet-found', fetchedAt: new Date().toISOString(), cvss: null, metrics: [], cweIds: [], products: [], references: [], epss: null, kev: null };
}
