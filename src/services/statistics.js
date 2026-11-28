import {incidentLabels,causeLabels,impactLabels} from './incidents.js';
const jstDate=value=>{
 if(!value)return null;
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
 if(!value.includes('T')||!Number.isFinite(Date.parse(value)))return null;
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
};
const tally=(items,values,labels={})=>{const counts=new Map();for(const item of items)for(const value of new Set(values(item)))counts.set(value,(counts.get(value)||0)+1);return [...counts].map(([id,count])=>({id,label:labels[id]||id,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));};
const pie=(labels,counts)=>labels.map((label,i)=>({label,count:counts[i]}));
export function statistics(state,{days='30',from='',to=''}={}){
 const allowed=[7,30,90,365];const end=to&&/^\d{4}-\d{2}-\d{2}$/.test(to)?to:jstDate(new Date().toISOString());
 let start=from&&/^\d{4}-\d{2}-\d{2}$/.test(from)?from:null;
 if(!start&&allowed.includes(Number(days)))start=new Date(Date.parse(end+'T00:00:00Z')-(Number(days)-1)*86400000).toISOString().slice(0,10);
 const all=days==='all'&&!from&&!to;const inside=value=>{const day=jstDate(value);return all||Boolean(day&&(!start||day>=start)&&day<=end);};
 const articles=state.articles.filter(a=>inside(a.publishedAt));const incidents=(state.incidents||[]).filter(i=>inside(i.disclosedAt));
 const cveIds=new Set(articles.flatMap(a=>a.cveIds));const cves=state.vulnerabilities.filter(v=>cveIds.has(v.cveId));
 const explicit=articles.filter(a=>a.cveIds.length).length;const unknown=incidents.filter(i=>i.causes.includes('unknown')).length;
 const recorded=code=>incidents.filter(i=>i.causes.includes(code)).length;
 const exploitIds=new Set((state.relations||[]).filter(r=>r.predicate==='exploitedVulnerability'&&r.assertionStatus==='confirmed').map(r=>r.incidentId).filter(Boolean));
 const exploited=incidents.filter(i=>exploitIds.has(i.incidentId)).length;
 const cvss=pie(['0–3.9','4–6.9','7–8.9','9–10','不明'],[cves.filter(v=>v.cvss!=null&&v.cvss<4).length,cves.filter(v=>v.cvss>=4&&v.cvss<7).length,cves.filter(v=>v.cvss>=7&&v.cvss<9).length,cves.filter(v=>v.cvss>=9).length,cves.filter(v=>v.cvss==null).length]);
 const epss=pie(['1%未満','1–10%未満','10–50%未満','50%以上','不明'],[cves.filter(v=>v.epss&&v.epss.score<.01).length,cves.filter(v=>v.epss?.score>=.01&&v.epss.score<.1).length,cves.filter(v=>v.epss?.score>=.1&&v.epss.score<.5).length,cves.filter(v=>v.epss?.score>=.5).length,cves.filter(v=>!v.epss).length]);
 const productRows=tally(articles,a=>[...new Set(a.cveIds.flatMap(id=>cves.find(v=>v.cveId===id)?.products||[]))]);
 let daily=tally(articles,a=>jstDate(a.publishedAt)?[jstDate(a.publishedAt)]:[]).sort((a,b)=>a.id.localeCompare(b.id));
 if(!all&&start&&end){const length=Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;if(length>0&&length<=366){const counts=new Map(daily.map(r=>[r.id,r.count]));daily=Array.from({length},(_,i)=>{const id=new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10);return {id,label:id,count:counts.get(id)||0};});}}
 const monthly=tally(articles,a=>jstDate(a.publishedAt)?[jstDate(a.publishedAt).slice(0,7)]:[]).sort((a,b)=>a.id.localeCompare(b.id));
 return {period:{from:all?null:start,to:all?null:end,timezone:'Asia/Tokyo',incidentDate:'初回公表日',articleDate:'公開日'},denominators:{articles:articles.length,incidents:incidents.length,cves:cves.length},excludedUnknownDates:{articles:state.articles.filter(a=>!jstDate(a.publishedAt)).length,incidents:(state.incidents||[]).filter(i=>!jstDate(i.disclosedAt)).length},daily,monthly,cveMention:pie(['CVE番号の明示あり','明示なし（関連性不明）'],[explicit,articles.length-explicit]),articleTypes:tally(articles,a=>[a.articleType||'unknown'],{vulnerability:'脆弱性関連',incident:'事件',unknown:'未分類'}),causes:tally(incidents,i=>i.causes,causeLabels),humanError:pie(['人為的ミスの公表あり','該当記載未確認'],[recorded('human_error'),incidents.length-recorded('human_error')]),insider:pie(['内部不正の公表あり','該当記載未確認'],[recorded('insider'),incidents.length-recorded('insider')]),exploited:pie(['脆弱性悪用を確認','悪用の確認情報なし・不明'],[exploited,incidents.length-exploited]),unknownCauses:pie(['原因不明・記載未確認','原因の記載あり'],[unknown,incidents.length-unknown]),industries:tally(incidents,i=>[i.industryId||'unknown'],{unknown:'業種不明'}),impacts:tally(incidents,i=>i.impactTypes,impactLabels),cvss,cwes:tally(cves,v=>(v.cweIds||[]).length?v.cweIds:['unknown'],{unknown:'CWE不明'}),kev:pie(['KEV登録あり','KEV未登録','未取得'],[cves.filter(v=>v.kev?.listed).length,cves.filter(v=>v.kev&&!v.kev.listed).length,cves.filter(v=>!v.kev).length]),epss,products:productRows.slice(0,20).map(r=>({...r,label:r.id.startsWith('cpe:')?r.id.split(':').slice(3,5).join(' / '):r.id})),notes:['ニュース件数と事件件数を区別。同一事案IDの続報を重複計上しない。','原因・被害・CWE・製品は複数分類のため合計が分母を超える場合がある。','記載未確認は不存在を意味しない。原因不明も分母に含める。','月まで・不明の日付は期間指定時の判定と日別集計から除外する。','収集範囲内の件数であり、社会全体の発生率や業種別被害率ではない。','製品別は、その製品に関係するCVEへ言及した記事数。最大20製品を表示。']};
}
