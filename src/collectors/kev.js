import { fetchText } from '../services/http.js';
export const kevUrl='https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json';
export async function fetchKev({fetchImpl}={}) {
  const data=JSON.parse((await fetchText(kevUrl,{fetchImpl,maxBytes:10_000_000})).text);
  if(!Array.isArray(data.vulnerabilities)||!data.catalogVersion||data.count!==data.vulnerabilities.length)throw new Error('Invalid KEV catalog');
  return {version:data.catalogVersion,releasedAt:data.dateReleased,items:data.vulnerabilities.map(v=>({cveId:v.cveID,dateAdded:v.dateAdded,requiredAction:v.requiredAction,dueDate:v.dueDate,ransomwareUse:v.knownRansomwareCampaignUse})).filter(v=>/^CVE-\d{4}-\d{4,}$/.test(v.cveId))};
}
