import { digest } from '../lod/jsonldExporter.js';
﻿import {createHash} from 'node:crypto';
import {incidentLabels,causeLabels,impactLabels} from './incidents.js';
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
export function graphData(state,{root='',limit=80,depth=2}={}){
 limit=Math.max(10,Math.min(150,Number(limit)||80));depth=Math.max(1,Math.min(3,Number(depth)||2));
 const nodes=new Map(),edges=[];
 const node=(id,type,label,extra={})=>{if(!nodes.has(id))nodes.set(id,{id,type,label,...extra});return id;};
 const edge=(source,target,label,evidence=null)=>edges.push({id:hash(source+'|'+label+'|'+target),source,target,label,evidence,status:'reported'});
 for(const a of state.articles){const id=node('article:'+a.articleId,'article',a.displayTitle||a.title||a.generatedLabel,{uriPath:'/id/article/'+a.articleId,evidence:a.articleUrl});edge(id,node('source:'+a.sourceId,'source',a.sourceId),'情報源',a.articleUrl);for(const cve of a.cveIds)edge(id,node('cve:'+cve,'cve',cve,{uriPath:'/id/cve/'+cve}),'言及',a.articleUrl);}
 for(const v of state.vulnerabilities){const id=node('cve:'+v.cveId,'cve',v.cveId,{uriPath:'/id/cve/'+v.cveId});for(const cwe of v.cweIds||[])edge(id,node('cwe:'+cwe,'cwe',cwe,{uriPath:'/id/cwe/'+cwe}),'弱点分類');for(const product of v.products||[])edge(id,node('product:'+digest(product),'product',product.split(':').slice(3,5).join(' / '),{identifier:product,uriPath:'/id/product/'+digest(product)}),'影響製品');}
 for(const i of state.incidents||[]){const id=node('incident:'+i.incidentId,'incident',i.organizationName||'組織不明',{uriPath:'/id/incident/'+i.incidentId,evidence:i.evidenceUrls[0]});for(const article of i.sourceArticleIds)edge('article:'+article,id,'事案を報道',i.evidenceUrls[0]);for(const type of i.incidentTypes)edge(id,node('type:'+type,'classification',incidentLabels[type]||'その他'),'事件種別');for(const cause of i.causes)edge(id,node('cause:'+cause,'cause',causeLabels[cause]||'その他'),'原因（公表・不明）');for(const impact of i.impactTypes)edge(id,node('impact:'+impact,'impact',impactLabels[impact]||'その他'),'被害分類');edge(id,node('industry:'+(i.industryId||'unknown'),'industry','業種不明'),'業種');}
 const matches=[...nodes.values()].filter(n=>n.id.toLowerCase()===root.toLowerCase()||n.label.toLowerCase().includes(root.toLowerCase()));
 const seeds=root?matches.slice(0,10).map(n=>n.id):state.articles.slice(0,5).map(a=>'article:'+a.articleId);
 const selected=new Set(seeds.slice(0,limit));let frontier=[...selected];
 for(let hop=0;hop<depth&&selected.size<limit;hop++){const next=[];for(const e of edges){let candidate;if(frontier.includes(e.source))candidate=e.target;else if(frontier.includes(e.target))candidate=e.source;if(candidate&&nodes.has(candidate)&&!selected.has(candidate)&&selected.size<limit){selected.add(candidate);next.push(candidate);}}frontier=next;}
 const visibleEdges=edges.filter(e=>selected.has(e.source)&&selected.has(e.target)).slice(0,500);
 return {nodes:[...selected].map(id=>({data:nodes.get(id)})).filter(n=>n.data),edges:visibleEdges.map(data=>({data})),totalNodes:nodes.size,totalEdges:edges.length,limit,depth,truncated:selected.size<nodes.size||visibleEdges.length<edges.length,matchedRoots:root?matches.length:null};
}
