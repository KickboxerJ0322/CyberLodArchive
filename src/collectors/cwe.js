import { fetchText } from '../services/http.js';
export async function fetchWeakness(cweId,{fetchImpl}={}) {
  if(!/^CWE-\d+$/.test(cweId))throw new Error('Invalid CWE');
  const id=cweId.slice(4);const data=JSON.parse((await fetchText(`https://cwe-api.mitre.org/api/v1/cwe/weakness/${id}`,{fetchImpl})).text);
  const row=data.Weaknesses?.find(v=>String(v.ID)===id);if(!row)throw new Error('CWE not found');
  return {cweId,name:row.Name||null,description:row.Description||null,status:row.Status||null,url:`https://cwe.mitre.org/data/definitions/${id}.html`,source:'MITRE CWE',copyright:'Copyright © 2006–2026, The MITRE Corporation. CWE is a trademark of The MITRE Corporation.',licenseUrl:'https://cwe.mitre.org/about/termsofuse.html',fetchedAt:new Date().toISOString()};
}
