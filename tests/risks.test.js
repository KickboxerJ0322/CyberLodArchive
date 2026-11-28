import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enrichRisks} from '../src/services/riskEnrichment.js';
import {emptyState} from '../src/repositories/localRepository.js';
import {fetchEpss} from '../src/collectors/epss.js';
const id='CVE-2026-12345';
const state=()=>({...emptyState(),vulnerabilities:[{cveId:id,cweIds:['CWE-79'],epss:null,kev:null}]});
const fixtures={epssFetcher:async()=>[{cveId:id,score:0.2,percentile:0.9,date:'2026-11-28'}],kevFetcher:async()=>({version:'test1',items:[{cveId:id,dateAdded:'2026-11-01'}]}),cweFetcher:async cweId=>({cweId,name:'Test weakness',fetchedAt:new Date().toISOString()})};
test('risk metrics preserve meaning, provenance, cache and one history per evaluation date',async()=>{
 const s=state();await enrichRisks(s,[id],fixtures);assert.equal(s.vulnerabilities[0].epss.score,0.2);assert.equal(s.vulnerabilities[0].kev.listed,true);assert.equal(s.weaknesses[0].cweId,'CWE-79');
 const noFetch=async()=>{throw new Error('must not fetch');};const cached=await enrichRisks(s,[id],{epssFetcher:noFetch,kevFetcher:noFetch,cweFetcher:noFetch});assert.equal(cached.errors.length,0);
 s.riskCache.epss.fetchedAt='2000-01-01';await enrichRisks(s,[id],fixtures);assert.equal(s.riskHistory.length,1);
});
test('risk API failure keeps previously known scores and never treats KEV absence as no exploitation',async()=>{
 const s=state();await enrichRisks(s,[id],fixtures);s.riskCache.epss.fetchedAt=s.riskCache.kev.fetchedAt='2000-01-01';const prior=s.vulnerabilities[0].epss;
 const bad=async()=>{throw new Error('sensitive response');};const r=await enrichRisks(s,[id],{...fixtures,epssFetcher:bad,kevFetcher:bad});assert.equal(r.errors.length,2);assert.deepEqual(s.vulnerabilities[0].epss,prior);assert.equal(JSON.stringify(r).includes('sensitive response'),false);
 const absent=state();await enrichRisks(absent,[id],{...fixtures,epssFetcher:async()=>[],kevFetcher:async()=>({version:'test2',items:[]})});assert.equal(absent.vulnerabilities[0].epss,null);assert.equal(absent.vulnerabilities[0].kev.listed,false);assert.equal(absent.vulnerabilities[0].exploited,undefined);
});
test('EPSS rejects malformed or out-of-range probability',async()=>{
 await assert.rejects(fetchEpss([id],{fetchImpl:async()=>new Response(JSON.stringify({status:'OK',data:[{cve:id,epss:'1.5',percentile:'0.5',date:'2026-11-28'}]}))}),/Invalid EPSS score/);
});
