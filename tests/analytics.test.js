import {test} from 'node:test';
import assert from 'node:assert/strict';
import {statistics} from '../src/services/statistics.js';
import {graphData} from '../src/services/graph.js';
import {emptyState} from '../src/repositories/localRepository.js';
function fixture(){return {...emptyState(),articles:[{articleId:'a',sourceId:'test',articleUrl:'https://example.test/a',generatedLabel:'記事A',publishedAt:'2026-11-01T16:00:00Z',articleType:'incident',cveIds:['CVE-2026-12345']},{articleId:'b',sourceId:'test',articleUrl:'https://example.test/b',generatedLabel:'記事B',publishedAt:'2026-11-02',articleType:'incident',cveIds:[]}],vulnerabilities:[{cveId:'CVE-2026-12345',cvss:null,cweIds:['CWE-79'],products:['cpe:2.3:a:test:package:*'],epss:null,kev:{listed:false}}],incidents:[{incidentId:'i',organizationName:'架空組織',sourceArticleIds:['a','b'],evidenceUrls:['https://example.test/a'],disclosedAt:'2026-11-02',incidentTypes:['ransomware'],causes:['unknown'],impactTypes:['email','name'],industryId:'unknown',cveIds:['CVE-2026-12345']} ]};}
test('statistics distinguish news and incidents, preserve unknowns and multiple categories, use JST dates',()=>{
 const result=statistics(fixture(),{days:'all'});assert.deepEqual(result.denominators,{articles:2,incidents:1,cves:1});assert.equal(result.daily.find(d=>d.id==='2026-11-02').count,2);assert.equal(result.unknownCauses[0].count,1);assert.equal(result.impacts.reduce((n,r)=>n+r.count,0),2);assert.equal(result.cvss.find(r=>r.label==='不明').count,1);assert.equal(result.kev[1].count,1);assert.equal(result.exploited[0].count,0);assert.equal(result.humanError[0].count,0);
 const excluded=statistics(fixture(),{from:'2026-11-03',to:'2026-11-04'});assert.equal(excluded.denominators.articles,0);
});
test('graph endpoints are internally consistent and bounded; root search finds matching CVE',()=>{
 const s=fixture();for(let i=0;i<300;i++)s.articles.push({...s.articles[0],articleId:'extra'+i});
 const result=graphData(s,{root:'CVE-2026-12345',limit:20,depth:3});assert.ok(result.nodes.length<=20);assert.ok(result.nodes.some(n=>n.data.id==='cve:CVE-2026-12345'));const ids=new Set(result.nodes.map(n=>n.data.id));assert.ok(result.edges.every(e=>ids.has(e.data.source)&&ids.has(e.data.target)));assert.equal(result.truncated,true);
 assert.equal(graphData(s,{root:'does-not-exist'}).nodes.length,0);
});
