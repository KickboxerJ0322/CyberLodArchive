import { fetchEpss } from '../collectors/epss.js';
import { fetchKev } from '../collectors/kev.js';
import { fetchWeakness } from '../collectors/cwe.js';
import { publicState } from './sources.js';
import { acquireLock } from '../jobs/jobLock.js';
const fresh=(time,ttl)=>Date.now()-Date.parse(time)<ttl;
export async function enrichRisks(state,ids,{epssFetcher=fetchEpss,kevFetcher=fetchKev,cweFetcher=fetchWeakness,maxCweRequests=20}={}) {
  state.riskCache||={};state.riskHistory||=[];state.weaknesses||=[];state.weaknesses=state.weaknesses.map(w=>({...w,copyright:w.copyright||'Copyright © 2006–2026, The MITRE Corporation. CWE is a trademark of The MITRE Corporation.',licenseUrl:w.licenseUrl||'https://cwe.mitre.org/about/termsofuse.html'}));
  const now=new Date().toISOString();const errors=[];const targets=state.vulnerabilities.filter(v=>ids.includes(v.cveId));
  if(targets.length&&(targets.some(v=>!v.epssCheckedAt)||!fresh(state.riskCache.epss?.fetchedAt,21600000))){
    try{const rows=await epssFetcher(targets.map(v=>v.cveId));const byId=new Map(rows.map(r=>[r.cveId,r]));
      for(const v of targets){const row=byId.get(v.cveId);v.epss=row?{score:row.score,percentile:row.percentile,date:row.date,fetchedAt:now,source:'FIRST EPSS / Empirical Security',sourceUrl:'https://www.first.org/epss/'}:null;v.epssCheckedAt=now;
        if(row){const history={...row,fetchedAt:now};const i=state.riskHistory.findIndex(h=>h.cveId===v.cveId&&h.date===row.date);if(i<0)state.riskHistory.push(history);else state.riskHistory[i]=history;}
      }state.riskCache.epss={fetchedAt:now,error:null};
    }catch(e){errors.push({stage:'epss',code:e.status||'FETCH_FAILED'});state.riskCache.epss={...state.riskCache.epss,error:{code:e.status||'FETCH_FAILED',at:now}};}
  }
  if(targets.length&&(targets.some(v=>!v.kev)||!fresh(state.riskCache.kev?.fetchedAt,21600000))){
    try{const catalog=await kevFetcher();const byId=new Map(catalog.items.map(r=>[r.cveId,r]));
      for(const v of targets){const row=byId.get(v.cveId);v.kev={listed:Boolean(row),...(row||{}),catalogVersion:catalog.version,checkedAt:now,sourceUrl:'https://www.cisa.gov/known-exploited-vulnerabilities-catalog'};}
      state.riskCache.kev={fetchedAt:now,version:catalog.version,error:null};
    }catch(e){errors.push({stage:'kev',code:e.status||'FETCH_FAILED'});state.riskCache.kev={...state.riskCache.kev,error:{code:e.status||'FETCH_FAILED',at:now}};}
  }
  let requests=0;
  for(const cweId of [...new Set(targets.flatMap(v=>v.cweIds||[]))]){
    const index=state.weaknesses.findIndex(w=>w.cweId===cweId);if(index>=0&&fresh(state.weaknesses[index].fetchedAt,2592000000))continue;if(requests++>=maxCweRequests)break;
    try{const row=await cweFetcher(cweId);if(index<0)state.weaknesses.push(row);else state.weaknesses[index]=row;}catch(e){errors.push({stage:'cwe',cweId,code:e.status||'FETCH_FAILED'});}
  }
  state.riskHistory=state.riskHistory.filter(h=>Date.now()-Date.parse(h.date)<366*86400000);
  const result={completedAt:now,cveCount:targets.length,epssCount:targets.filter(v=>v.epss).length,kevListedCount:targets.filter(v=>v.kev?.listed).length,weaknessCount:state.weaknesses.length,errors};state.riskStatus=result;return result;
}
export async function runEnrichment({repository,sources,lockAcquired=false,...options}) {
  const release=lockAcquired?async()=>{}:await acquireLock(repository.directory);
  try{const state=await repository.read();const visible=publicState(state,sources);const result=await enrichRisks(state,visible.vulnerabilities.map(v=>v.cveId),options);await repository.write(state);return result;}finally{await release();}
}
