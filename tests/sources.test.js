import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadSources, publicState } from '../src/services/sources.js';
import { normalizeArticle, runCollection } from '../src/services/collection.js';
import { collectSource } from '../src/collectors/index.js';
import { collectGithubAdvisories } from '../src/collectors/githubAdvisories.js';
import { collectSecurico } from '../src/collectors/securico.js';
import { emptyState, LocalRepository } from '../src/repositories/localRepository.js';
import { exportJsonLd } from '../src/lod/jsonldExporter.js';
import { createApp } from '../src/server.js';
const sources = await loadSources();
const cyber = sources.find(s => s.id === 'cybersecurity-jp');
const securico = sources.find(s => s.id === 'securico');
const github = sources.find(s => s.id === 'github-advisories');
async function repo(t) { const dir = await mkdtemp(path.join(tmpdir(),'cla-sources-')); t.after(() => rm(dir,{recursive:true,force:true})); return new LocalRepository(dir); }
const json = data => new Response(JSON.stringify(data));
test('requested four sources are enabled; discontinued sources never fetch', async () => {
 assert.deepEqual(sources.filter(s => s.enabled).map(s => s.id).sort(),['cybersecurity-jp','github-advisories','jpcert','securico']);
 for (const source of sources.filter(s => !s.enabled)) {
   assert.equal((await collectSource(source,{},async () => {throw new Error('must not access old source');})).skipped,true);
   for (const value of Object.values(source.permissions)) assert.equal(value,false);
 }
});
test('permitted original headline survives collection while body and summary do not', async t => {
 const repository = await repo(t); const title='自作のテスト見出し <script>alert(1)</script>';
 const args={repository,sources:[cyber],feedCollector:async()=>({items:[{title,link:'https://cybersecurity-jp.com/news/fictional',content:'自作の本文を保存しない'}]}),cveFetcher:async()=>{throw new Error('no CVE');}};
 await runCollection(args); const state=await repository.read();
 assert.equal(state.articles[0].title,title); assert.equal(JSON.stringify(state).includes('自作の本文を保存しない'),false);
 assert.equal(publicState(state,[cyber]).articles[0].displayTitle,title);
 assert.equal(publicState(state,[{...cyber,permissions:{...cyber.permissions,titleDisplay:false}}]).articles[0].displayTitle,undefined);
 const doc=exportJsonLd(publicState(state,[cyber],{lod:true}),'https://cla.example');assert.equal(JSON.stringify(doc).includes(title),false);
 await runCollection(args);assert.equal((await repository.read()).articles.length,1);
});
test('GitHub summary, explicit CVE identifiers and withdrawal normalize without description', async () => {
 const response=[{ghsa_id:'GHSA-2345-6789-cfgh',cve_id:'CVE-2026-12345',html_url:'https://github.com/advisories/GHSA-2345-6789-cfgh',summary:'Fictional package vulnerability',description:'Do not store advisory body',published_at:'2026-11-01T00:00:00Z',withdrawn_at:'2026-11-02T00:00:00Z',identifiers:[{type:'CVE',value:'CVE-2026-12345'}]}];
 const result=await collectGithubAdvisories(github,{},async (_u,options)=>{assert.equal(options.headers.Accept,'application/vnd.github+json');return json(response);});
 const article=normalizeArticle(result.items[0],github,'now');assert.equal(article.title,response[0].summary);assert.deepEqual(article.cveIds,['CVE-2026-12345']);assert.equal(article.ghsaId,response[0].ghsa_id);assert.ok(article.withdrawnAt);assert.equal(JSON.stringify(article).includes('Do not store advisory body'),false);
});
test('source collection respects six-hour interval and GitHub conditional request', async () => {
 assert.equal((await collectSource(github,{nextFetchAt:new Date(Date.now()+60000).toISOString()},async()=>{throw new Error('must not fetch');})).skipped,true);
 const result=await collectSource(github,{etag:'test-etag'},async(_u,options)=>{assert.equal(options.headers['If-None-Match'],'test-etag');return new Response(null,{status:304});});
 assert.equal(result.notModified,true);assert.ok(Date.parse(result.cache.nextFetchAt)>Date.now());
});
const incident={id:'fictional-1',url:'https://incidents.seory.co.jp/incidents/fictional-1/',organization:{name:'架空株式会社'},types:['unauthorized_access'],entry_vectors:[],leaked_data:['email'],records:{max:20,confirmed:null},dates:{first_published:'2026-11-01'},status:'investigating',summary:'保存しない自作の要約',announcements:2};
const xml=`<?xml version="1.0"?><rss version="2.0"><channel><title>架空</title><link>https://incidents.seory.co.jp/</link><description>自作</description><item><title>架空株式会社の情報漏えい（続報）</title><link>${incident.url}</link><description>保存しない本文</description><pubDate>Sun, 01 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>`;
test('Securico joins RSS with authoritative JSON and preserves unknown count and units', async () => {
 const result=await collectSecurico(securico,{},async url=>url===securico.jsonUrl?json({data_version:'test-v1',preview:false,count:1,incidents:[incident]}):new Response(xml));
 assert.equal(result.items.length,1);const article=normalizeArticle(result.items[0],securico,'now');assert.equal(article.articleType,'incident');assert.equal(article.incidentFacts.records.confirmed,null);assert.equal(article.incidentFacts.records.unit,'records');assert.equal(article.incidentFacts.records.max,20);assert.equal(JSON.stringify(article).includes(incident.summary),false);assert.deepEqual(result.authoritativeUrls,[incident.url]);
});
test('Securico authoritative deletion withdraws saved article; feed disappearance alone does not', async t => {
 const repository=await repo(t);const article=normalizeArticle({title:'架空記事',link:incident.url},securico,'now');await repository.write({...emptyState(),articles:[article]});
 await runCollection({repository,sources:[securico],feedCollector:async()=>({items:[]})});assert.equal(publicState(await repository.read(),[securico]).articles.length,1);
 await runCollection({repository,sources:[securico],feedCollector:async()=>({items:[],authoritativeUrls:['https://incidents.seory.co.jp/incidents/other/'],metadataByUrl:new Map()})});assert.equal(publicState(await repository.read(),[securico]).articles.length,0);
});
test('invalid Securico snapshot is rejected rather than mass withdrawing articles', async () => {
 await assert.rejects(collectSecurico(securico,{},async()=>json({data_version:'bad',preview:true,count:0,incidents:[]})),/Invalid incident snapshot/);
});
test('NVD request cap defers remaining identifiers without losing relationships', async t => {
 const repository=await repo(t);let called=0;
 await runCollection({repository,sources:[cyber],feedCollector:async()=>({items:[{link:'https://cybersecurity-jp.com/news/fictional',title:'架空 CVE-2026-12345 CVE-2026-12346 CVE-2026-12347'}]}),cveFetcher:async cveId=>{called++;return {cveId,fetchedAt:new Date().toISOString()};},maxNvdRequests:1,wait:async()=>{}});
 const state=await repository.read();assert.equal(called,1);assert.equal(state.relations.length,3);assert.equal(state.vulnerabilities.filter(v=>v.status==='lookup-pending').length,2);assert.equal(state.logs.at(-1).deferredCveCount,2);
});
test('production API serves permitted headline and excludes stopped source and original titles in RDF', async t => {
 const repository=await repo(t);const article=normalizeArticle({link:'https://cybersecurity-jp.com/news/fictional',title:'架空の原題'},cyber,'now');const stopped=normalizeArticle({link:'https://www.security-next.com/fictional',title:'旧記事'}, {...sources.find(s=>s.id==='security-next'),permissions:{factsPublic:true}},'now');
 await repository.write({...emptyState(),articles:[article,stopped]});
 const server=createApp({repository}).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base=`http://127.0.0.1:${server.address().port}`;const items=await(await fetch(base+'/api/news?q='+encodeURIComponent('架空の原題'))).json();assert.equal(items.total,1);assert.equal(items.items[0].displayTitle,'架空の原題');assert.match(items.items[0].attribution,/サイバーセキュリティ.com/);
 const doc=await(await fetch(base+'/lod/dataset.jsonld')).json();assert.equal(JSON.stringify(doc).includes('架空の原題'),false);assert.equal(JSON.stringify(doc).includes('security-next.com'),false);
 assert.equal((await(await fetch(base+'/api/news?source=security-next')).json()).total,0);
});
