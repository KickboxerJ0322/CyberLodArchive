import { fetchText } from '../services/http.js';
function nextPage(header) {
  const value = header?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  if (!value) return null;
  const url = new URL(value);
  if (url.origin !== 'https://api.github.com' || url.pathname !== '/advisories') throw new Error('Invalid pagination URL');
  return url.href;
}
function item(a) {
  return { link:a.html_url, title:a.summary, isoDate:a.published_at, updated:a.updated_at,
    explicitCveIds:[a.cve_id,...(a.identifiers||[]).filter(i=>i.type==='CVE').map(i=>i.value)].filter(Boolean),
    ghsaId:a.ghsa_id, withdrawnAt:a.withdrawn_at||null,
    packages:(a.vulnerabilities||[]).map(v=>({name:v.package?.name,ecosystem:v.package?.ecosystem,range:v.vulnerable_version_range||null,patched:v.first_patched_version||null})).filter(v=>v.name)
  };
}
export async function collectGithubAdvisories(source, cache = {}, fetchImpl) {
  const headers = { Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10' };
  const end = cache.windowEnd || new Date().toISOString();
  let url = cache.resumeUrl || source.apiUrl;
  const incremental = Boolean(cache.watermark || cache.resumeUrl);
  if (cache.watermark && !cache.resumeUrl) {
    const u = new URL(source.apiUrl);
    u.searchParams.set('updated',`${new Date(Date.parse(cache.watermark)-300000).toISOString()}..${end}`);
    u.searchParams.set('sort','updated');u.searchParams.set('direction','asc');url=u.href;
  }
  if (!incremental && cache.etag) headers['If-None-Match']=cache.etag;
  const items=[]; let etag=null; let remaining=null; let pages=0;
  do {
    const response=await fetchText(url,{headers,fetchImpl});
    if(response.notModified)return {items:[],notModified:true,cache:{...cache,watermark:end,coverage:cache.coverage||'initial-latest-window'}};
    const data=JSON.parse(response.text);if(!Array.isArray(data))throw new Error('Invalid advisory response');
    items.push(...data.filter(a=>/^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/.test(a.ghsa_id||'')).map(item));
    etag=response.etag;remaining=incremental?nextPage(response.link):null;url=remaining;pages++;
  }while(remaining && pages < (source.maxPages || 3));
  return {items,cache:{etag,watermark:remaining?cache.watermark:end,resumeUrl:remaining,windowEnd:remaining?end:null,pages,coverage:incremental?(remaining?'backlog':'incremental'):'initial-latest-window'}};
}
