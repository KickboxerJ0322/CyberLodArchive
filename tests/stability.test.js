import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fetchText } from '../src/services/http.js';
import { collectGithubAdvisories } from '../src/collectors/githubAdvisories.js';
import { LocalRepository } from '../src/repositories/localRepository.js';
import { acquireLock } from '../src/jobs/jobLock.js';
import { runCollection } from '../src/services/collection.js';
const source={id:'test',url:'https://example.test/',enabled:true,permissions:{rssFetch:true,localAnalysis:true,factsPublic:true,lodExport:true}};
async function directory(t){const dir=await mkdtemp(path.join(tmpdir(),'cla-stable-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
test('HTTP retries transient 503 but does not retry 429 or persist response text',async()=>{
 let calls=0;const result=await fetchText('https://example.test',{fetchImpl:async()=>++calls===1?new Response('sensitive body',{status:503}):new Response('ok'),wait:async()=>{}});assert.equal(calls,2);assert.equal(result.text,'ok');
 calls=0;await assert.rejects(fetchText('https://example.test',{fetchImpl:async()=>{calls++;return new Response('sensitive body',{status:429,headers:{'Retry-After':'60'}});},wait:async()=>{}}),e=>e.status===429&&!e.message.includes('sensitive'));assert.equal(calls,1);
});
test('GitHub partial window resumes before advancing watermark',async()=>{
 const source={apiUrl:'https://api.github.com/advisories?per_page=30',maxPages:1};const watermark='2026-11-01T00:00:00Z';
 const advisory={ghsa_id:'GHSA-2345-6789-cfgh',html_url:'https://github.com/advisories/GHSA-2345-6789-cfgh',summary:'Test'};
 const first=await collectGithubAdvisories(source,{watermark},async url=>{assert.ok(new URL(url).searchParams.get('updated'));return new Response(JSON.stringify([advisory]),{headers:{Link:'<https://api.github.com/advisories?page=2>; rel="next"'}});});
 assert.ok(first.cache.resumeUrl);assert.equal(first.cache.watermark,watermark);
 const second=await collectGithubAdvisories(source,first.cache,async url=>{assert.equal(url,first.cache.resumeUrl);return new Response('[]');});assert.equal(second.cache.resumeUrl,null);assert.equal(second.cache.watermark,first.cache.windowEnd);
});
test('a dead process lock is recovered, active process lock stays protected',async t=>{
 const dir=await directory(t);await writeFile(path.join(dir,'collector.lock'),JSON.stringify({pid:2147483647,token:'old'}));const release=await acquireLock(dir);const lock=JSON.parse(await readFile(path.join(dir,'collector.lock'),'utf8'));assert.equal(lock.pid,process.pid);await assert.rejects(acquireLock(dir),/実行中/);await release();
});
test('source checkpoint is durable before NVD; source failure rolls back its staged data',async t=>{
 const repository=new LocalRepository(await directory(t));let observed=false;
 await runCollection({repository,sources:[source],feedCollector:async()=>({items:[{link:'https://example.test/1',title:'Test CVE-2026-12345'}]}),cveFetcher:async cveId=>{const saved=await repository.read();observed=saved.articles.length===1&&saved.logs.at(-1).status==='enriching';return {cveId,fetchedAt:new Date().toISOString()};}});assert.equal(observed,true);
 const saved=await repository.read();await runCollection({repository,sources:[source],feedCollector:async()=>({items:[{link:'https://example.test/bad',incidentFacts:{invalid:1n}}],cache:{etag:'bad-etag'}})});const after=await repository.read();assert.equal(after.articles.length,saved.articles.length);assert.notEqual(after.feedCache.test?.etag,'bad-etag');assert.equal(after.logs.at(-1).sourceResults[0].status,'failed');
});
