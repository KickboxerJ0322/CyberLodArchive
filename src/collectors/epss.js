import { fetchText } from '../services/http.js';
export async function fetchEpss(cveIds,{fetchImpl}={}) {
  const result=[];
  for(let offset=0;offset<cveIds.length;offset+=80){
    const ids=cveIds.slice(offset,offset+80);const url=new URL('https://api.first.org/data/v1/epss');url.searchParams.set('cve',ids.join(','));url.searchParams.set('limit','100');
    const data=JSON.parse((await fetchText(url.href,{fetchImpl})).text);
    if(data.status!=='OK'||!Array.isArray(data.data))throw new Error('Invalid EPSS response');
    for(const row of data.data){const score=Number(row.epss),percentile=Number(row.percentile);if(ids.includes(row.cve)&&score>=0&&score<=1&&percentile>=0&&percentile<=1&&/^\d{4}-\d{2}-\d{2}$/.test(row.date))result.push({cveId:row.cve,score,percentile,date:row.date});else throw new Error('Invalid EPSS score');}
  }
  return result;
}
