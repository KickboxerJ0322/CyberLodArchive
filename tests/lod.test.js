import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {exportJsonLd,relationRows} from '../src/lod/jsonldExporter.js';
import {toTurtle,equivalent,toCsv} from '../src/lod/formats.js';
import {saveExport} from '../src/lod/snapshots.js';
import {LocalRepository,emptyState} from '../src/repositories/localRepository.js';
import {createApp} from '../src/server.js';
const source={id:'test',enabled:true,permissions:{factsPublic:true,lodExport:true,titleDisplay:true}};
function state(){return {...emptyState(),articles:[{articleId:'a',sourceId:'test',title:'Third-party headline',generatedLabel:'記事レコード',articleUrl:'https://example.test/a',cveIds:['CVE-2026-12345'],assertionStatus:'reported',publicExportAllowed:true}],vulnerabilities:[{cveId:'CVE-2026-12345',cweIds:['CWE-79'],products:['cpe:2.3:a:example:package:*']}],relations:[{relationId:'r',articleId:'a',cveId:'CVE-2026-12345',predicate:'mentions',evidenceUrl:'https://example.test/a',assertionStatus:'reported',extractionMethod:'regex',publicExportAllowed:true}]};}
async function repository(t){const dir=await mkdtemp(path.join(tmpdir(),'cla-lod-'));t.after(()=>rm(dir,{recursive:true,force:true}));const repo=new LocalRepository(dir);await repo.write(state());return repo;}
test('JSON-LD and Turtle have identical RDF graphs, including CWE and product edges',async()=>{
 const doc=exportJsonLd(state(),'https://cla.example');const turtle=await toTurtle(doc);assert.equal(await equivalent(doc,turtle),true);assert.match(turtle,/hasWeakness/);assert.match(turtle,/affectsProduct/);assert.equal(turtle.includes('Third-party headline'),false);assert.ok(relationRows(state(),'https://cla.example').length===3);
 const csv=toCsv([{subject:'https://example.test/"quoted"',predicate:'p',object:'o',evidence:'e',status:'reported',method:'regex'}]);assert.match(csv,/""quoted""/);
});
test('validated snapshot publishes complete manifest after formats are written',async t=>{
 const repo=await repository(t);const manifest=await saveExport(repo,[source],'https://cla.example');const latest=JSON.parse(await readFile(path.join(repo.directory,'exports','latest.json'),'utf8'));assert.equal(latest.version,manifest.version);for(const f of ['dataset.jsonld','dataset.ttl','dataset.csv','metadata.jsonld'])assert.ok((await readFile(path.join(repo.directory,'exports',manifest.version,f),'utf8')).length);assert.equal((await saveExport(repo,[source],'https://cla.example')).version,manifest.version);
});
test('individual URI negotiation, vocabulary, metadata and CSV endpoints are available',async t=>{
 const repo=await repository(t);const server=createApp({repository:repo,sourcesLoader:async()=>[source],baseUrl:'https://cla.example'}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));const base=`http://127.0.0.1:${server.address().port}`;
 for(const [accept,type] of [['text/html','text/html'],['text/turtle','text/turtle'],['application/ld+json','application/ld+json']]){const r=await fetch(base+'/id/cve/CVE-2026-12345',{headers:{Accept:accept}});assert.equal(r.status,200);assert.ok(r.headers.get('content-type').includes(type));}
 for(const p of ['/id/cwe/CWE-79','/id/classification/cause-unknown','/vocab/hasWeakness','/vocab/scheme/cause','/lod/metadata.jsonld','/lod/dataset.csv','/api/dataset','/dataset'])assert.equal((await fetch(base+p)).status,200,p);
 assert.match(await(await fetch(base+'/lod/cve/CVE-2026-12345')).text(),/CVE-2026-12345/);
});

test('existing validated snapshot can be selected again after a newer revision',async t=>{
 const repo=await repository(t);const original=await repo.read();const a=await saveExport(repo,[source],'https://cla.example');
 await repo.write({...original,logs:[{executionId:'new-version',completedAt:'2026-11-28T00:00:00Z'}]});const b=await saveExport(repo,[source],'https://cla.example');assert.notEqual(a.version,b.version);
 await repo.write(original);await saveExport(repo,[source],'https://cla.example');const latest=JSON.parse(await readFile(path.join(repo.directory,'exports','latest.json'),'utf8'));assert.equal(latest.version,a.version);
});
