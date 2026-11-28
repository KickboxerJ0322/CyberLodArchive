import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import jsonld from 'jsonld';
import { extractCveIds } from '../src/analyzers/cveExtractor.js';
import { parseFeed, collectFeed } from '../src/collectors/rss.js';
import { fetchCve, normalizeCve } from '../src/collectors/nvd.js';
import { normalizeArticle, runCollection } from '../src/services/collection.js';
import { publicState } from '../src/services/sources.js';
import { LocalRepository, emptyState } from '../src/repositories/localRepository.js';
import { acquireLock } from '../src/jobs/jobLock.js';
import { exportJsonLd } from '../src/lod/jsonldExporter.js';
import { createApp } from '../src/server.js';
const source = {id:'test',name:'自作',url:'https://example.test/',feedUrl:'https://example.test/rss',enabled:true,permissions:{rssFetch:true,localAnalysis:true,factsPublic:true,lodExport:true}};
const rss = await readFile(new URL('./fixtures/rss2.xml',import.meta.url),'utf8');
const feed = await parseFeed(rss);
const freshRepo = async t => {const dir = await mkdtemp(path.join(tmpdir(),'cla-test-')); t.after(() => rm(dir,{recursive:true,force:true})); return new LocalRepository(dir);};
test('CVE identifiers: multiple, case, duplicates and boundaries', () => {
 assert.deepEqual(extractCveIds('cve-2021-44228 CVE-2021-44228 CVE-2024-12345 xCVE-2024-5555 CVE-2024-123'),['CVE-2021-44228','CVE-2024-12345']);
});
test('RSS 1.0 and 2.0 parse Japanese and multiple CVEs', async () => {
 assert.equal(feed.items.length,2); const rdf = await parseFeed(await readFile(new URL('./fixtures/rss1.xml',import.meta.url),'utf8')); assert.equal(rdf.items.length,1); assert.match(rdf.items[0].title,/架空/);
});
test('stored article contains only metadata; CVE absence is unknown', () => {
 const a = normalizeArticle(feed.items[0],source,'2026-11-28T00:00:00Z');
 assert.equal(a.cveIds.length,2); assert.equal(a.generatedLabel,'脆弱性への言及／関連CVE 2件');
 for (const key of ['title','content','summary','contentSnippet','body']) assert.equal(Object.hasOwn(a,key),false);
 assert.equal(normalizeArticle(feed.items[1],source,'now').cveLinkStatus,'unknown');
 assert.equal(normalizeArticle({link:'http://127.0.0.1/a'},source,'now'),null);
});
test('disabled source does not call network; conditional fetch handles 304', async () => {
 let called = 0; const fetchImpl = async (_url,options) => {called++; assert.equal(options.headers['If-None-Match'],'v1'); return new Response(null,{status:304});};
 assert.equal((await collectFeed({...source,enabled:false},{},fetchImpl)).skipped,true); assert.equal(called,0);
 assert.equal((await collectFeed(source,{etag:'v1'},fetchImpl)).notModified,true); assert.equal(called,1);
});
test('NVD normalizes missing metrics, retains CVSS provenance and CPE', () => {
 assert.equal(normalizeCve({id:'CVE-2024-12345'}).cvss,null);
 const v = normalizeCve({id:'CVE-2024-12345',metrics:{cvssMetricV31:[{source:'nvd@nist.gov',type:'Primary',cvssData:{version:'3.1',baseScore:9.8,vectorString:'CVSS:3.1/AV:N'}}]},configurations:[{nodes:[{cpeMatch:[{vulnerable:true,criteria:'cpe:2.3:a:example:product:*'}]}]}]});
 assert.equal(v.metrics[0].source,'nvd@nist.gov'); assert.equal(v.cvss,9.8); assert.equal(v.products.length,1); assert.equal(v.kev,null);
});
test('NVD not found stays retryable and unknown', async () => {
 const v = await fetchCve('CVE-2024-12345',{fetchImpl:async () => new Response(JSON.stringify({vulnerabilities:[]}))}); assert.equal(v.status,'not-yet-found'); assert.equal(v.cvss,null);
});
test('collection is idempotent, handles corrections and no-CVE articles', async t => {
 const repository = await freshRepo(t); let items = feed.items;
 const args = {repository,sources:[source],feedCollector:async () => ({items}),cveFetcher:async cveId => ({cveId,fetchedAt:new Date().toISOString(),cvss:null}),wait:async () => {}};
 assert.equal((await runCollection(args)).newArticleCount,2);
 assert.equal((await runCollection(args)).newArticleCount,0);
 let state = await repository.read(); assert.equal(state.articles.length,2); assert.equal(state.relations.length,2);
 items = [{...feed.items[0], title:'訂正版',content:'',contentSnippet:''}];
 assert.equal((await runCollection(args)).updatedArticleCount,1); state = await repository.read(); assert.equal(state.articles.length,2); assert.equal(state.relations.length,0);
 assert.doesNotMatch(JSON.stringify(state),/自作の架空記事/);
});
test('failure isolation retains articles and prior NVD data', async t => {
 const repository = await freshRepo(t);
 const result = await runCollection({repository,sources:[source],feedCollector:async () => ({items:feed.items}),cveFetcher:async () => {throw new Error('secret body must not be logged');},wait:async () => {}});
 const state = await repository.read(); assert.equal(state.articles.length,2); assert.equal(result.status,'partial'); assert.equal(result.errorCount,2); assert.doesNotMatch(JSON.stringify(state.logs),/secret body/);
});
test('local collection lock prevents concurrent writer', async t => {
 const repository = await freshRepo(t); const release = await acquireLock(repository.directory);
 await assert.rejects(acquireLock(repository.directory),/実行中/); await release(); const release2 = await acquireLock(repository.directory); await release2();
});
test('publication immediately excludes disabled, withdrawn and inferred data', () => {
 const a = normalizeArticle(feed.items[0],source,'now'); const state = {...emptyState(),articles:[a],vulnerabilities:a.cveIds.map(cveId => ({cveId})),relations:[{articleId:a.articleId,publicExportAllowed:true,assertionStatus:'inferred'}]};
 assert.equal(publicState(state,[source]).relations.length,0);
 assert.equal(publicState(state,[{...source,enabled:false}]).vulnerabilities.length,0);
 assert.equal(publicState({...state,articles:[{...a,withdrawnAt:'now'}]},[source]).articles.length,0);
 assert.equal(publicState(state,[{...source,permissions:{...source.permissions,lodExport:false}}],{lod:true}).articles.length,0);
});
test('JSON-LD parses as RDF with provenance and real CVE URI', async () => {
 const a = normalizeArticle(feed.items[0],source,'now'); const state = {...emptyState(),articles:[a],vulnerabilities:[{cveId:a.cveIds[0]}],relations:[{relationId:'rel1',articleId:a.articleId,cveId:a.cveIds[0],predicate:'mentions',evidenceUrl:a.articleUrl,assertionStatus:'reported',extractionMethod:'regex'}]};
 const doc = exportJsonLd(state,'https://archive.example'); const nq = await jsonld.toRDF(doc,{format:'application/n-quads'}); assert.match(nq,/prov#wasDerivedFrom/); assert.match(nq,/CVE-2021-44228/);
});
test('public HTTP API, filters, resource JSON-LD, no write endpoints and XSS defenses', async t => {
 const repository = await freshRepo(t); const a = normalizeArticle(feed.items[0],source,'2026-11-28T00:00:00Z');
 await repository.write({...emptyState(),articles:[a],vulnerabilities:[{cveId:'CVE-2021-44228',cvss:null,cweIds:[],products:[]} ]});
 const server = createApp({repository,sourcesLoader:async () => [source],baseUrl:'http://localhost:8080'}).listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening',resolve)); t.after(() => new Promise(resolve => server.close(resolve)));
 const base = `http://127.0.0.1:${server.address().port}`;
 assert.equal((await fetch(`${base}/healthz`)).status,200);
 const html = await fetch(base); assert.match(html.headers.get('content-security-policy'),/script-src 'self'/); assert.match(await html.text(),/CyberLodArchive/);
 assert.equal((await (await fetch(`${base}/api/articles?q=CVE-2021`)).json()).total,1);
 assert.equal((await (await fetch(`${base}/api/articles?source=disabled`)).json()).total,0);
 assert.equal((await fetch(`${base}/api/collect`,{method:'POST'})).status,404);
 assert.equal((await fetch(`${base}/resource/article/${a.articleId}`)).status,200);
 assert.equal((await fetch(`${base}/resource/article/unknown`)).status,404);
 assert.match((await fetch(`${base}/api/export/jsonld`)).headers.get('content-type'),/application\/ld\+json/);
});
test('NVD 429 persists Retry-After across collection runs', async t => {
 const repository = await freshRepo(t); let attempts = 0;
 const args = {repository,sources:[source],feedCollector:async () => ({items:feed.items}),cveFetcher:async () => {attempts++; const e = new Error(); e.status = 429; e.retryAfter = '3600'; throw e;},wait:async () => {}};
 await runCollection(args); await runCollection(args); assert.equal(attempts,1); assert.ok((await repository.read()).feedCache.__nvd.retryAt);
});
test('failed NVD refresh keeps the existing CVSS record intact', async t => {
 const repository = await freshRepo(t); const a = normalizeArticle(feed.items[0],source,'now');
 const prior = {cveId:a.cveIds[0],cvss:9.8,fetchedAt:'2000-01-01T00:00:00Z'};
 await repository.write({...emptyState(),articles:[a],vulnerabilities:[prior]});
 await runCollection({repository,sources:[source],feedCollector:async () => ({items:[]}),cveFetcher:async () => {throw new Error();},wait:async () => {}});
 assert.deepEqual((await repository.read()).vulnerabilities[0],prior);
});
test('source revocation also blocks JSON-LD and resource APIs', async t => {
 const repository = await freshRepo(t); const a = normalizeArticle(feed.items[0],source,'now');
 await repository.write({...emptyState(),articles:[a],vulnerabilities:[{cveId:a.cveIds[0]}]});
 let enabled = true;
 const server = createApp({repository,sourcesLoader:async () => [{...source,enabled}]}).listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening',resolve)); t.after(() => new Promise(resolve => server.close(resolve)));
 const base = `http://127.0.0.1:${server.address().port}`;
 assert.equal((await (await fetch(`${base}/api/articles`)).json()).total,1); enabled = false;
 assert.equal((await (await fetch(`${base}/api/articles`)).json()).total,0);
 const revoked = await (await fetch(`${base}/api/export/jsonld`)).json();
 assert.equal(revoked['@graph'].some(n => n['@type'] === 'cla:ArticleRecord'),false);
 assert.equal(JSON.stringify(revoked).includes('https://example.test/'),false);
 assert.equal((await fetch(`${base}/resource/article/${a.articleId}`)).status,404);
});

test('multiple RSS entries sharing a report URL preserve the union of CVE mentions', async t => {
 const repository = await freshRepo(t);
 let items = [{link:'https://example.test/weekly',title:'架空 CVE-2024-12345'},{link:'https://example.test/weekly#part2',title:'架空 CVE-2024-67890'}];
 const args = {repository,sources:[source],feedCollector:async () => ({items}),cveFetcher:async cveId => ({cveId,fetchedAt:new Date().toISOString()}),wait:async () => {}};
 const first = await runCollection(args); assert.equal(first.newArticleCount,1); assert.equal(first.updatedArticleCount,0);
 const state = await repository.read(); assert.deepEqual([...state.articles[0].cveIds].sort(),['CVE-2024-12345','CVE-2024-67890']); assert.equal(state.relations.length,2);
 items.reverse(); const second = await runCollection(args); assert.equal(second.newArticleCount,0); assert.equal(second.updatedArticleCount,0);
});

test('specified API paths, canonical id URI and CORS are available', async t => {
 const repository = await freshRepo(t); const a = normalizeArticle(feed.items[0],source,'now');
 await repository.write({...emptyState(),articles:[a],vulnerabilities:[{cveId:a.cveIds[0]}]});
 const server = createApp({repository,sourcesLoader:async () => [source]}).listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening',resolve)); t.after(() => new Promise(resolve => server.close(resolve)));
 const base = `http://127.0.0.1:${server.address().port}`;
 for (const path of ['/api/news','/api/cves','/lod/dataset.jsonld',`/id/article/${a.articleId}`]) {const r = await fetch(base + path); assert.equal(r.status,200); assert.equal(r.headers.get('access-control-allow-origin'),'*');}
 const doc = exportJsonLd(await repository.read(),'https://archive.example');
 const record = doc['@graph'].find(n => n['@type'] === 'cla:ArticleRecord'); assert.equal(record['cla:describesArticle']['@id'],a.articleUrl);
 const v = doc['@graph'].find(n => n['@type'] === 'cla:Vulnerability'); assert.ok(v['schema:subjectOf']); assert.equal(v['schema:sameAs'],undefined);
});

